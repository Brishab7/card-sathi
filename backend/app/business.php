<?php
declare(strict_types=1);
/**
 * Card Sathi Phase 3-4: businesses, hours, catalogue, enquiries,
 * analytics, plans/subscriptions. Tenant rule: $orgId ALWAYS comes from
 * current_org() (verified membership in auth.php), never from client input.
 * Every query is scoped organization_id=?; composite FKs in migration 002
 * are the second line of defence. Validation failures throw
 * InvalidArgumentException (safe message), missing rows throw
 * DomainException('... not found') so api.php can map 422 / 404.
 */
require_once __DIR__.'/auth.php';

/* ------------------------------------------------------------- helpers */
function cs_str(array $d,string $k,int $max,bool $required=false):?string{
 $v=isset($d[$k])?trim((string)$d[$k]):'';
 if($v===''){if($required)throw new InvalidArgumentException("$k is required.");return null;}
 if(mb_strlen($v)>$max)throw new InvalidArgumentException("$k is too long.");
 return $v;}
function cs_url(array $d,string $k):?string{$v=cs_str($d,$k,500);if($v===null)return null;
 if(!preg_match('#^https?://#i',$v)||!filter_var($v,FILTER_VALIDATE_URL))
  throw new InvalidArgumentException("$k must be a full http(s) URL.");return $v;}
function cs_email(array $d,string $k='email'):?string{$v=cs_str($d,$k,190);if($v===null)return null;
 if(!filter_var($v,FILTER_VALIDATE_EMAIL))throw new InvalidArgumentException('Invalid email address.');
 return strtolower($v);}
function cs_phone(array $d,string $k):?string{$v=cs_str($d,$k,32);if($v===null)return null;
 if(!preg_match('/^[+0-9][0-9\s\-()]{5,30}$/',$v))throw new InvalidArgumentException("$k looks invalid.");
 return $v;}
function cs_enum(array $d,string $k,array $allowed,string $default):string{
 $v=isset($d[$k])&&$d[$k]!==''?(string)$d[$k]:$default;
 if(!in_array($v,$allowed,true))throw new InvalidArgumentException("$k is invalid.");return $v;}
function cs_bool(array $d,string $k):int{return !empty($d[$k])&&$d[$k]!=='0'?1:0;}
function cs_ip_hash():?string{$ip=$_SERVER['REMOTE_ADDR']??'';return $ip===''?null:hash('sha256',$ip);}
function cs_device_type(string $ua=''):string{$ua=$ua!==''?$ua:(string)($_SERVER['HTTP_USER_AGENT']??'');
 if(preg_match('/bot|crawl|spider|preview|facebookexternalhit/i',$ua))return 'bot';
 if(preg_match('/ipad|tablet/i',$ua))return 'tablet';
 if(preg_match('/mobi|android|iphone/i',$ua))return 'mobile';
 return $ua===''?'unknown':'desktop';}
/** Unique slug inside a scope. $table/$scopeSql are internal literals only. */
function cs_unique_slug(string $table,string $base,string $scopeSql,array $scopeArgs,?int $ignoreId=null):string{
 $slug=slugify($base);$candidate=$slug;
 for($i=0;$i<20;$i++){
  $sql="SELECT id FROM $table WHERE slug=?".($scopeSql!==''?" AND $scopeSql":'');
  $st=db()->prepare($sql);$st->execute(array_merge([$candidate],$scopeArgs));
  $found=$st->fetchColumn();
  if(!$found||($ignoreId!==null&&(int)$found===$ignoreId))return $candidate;
  $candidate=$slug.'-'.substr(bin2hex(random_bytes(3)),0,6);}
 throw new RuntimeException('Could not generate a unique slug.');}

/* ------------------------------------------------- plans/subscriptions */
function plan_list():array{
 return db()->query('SELECT * FROM plans WHERE is_active=1 ORDER BY sort_order,name')->fetchAll();}
function subscription_current(int $orgId):?array{
 $st=db()->prepare("SELECT s.*,p.slug plan_slug,p.name plan_name,p.max_businesses,p.max_cards,
   p.max_products,p.max_qr_codes FROM subscriptions s JOIN plans p ON p.id=s.plan_id
   WHERE s.organization_id=? AND s.status IN ('trialing','active','past_due')
   ORDER BY s.id DESC LIMIT 1");$st->execute([$orgId]);$r=$st->fetch();return $r?:null;}
/** Assign/replace plan (billing itself is out of scope; provider_ref stored). */
function subscription_assign(int $orgId,string $planSlug,string $cycle='free',?string $provider=null,?string $providerRef=null):array{
 $st=db()->prepare('SELECT * FROM plans WHERE slug=? AND is_active=1');$st->execute([$planSlug]);
 $plan=$st->fetch();if(!$plan)throw new DomainException('Plan not found.');
 if(!in_array($cycle,['monthly','yearly','free'],true))throw new InvalidArgumentException('billing_cycle is invalid.');
 $pdo=db();$pdo->beginTransaction();
 try{$pdo->prepare("UPDATE subscriptions SET status='cancelled' WHERE organization_id=? AND status IN ('trialing','active','past_due')")->execute([$orgId]);
  $end=$cycle==='monthly'?'NOW()+INTERVAL 1 MONTH':($cycle==='yearly'?'NOW()+INTERVAL 1 YEAR':'NULL');
  $pdo->prepare("INSERT INTO subscriptions(organization_id,plan_id,status,billing_cycle,current_period_start,current_period_end,provider,provider_ref)
    VALUES(?,?,'active',?,NOW(),$end,?,?)")->execute([$orgId,$plan['id'],$cycle,$provider,$providerRef]);
  $pdo->commit();}catch(Throwable $e){$pdo->rollBack();throw $e;}
 audit($orgId,null,'billing.plan_assign',['plan'=>$planSlug]);
 return subscription_current($orgId);}
/**
 * Enforce a plan limit before creating $kind. No active subscription =
 * not enforced (pre-billing tenants keep working); NULL limit = unlimited.
 */
function plan_check_limit(int $orgId,string $kind):void{
 $sub=subscription_current($orgId);if(!$sub)return;
 $map=['businesses'=>['max_businesses','businesses',"status<>'archived'"],
       'cards'=>['max_cards','cards',"status<>'archived'"],
       'products'=>['max_products','products',"status<>'archived'"],
       'qr_codes'=>['max_qr_codes','qr_codes',"status<>'revoked'"]];
 if(!isset($map[$kind]))return;[$col,$table,$where]=$map[$kind];
 if($sub[$col]===null)return;
 $st=db()->prepare("SELECT COUNT(*) FROM $table WHERE organization_id=? AND $where");
 $st->execute([$orgId]);
 if((int)$st->fetchColumn()>=(int)$sub[$col])
  throw new DomainException("Your {$sub['plan_name']} plan limit for $kind is reached. Upgrade to add more.");}

/* ------------------------------------------------------------ businesses */
const BUSINESS_FIELDS=['name','category','tagline','description','phone','whatsapp','email',
 'website','address','city','province','map_url','logo_url','cover_url','google_review_url',
 'registration_no','timezone','currency'];
function business_clean(array $d,bool $partial=false):array{
 $out=[];
 if(!$partial||array_key_exists('name',$d))$out['name']=cs_str($d,'name',160,true);
 foreach(['category'=>100,'tagline'=>190,'address'=>255,'city'=>100,'province'=>100,
          'registration_no'=>80,'timezone'=>60] as $k=>$max)
  if(!$partial||array_key_exists($k,$d))$out[$k]=cs_str($d,$k,$max);
 if(!$partial||array_key_exists('description',$d))$out['description']=cs_str($d,'description',5000);
 foreach(['phone','whatsapp'] as $k)if(!$partial||array_key_exists($k,$d))$out[$k]=cs_phone($d,$k);
 if(!$partial||array_key_exists('email',$d))$out['email']=cs_email($d);
 foreach(['website','map_url','logo_url','cover_url','google_review_url'] as $k)
  if(!$partial||array_key_exists($k,$d))$out[$k]=cs_url($d,$k);
 if(!$partial||array_key_exists('currency',$d)){
  $c=strtoupper(cs_str($d,'currency',3)??'NPR');
  if(!preg_match('/^[A-Z]{3}$/',$c))throw new InvalidArgumentException('currency is invalid.');
  $out['currency']=$c;}
 if(array_key_exists('is_primary',$d))$out['is_primary']=cs_bool($d,'is_primary');
 if(array_key_exists('status',$d))$out['status']=cs_enum($d,'status',['draft','published','suspended','archived'],'draft');
 return $out;}
function business_list(int $orgId,bool $includeArchived=false):array{
 $st=db()->prepare('SELECT * FROM businesses WHERE organization_id=?'.
  ($includeArchived?'':" AND status<>'archived'").' ORDER BY is_primary DESC,name');
 $st->execute([$orgId]);return $st->fetchAll();}
function business_get(int $orgId,int $id):array{
 $st=db()->prepare('SELECT * FROM businesses WHERE organization_id=? AND id=?');
 $st->execute([$orgId,$id]);$r=$st->fetch();
 if(!$r)throw new DomainException('Business not found.');return $r;}
function business_create(int $orgId,array $d):array{
 plan_check_limit($orgId,'businesses');$v=business_clean($d);
 $v['slug']=cs_unique_slug('businesses',cs_str($d,'slug',100)??$v['name'],'organization_id=?',[$orgId]);
 $v['status']=$v['status']??'draft';
 $cols=array_keys($v);
 db()->prepare('INSERT INTO businesses(organization_id,'.implode(',',$cols).') VALUES(?,'.
  implode(',',array_fill(0,count($cols),'?')).')')
  ->execute(array_merge([$orgId],array_values($v)));
 $row=business_get($orgId,(int)db()->lastInsertId());
 audit($orgId,null,'business.create',['id'=>(int)$row['id']]);return $row;}
function business_update(int $orgId,int $id,array $d):array{
 business_get($orgId,$id);$v=business_clean($d,true);
 if(array_key_exists('slug',$d)&&trim((string)$d['slug'])!=='')
  $v['slug']=cs_unique_slug('businesses',(string)$d['slug'],'organization_id=?',[$orgId],$id);
 if($v){$set=implode(',',array_map(fn($c)=>"$c=?",array_keys($v)));
  db()->prepare("UPDATE businesses SET $set WHERE organization_id=? AND id=?")
   ->execute(array_merge(array_values($v),[$orgId,$id]));}
 audit($orgId,null,'business.update',['id'=>$id]);return business_get($orgId,$id);}
/** Soft delete: archive (cards/products/history survive, public pages hide it). */
function business_archive(int $orgId,int $id):array{
 business_get($orgId,$id);
 db()->prepare("UPDATE businesses SET status='archived' WHERE organization_id=? AND id=?")->execute([$orgId,$id]);
 audit($orgId,null,'business.archive',['id'=>$id]);return business_get($orgId,$id);}

/* --------------------------------------------------------- business hours */
function business_hours(int $orgId,int $businessId):array{
 business_get($orgId,$businessId);
 $st=db()->prepare('SELECT * FROM business_hours WHERE organization_id=? AND business_id=? ORDER BY weekday');
 $st->execute([$orgId,$businessId]);return $st->fetchAll();}
/** Replace all 7 days atomically. $days: list of {weekday,opens_at,closes_at,is_closed,note}. */
function business_hours_set(int $orgId,int $businessId,array $days):array{
 business_get($orgId,$businessId);$rows=[];$seen=[];
 foreach($days as $day){if(!is_array($day))throw new InvalidArgumentException('hours must be a list of days.');
  $wd=(int)($day['weekday']??-1);
  if($wd<0||$wd>6||isset($seen[$wd]))throw new InvalidArgumentException('weekday must be 0-6, once each.');
  $seen[$wd]=true;$closed=cs_bool($day,'is_closed');
  $open=$closed?null:cs_str($day,'opens_at',8);$close=$closed?null:cs_str($day,'closes_at',8);
  if(!$closed){foreach([$open,$close] as $t)
    if($t===null||!preg_match('/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/',$t))
     throw new InvalidArgumentException('opens_at/closes_at must be HH:MM.');
   if($open>=$close)throw new InvalidArgumentException('opens_at must be before closes_at.');}
  $rows[]=[$orgId,$businessId,$wd,$open,$close,$closed,cs_str($day,'note',120)];}
 $pdo=db();$pdo->beginTransaction();
 try{$pdo->prepare('DELETE FROM business_hours WHERE organization_id=? AND business_id=?')->execute([$orgId,$businessId]);
  $ins=$pdo->prepare('INSERT INTO business_hours(organization_id,business_id,weekday,opens_at,closes_at,is_closed,note) VALUES(?,?,?,?,?,?,?)');
  foreach($rows as $r)$ins->execute($r);$pdo->commit();}
 catch(Throwable $e){$pdo->rollBack();throw $e;}
 return business_hours($orgId,$businessId);}

/* -------------------------------------------------------------- catalogue */
function category_list(int $orgId,int $businessId):array{
 business_get($orgId,$businessId);
 $st=db()->prepare("SELECT * FROM product_categories WHERE organization_id=? AND business_id=? AND status='active' ORDER BY sort_order,name");
 $st->execute([$orgId,$businessId]);return $st->fetchAll();}
function category_create(int $orgId,int $businessId,array $d):array{
 business_get($orgId,$businessId);$name=cs_str($d,'name',120,true);
 $slug=cs_unique_slug('product_categories',cs_str($d,'slug',100)??$name,
   'organization_id=? AND business_id=?',[$orgId,$businessId]);
 db()->prepare('INSERT INTO product_categories(organization_id,business_id,name,slug,sort_order) VALUES(?,?,?,?,?)')
  ->execute([$orgId,$businessId,$name,$slug,(int)($d['sort_order']??0)]);
 $st=db()->prepare('SELECT * FROM product_categories WHERE organization_id=? AND id=?');
 $st->execute([$orgId,(int)db()->lastInsertId()]);return $st->fetch();}
function category_archive(int $orgId,int $id):void{
 $st=db()->prepare("UPDATE product_categories SET status='archived' WHERE organization_id=? AND id=?");
 $st->execute([$orgId,$id]);if($st->rowCount()===0)throw new DomainException('Category not found.');}

function product_clean(int $orgId,int $businessId,array $d,bool $partial=false):array{
 $out=[];
 if(!$partial||array_key_exists('name',$d))$out['name']=cs_str($d,'name',190,true);
 if(!$partial||array_key_exists('description',$d))$out['description']=cs_str($d,'description',5000);
 if(!$partial||array_key_exists('sku',$d))$out['sku']=cs_str($d,'sku',80);
 if(!$partial||array_key_exists('image_url',$d))$out['image_url']=cs_url($d,'image_url');
 foreach(['price','compare_at_price'] as $k)
  if(!$partial||array_key_exists($k,$d)){
   if(!isset($d[$k])||$d[$k]==='')$out[$k]=null;
   elseif(!is_numeric($d[$k])||(float)$d[$k]<0)throw new InvalidArgumentException("$k must be 0 or more.");
   else $out[$k]=round((float)$d[$k],2);}
 if(array_key_exists('category_id',$d)){
  if(empty($d['category_id']))$out['category_id']=null;
  else{$st=db()->prepare('SELECT id FROM product_categories WHERE organization_id=? AND business_id=? AND id=?');
   $st->execute([$orgId,$businessId,(int)$d['category_id']]);
   if(!$st->fetchColumn())throw new InvalidArgumentException('category_id does not belong to this business.');
   $out['category_id']=(int)$d['category_id'];}}
 if(array_key_exists('stock_status',$d))$out['stock_status']=cs_enum($d,'stock_status',['in_stock','out_of_stock','preorder'],'in_stock');
 if(array_key_exists('status',$d))$out['status']=cs_enum($d,'status',['draft','published','archived'],'draft');
 if(array_key_exists('is_featured',$d))$out['is_featured']=cs_bool($d,'is_featured');
 if(array_key_exists('sort_order',$d))$out['sort_order']=(int)$d['sort_order'];
 return $out;}
function product_list(int $orgId,int $businessId,bool $publicOnly=false):array{
 business_get($orgId,$businessId);
 $st=db()->prepare('SELECT p.*,c.name category_name FROM products p
   LEFT JOIN product_categories c ON c.organization_id=p.organization_id AND c.id=p.category_id
   WHERE p.organization_id=? AND p.business_id=?'.
   ($publicOnly?" AND p.status='published'":" AND p.status<>'archived'").
   ' ORDER BY p.is_featured DESC,p.sort_order,p.name');
 $st->execute([$orgId,$businessId]);return $st->fetchAll();}
function product_get(int $orgId,int $id):array{
 $st=db()->prepare('SELECT * FROM products WHERE organization_id=? AND id=?');
 $st->execute([$orgId,$id]);$r=$st->fetch();
 if(!$r)throw new DomainException('Product not found.');return $r;}
function product_create(int $orgId,int $businessId,array $d):array{
 business_get($orgId,$businessId);plan_check_limit($orgId,'products');
 $v=product_clean($orgId,$businessId,$d);
 $v['slug']=cs_unique_slug('products',cs_str($d,'slug',120)??$v['name'],
   'organization_id=? AND business_id=?',[$orgId,$businessId]);
 $v['status']=$v['status']??'draft';$cols=array_keys($v);
 db()->prepare('INSERT INTO products(organization_id,business_id,'.implode(',',$cols).') VALUES(?,?,'.
  implode(',',array_fill(0,count($cols),'?')).')')
  ->execute(array_merge([$orgId,$businessId],array_values($v)));
 return product_get($orgId,(int)db()->lastInsertId());}
function product_update(int $orgId,int $id,array $d):array{
 $cur=product_get($orgId,$id);$v=product_clean($orgId,(int)$cur['business_id'],$d,true);
 if(array_key_exists('slug',$d)&&trim((string)$d['slug'])!=='')
  $v['slug']=cs_unique_slug('products',(string)$d['slug'],
    'organization_id=? AND business_id=?',[$orgId,(int)$cur['business_id']],$id);
 if($v){$set=implode(',',array_map(fn($c)=>"$c=?",array_keys($v)));
  db()->prepare("UPDATE products SET $set WHERE organization_id=? AND id=?")
   ->execute(array_merge(array_values($v),[$orgId,$id]));}
 return product_get($orgId,$id);}
function product_archive(int $orgId,int $id):array{
 product_get($orgId,$id);
 db()->prepare("UPDATE products SET status='archived' WHERE organization_id=? AND id=?")->execute([$orgId,$id]);
 return product_get($orgId,$id);}
/** Public catalogue: published products grouped under their category name. */
function catalogue_public(int $orgId,int $businessId):array{
 $biz=business_get($orgId,$businessId);
 if($biz['status']!=='published')throw new DomainException('Business not found.');
 return ['business'=>$biz,'categories'=>category_list($orgId,$businessId),
         'products'=>product_list($orgId,$businessId,true)];}

/* -------------------------------------------------------------- enquiries */
function enquiry_list(int $orgId,?string $status=null,int $limit=100):array{
 $sql='SELECT * FROM enquiries WHERE organization_id=?';$args=[$orgId];
 if($status!==null){if(!in_array($status,['new','read','replied','archived','spam'],true))
   throw new InvalidArgumentException('status is invalid.');$sql.=' AND status=?';$args[]=$status;}
 $st=db()->prepare($sql.' ORDER BY created_at DESC LIMIT '.max(1,min(500,$limit)));
 $st->execute($args);return $st->fetchAll();}
function enquiry_set_status(int $orgId,int $id,string $status):array{
 if(!in_array($status,['new','read','replied','archived','spam'],true))
  throw new InvalidArgumentException('status is invalid.');
 $st=db()->prepare('UPDATE enquiries SET status=? WHERE organization_id=? AND id=?');
 $st->execute([$status,$orgId,$id]);
 $st=db()->prepare('SELECT * FROM enquiries WHERE organization_id=? AND id=?');
 $st->execute([$orgId,$id]);$r=$st->fetch();
 if(!$r)throw new DomainException('Enquiry not found.');return $r;}
/**
 * Public enquiry submit. Honeypot: non-empty $d['website_hp'] (hidden field
 * humans never fill) silently pretends success and stores nothing.
 * Rate limit: 5/hour per (business, ip_hash). Throws DomainException with
 * 'rate' in message when limited so callers can answer 429.
 */
function enquiry_submit(int $orgId,int $businessId,?int $cardId,array $d):array{
 if(trim((string)($d['website_hp']??''))!=='')return ['ok'=>true,'spam'=>true,'id'=>null];
 $biz=business_get($orgId,$businessId);
 if($biz['status']!=='published')throw new DomainException('Business not found.');
 $name=cs_str($d,'name',120,true);$message=cs_str($d,'message',3000,true);
 $phone=cs_phone($d,'phone');$email=cs_email($d);
 if($phone===null&&$email===null)
  throw new InvalidArgumentException('Give a phone number or email so the business can reply.');
 $ipHash=cs_ip_hash();
 if($ipHash!==null){$st=db()->prepare('SELECT COUNT(*) FROM enquiries
   WHERE business_id=? AND ip_hash=? AND created_at>NOW()-INTERVAL 1 HOUR');
  $st->execute([$businessId,$ipHash]);
  if((int)$st->fetchColumn()>=5)
   throw new DomainException('rate: Too many enquiries. Please try again later.');}
 db()->prepare('INSERT INTO enquiries(organization_id,business_id,card_id,name,phone,email,subject,message,source,ip_hash,user_agent)
   VALUES(?,?,?,?,?,?,?,?,?,?,?)')
  ->execute([$orgId,$businessId,$cardId,$name,$phone,$email,cs_str($d,'subject',190),$message,
             cs_str($d,'source',40)??'card',$ipHash,substr((string)($_SERVER['HTTP_USER_AGENT']??''),0,500)]);
 $id=(int)db()->lastInsertId();
 analytics_track($orgId,'enquiry_submit',['business_id'=>$businessId,'card_id'=>$cardId]);
 return ['ok'=>true,'spam'=>false,'id'=>$id];}

/* -------------------------------------------------------------- analytics */
const ANALYTICS_EVENTS=['profile_view','qr_scan','call_click','whatsapp_click','email_click',
 'website_click','social_click','product_view','enquiry_submit','vcard_download','review_click'];
function analytics_track(int $orgId,string $event,array $ctx=[]):void{
 if(!in_array($event,ANALYTICS_EVENTS,true))return; // never break public page
 try{db()->prepare('INSERT INTO analytics_events
   (organization_id,business_id,card_id,qr_code_id,event_type,path,referer,ip_hash,user_agent,device_type,meta)
   VALUES(?,?,?,?,?,?,?,?,?,?,?)')
  ->execute([$orgId,$ctx['business_id']??null,$ctx['card_id']??null,$ctx['qr_code_id']??null,$event,
   isset($_SERVER['REQUEST_URI'])?substr((string)$_SERVER['REQUEST_URI'],0,500):null,
   isset($_SERVER['HTTP_REFERER'])?substr((string)$_SERVER['HTTP_REFERER'],0,500):null,
   cs_ip_hash(),substr((string)($_SERVER['HTTP_USER_AGENT']??''),0,500),cs_device_type(),
   isset($ctx['meta'])?json_encode($ctx['meta']):null]);}
 catch(Throwable $e){error_log('analytics_track: '.$e->getMessage());}}
function analytics_summary(int $orgId,int $days=30):array{
 $days=max(1,min(365,$days));
 // $days is a clamped int, safe to interpolate (INTERVAL placeholders are flaky on MariaDB).
 $q=function(string $sql)use($orgId){$st=db()->prepare($sql);$st->execute([$orgId]);return $st->fetchAll();};
 $byEvent=[];foreach($q('SELECT event_type,COUNT(*) total FROM analytics_events
   WHERE organization_id=? AND created_at>NOW()-INTERVAL '.$days.' DAY GROUP BY event_type') as $r)
  $byEvent[$r['event_type']]=(int)$r['total'];
 $daily=$q('SELECT DATE(created_at) day,event_type,COUNT(*) total FROM analytics_events
   WHERE organization_id=? AND created_at>NOW()-INTERVAL '.$days.' DAY
   GROUP BY DATE(created_at),event_type ORDER BY day');
 $topCards=$q('SELECT c.id,c.slug,c.display_name,COUNT(*) views FROM analytics_events a
   JOIN cards c ON c.organization_id=a.organization_id AND c.id=a.card_id
   WHERE a.organization_id=? AND a.created_at>NOW()-INTERVAL '.$days.' DAY AND a.event_type=\'profile_view\'
   GROUP BY c.id,c.slug,c.display_name ORDER BY views DESC LIMIT 10');
 $st=db()->prepare('SELECT COUNT(*) FROM qr_scans WHERE organization_id=? AND scanned_at>NOW()-INTERVAL '.$days.' DAY');
 $st->execute([$orgId]);$scans=(int)$st->fetchColumn();
 $st=db()->prepare('SELECT COUNT(*) FROM enquiries WHERE organization_id=? AND created_at>NOW()-INTERVAL '.$days.' DAY AND status<>\'spam\'');
 $st->execute([$orgId]);$enquiries=(int)$st->fetchColumn();
 return ['days'=>$days,'by_event'=>$byEvent,'daily'=>$daily,'top_cards'=>$topCards,
         'qr_scans'=>$scans,'enquiries'=>$enquiries];}
