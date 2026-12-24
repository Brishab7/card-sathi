<?php
declare(strict_types=1);
/**
 * Card Sathi Phase 3-4: cards, social links, dynamic QR, public profile.
 * Tenant rule as in business.php: $orgId from current_org() only.
 * Public functions take a slug/token and only ever expose published rows.
 */
require_once __DIR__.'/business.php';

/* ------------------------------------------------------------------ cards */
function card_clean(int $orgId,array $d,bool $partial=false):array{
 $out=[];
 if(!$partial||array_key_exists('display_name',$d))$out['display_name']=cs_str($d,'display_name',160,true);
 foreach(['title'=>160,'address'=>255,'template'=>50] as $k=>$max)
  if(!$partial||array_key_exists($k,$d))$out[$k]=cs_str($d,$k,$max);
 if(!$partial||array_key_exists('bio',$d))$out['bio']=cs_str($d,'bio',3000);
 foreach(['phone','whatsapp'] as $k)if(!$partial||array_key_exists($k,$d))$out[$k]=cs_phone($d,$k);
 if(!$partial||array_key_exists('email',$d))$out['email']=cs_email($d);
 foreach(['website','avatar_url','cover_url'] as $k)
  if(!$partial||array_key_exists($k,$d))$out[$k]=cs_url($d,$k);
 if(array_key_exists('business_id',$d)){
  if(empty($d['business_id']))$out['business_id']=null;
  else{business_get($orgId,(int)$d['business_id']);$out['business_id']=(int)$d['business_id'];}}
 if(array_key_exists('theme_color',$d)){
  $c=cs_str($d,'theme_color',7)??'#087F8C';
  if(!preg_match('/^#[0-9A-Fa-f]{6}$/',$c))throw new InvalidArgumentException('theme_color must be #RRGGBB.');
  $out['theme_color']=strtoupper($c);}
 if(array_key_exists('status',$d))$out['status']=cs_enum($d,'status',['draft','published','suspended','archived'],'draft');
 if(array_key_exists('is_primary',$d))$out['is_primary']=cs_bool($d,'is_primary');
 if(array_key_exists('sort_order',$d))$out['sort_order']=(int)$d['sort_order'];
 return $out;}
function card_list(int $orgId):array{
 $st=db()->prepare("SELECT c.*,b.name business_name FROM cards c
   LEFT JOIN businesses b ON b.organization_id=c.organization_id AND b.id=c.business_id
   WHERE c.organization_id=? AND c.status<>'archived' ORDER BY c.is_primary DESC,c.sort_order,c.display_name");
 $st->execute([$orgId]);return $st->fetchAll();}
function card_get(int $orgId,int $id):array{
 $st=db()->prepare('SELECT * FROM cards WHERE organization_id=? AND id=?');
 $st->execute([$orgId,$id]);$r=$st->fetch();
 if(!$r)throw new DomainException('Card not found.');return $r;}
function card_create(int $orgId,array $d):array{
 plan_check_limit($orgId,'cards');$v=card_clean($orgId,$d);
 // Card slug is the public URL: globally unique across all tenants.
 $v['slug']=cs_unique_slug('cards',cs_str($d,'slug',100)??$v['display_name'],'',[]);
 $v['template']=$v['template']??'classic';$v['status']=$v['status']??'draft';
 $cols=array_keys($v);$pdo=db();$pdo->beginTransaction();
 try{$pdo->prepare('INSERT INTO cards(organization_id,'.implode(',',$cols).') VALUES(?,'.
   implode(',',array_fill(0,count($cols),'?')).')')
   ->execute(array_merge([$orgId],array_values($v)));
  $row=card_get($orgId,(int)$pdo->lastInsertId());
  if(isset($d['social_links'])&&is_array($d['social_links']))
   card_social_set($orgId,(int)$row['id'],$d['social_links']);
  $pdo->commit();}catch(Throwable $e){if($pdo->inTransaction())$pdo->rollBack();throw $e;}
 audit($orgId,null,'card.create',['id'=>(int)$row['id'],'slug'=>$row['slug']]);return $row;}
function card_update(int $orgId,int $id,array $d):array{
 card_get($orgId,$id);$v=card_clean($orgId,$d,true);
 if(array_key_exists('slug',$d)&&trim((string)$d['slug'])!=='')
  $v['slug']=cs_unique_slug('cards',(string)$d['slug'],'',[],$id);
 if($v){$set=implode(',',array_map(fn($c)=>"$c=?",array_keys($v)));
  db()->prepare("UPDATE cards SET $set WHERE organization_id=? AND id=?")
   ->execute(array_merge(array_values($v),[$orgId,$id]));}
 if(isset($d['social_links'])&&is_array($d['social_links']))
  card_social_set($orgId,$id,$d['social_links']);
 audit($orgId,null,'card.update',['id'=>$id]);return card_get($orgId,$id);}
function card_archive(int $orgId,int $id):array{
 card_get($orgId,$id);
 db()->prepare("UPDATE cards SET status='archived' WHERE organization_id=? AND id=?")->execute([$orgId,$id]);
 audit($orgId,null,'card.archive',['id'=>$id]);return card_get($orgId,$id);}

/* ------------------------------------------------------------ social links */
const SOCIAL_PLATFORMS=['facebook','instagram','tiktok','youtube','linkedin','twitter',
 'threads','snapchat','telegram','viber','whatsapp','website','google','other'];
function card_social_list(int $orgId,int $cardId,bool $publicOnly=false):array{
 $st=db()->prepare('SELECT * FROM card_social_links WHERE organization_id=? AND card_id=?'.
  ($publicOnly?' AND is_visible=1':'').' ORDER BY sort_order,id');
 $st->execute([$orgId,$cardId]);return $st->fetchAll();}
/** Replace a card's links atomically. $links: list of {platform,url,label?,is_visible?}. */
function card_social_set(int $orgId,int $cardId,array $links):array{
 card_get($orgId,$cardId);$rows=[];
 foreach($links as $i=>$link){if(!is_array($link))throw new InvalidArgumentException('social_links must be a list.');
  $platform=cs_enum($link,'platform',SOCIAL_PLATFORMS,'other');
  $url=cs_url($link,'url');
  if($url===null)throw new InvalidArgumentException('social link url is required.');
  $rows[]=[$orgId,$cardId,$platform,cs_str($link,'label',80),$url,
           (int)($link['sort_order']??$i),array_key_exists('is_visible',$link)?cs_bool($link,'is_visible'):1];}
 $pdo=db();$ownTx=!$pdo->inTransaction();if($ownTx)$pdo->beginTransaction();
 try{$pdo->prepare('DELETE FROM card_social_links WHERE organization_id=? AND card_id=?')->execute([$orgId,$cardId]);
  $ins=$pdo->prepare('INSERT INTO card_social_links(organization_id,card_id,platform,label,url,sort_order,is_visible) VALUES(?,?,?,?,?,?,?)');
  foreach($rows as $r)$ins->execute($r);if($ownTx)$pdo->commit();}
 catch(Throwable $e){if($ownTx&&$pdo->inTransaction())$pdo->rollBack();throw $e;}
 return card_social_list($orgId,$cardId);}

/* ------------------------------------------------------------- dynamic QR */
function qr_url(array $qr):string{
 return rtrim((string)cfg('app_url'),'/').'/qr.php?t='.urlencode((string)$qr['token']);}
function qr_list(int $orgId):array{
 $st=db()->prepare('SELECT * FROM qr_codes WHERE organization_id=? ORDER BY created_at DESC');
 $st->execute([$orgId]);
 return array_map(fn($r)=>$r+['qr_url'=>qr_url($r)],$st->fetchAll());}
function qr_get(int $orgId,int $id):array{
 $st=db()->prepare('SELECT * FROM qr_codes WHERE organization_id=? AND id=?');
 $st->execute([$orgId,$id]);$r=$st->fetch();
 if(!$r)throw new DomainException('QR code not found.');
 return $r+['qr_url'=>qr_url($r)];}
/**
 * Create a dynamic QR. Destination: card | business | google_review |
 * whatsapp (resolved live from the linked business/card, so editing the
 * profile updates every printed QR) or url (fixed https destination).
 */
function qr_create(int $orgId,array $d):array{
 plan_check_limit($orgId,'qr_codes');
 $type=cs_enum($d,'destination_type',['card','business','url','google_review','whatsapp'],'card');
 $cardId=!empty($d['card_id'])?(int)$d['card_id']:null;
 $businessId=!empty($d['business_id'])?(int)$d['business_id']:null;
 if($cardId!==null){$card=card_get($orgId,$cardId);
  if($businessId===null&&!empty($card['business_id']))$businessId=(int)$card['business_id'];}
 if($businessId!==null)business_get($orgId,$businessId);
 $destUrl=null;
 if($type==='card'&&$cardId===null)throw new InvalidArgumentException('card_id is required for a card QR.');
 if(in_array($type,['business','google_review','whatsapp'],true)&&$businessId===null&&$cardId===null)
  throw new InvalidArgumentException('business_id or card_id is required for this QR type.');
 if($type==='url'){$destUrl=cs_url($d,'destination_url');
  if($destUrl===null)throw new InvalidArgumentException('destination_url is required for a url QR.');}
 $expires=null;
 if(!empty($d['expires_at'])){$ts=strtotime((string)$d['expires_at']);
  if($ts===false)throw new InvalidArgumentException('expires_at is invalid.');
  $expires=date('Y-m-d H:i:s',$ts);}
 for($try=0;$try<5;$try++){
  $token=bin2hex(random_bytes(16)); // 32 hex chars, unguessable enough for a printed code
  try{db()->prepare('INSERT INTO qr_codes(organization_id,business_id,card_id,token,label,destination_type,destination_url,expires_at)
     VALUES(?,?,?,?,?,?,?,?)')
    ->execute([$orgId,$businessId,$cardId,$token,cs_str($d,'label',120),$type,$destUrl,$expires]);
   break;}
  catch(PDOException $e){if($try===4)throw $e;}} // token collision: retry
 $row=qr_get($orgId,(int)db()->lastInsertId());
 audit($orgId,null,'qr.create',['id'=>(int)$row['id'],'type'=>$type]);return $row;}
function qr_set_status(int $orgId,int $id,string $status):array{
 if(!in_array($status,['active','paused','revoked'],true))
  throw new InvalidArgumentException('status is invalid.');
 qr_get($orgId,$id);
 db()->prepare('UPDATE qr_codes SET status=? WHERE organization_id=? AND id=?')->execute([$status,$orgId,$id]);
 audit($orgId,null,'qr.'.$status,['id'=>$id]);return qr_get($orgId,$id);}
function qr_revoke(int $orgId,int $id):array{return qr_set_status($orgId,$id,'revoked');}
/** Update where a printed QR points, without reprinting it. */
function qr_update_destination(int $orgId,int $id,array $d):array{
 $qr=qr_get($orgId,$id);
 if($qr['status']==='revoked')throw new DomainException('A revoked QR cannot be changed. Create a new one.');
 $type=cs_enum($d,'destination_type',['card','business','url','google_review','whatsapp'],$qr['destination_type']);
 $cardId=array_key_exists('card_id',$d)?(!empty($d['card_id'])?(int)$d['card_id']:null):($qr['card_id']?(int)$qr['card_id']:null);
 $businessId=array_key_exists('business_id',$d)?(!empty($d['business_id'])?(int)$d['business_id']:null):($qr['business_id']?(int)$qr['business_id']:null);
 if($cardId!==null)card_get($orgId,$cardId);
 if($businessId!==null)business_get($orgId,$businessId);
 $destUrl=$type==='url'?(cs_url($d,'destination_url')??$qr['destination_url']):null;
 if($type==='url'&&!$destUrl)throw new InvalidArgumentException('destination_url is required for a url QR.');
 if($type==='card'&&$cardId===null)throw new InvalidArgumentException('card_id is required for a card QR.');
 db()->prepare('UPDATE qr_codes SET destination_type=?,destination_url=?,card_id=?,business_id=? WHERE organization_id=? AND id=?')
  ->execute([$type,$destUrl,$cardId,$businessId,$orgId,$id]);
 audit($orgId,null,'qr.destination_update',['id'=>$id]);return qr_get($orgId,$id);}

/**
 * Resolve a scanned token to its live destination and log the scan.
 * Returns ['status'=>'ok','url'=>...] | ['status'=>'not_found'] |
 * ['status'=>'gone','reason'=>'revoked|paused|expired|unpublished'].
 */
function qr_resolve(string $token):array{
 if(!preg_match('/^[A-Za-z0-9_-]{8,64}$/',$token))return ['status'=>'not_found'];
 $st=db()->prepare('SELECT * FROM qr_codes WHERE token=?');$st->execute([$token]);
 $qr=$st->fetch();if(!$qr)return ['status'=>'not_found'];
 if($qr['status']!=='active')return ['status'=>'gone','reason'=>$qr['status']];
 if(!empty($qr['expires_at'])&&strtotime($qr['expires_at'])<time())
  return ['status'=>'gone','reason'=>'expired'];
 $orgId=(int)$qr['organization_id'];$url=null;$card=null;$biz=null;
 if(!empty($qr['card_id'])){$st=db()->prepare("SELECT * FROM cards WHERE organization_id=? AND id=? AND status='published'");
  $st->execute([$orgId,$qr['card_id']]);$card=$st->fetch()?:null;}
 if(!empty($qr['business_id'])){$st=db()->prepare("SELECT * FROM businesses WHERE organization_id=? AND id=? AND status='published'");
  $st->execute([$orgId,$qr['business_id']]);$biz=$st->fetch()?:null;}
 $base=rtrim((string)cfg('app_url'),'/');
 switch($qr['destination_type']){
  case 'url':$url=$qr['destination_url'];break;
  case 'google_review':$url=$biz['google_review_url']??null;break;
  case 'whatsapp':$num=$biz['whatsapp']??($card['whatsapp']??null);
   $url=$num?'https://wa.me/'.preg_replace('/\D/','',$num):null;break;
  case 'business':$url=$biz?$base.'/card.php?slug='.urlencode($biz['slug']):null;break;
  default:$url=$card?$base.'/card.php?slug='.urlencode($card['slug']):null;}
 if(!$url)return ['status'=>'gone','reason'=>'unpublished'];
 // Log scan + analytics; a logging failure must not break the redirect.
 try{db()->prepare('INSERT INTO qr_scans(organization_id,qr_code_id,ip_hash,user_agent,referer,device_type) VALUES(?,?,?,?,?,?)')
   ->execute([$orgId,$qr['id'],cs_ip_hash(),substr((string)($_SERVER['HTTP_USER_AGENT']??''),0,500),
              isset($_SERVER['HTTP_REFERER'])?substr((string)$_SERVER['HTTP_REFERER'],0,500):null,cs_device_type()]);
  db()->prepare('UPDATE qr_codes SET scan_count=scan_count+1,last_scanned_at=NOW() WHERE id=?')->execute([$qr['id']]);}
 catch(Throwable $e){error_log('qr_resolve log: '.$e->getMessage());}
 analytics_track($orgId,'qr_scan',['business_id'=>$qr['business_id'],'card_id'=>$qr['card_id'],'qr_code_id'=>$qr['id']]);
 return ['status'=>'ok','url'=>$url,'qr'=>$qr];}

/* ---------------------------------------------------------- public profile */
/**
 * Public profile by card slug (primary), falling back to a business slug
 * when exactly one published business matches (its primary/first published
 * card is shown, or a business-only profile). Returns null when nothing
 * published matches — drafts/suspended/archived are never exposed.
 */
function public_profile_by_slug(string $slug):?array{
 $slug=slugify($slug);
 $st=db()->prepare("SELECT * FROM cards WHERE slug=? AND status='published'");$st->execute([$slug]);
 $card=$st->fetch()?:null;$biz=null;
 if($card&&!empty($card['business_id'])){
  $st=db()->prepare("SELECT * FROM businesses WHERE organization_id=? AND id=? AND status='published'");
  $st->execute([$card['organization_id'],$card['business_id']]);$biz=$st->fetch()?:null;}
 if(!$card){
  $st=db()->prepare("SELECT * FROM businesses WHERE slug=? AND status='published'");$st->execute([$slug]);
  $matches=$st->fetchAll();if(count($matches)!==1)return null;$biz=$matches[0];
  $st=db()->prepare("SELECT * FROM cards WHERE organization_id=? AND business_id=? AND status='published'
    ORDER BY is_primary DESC,sort_order LIMIT 1");$st->execute([$biz['organization_id'],$biz['id']]);
  $card=$st->fetch()?:null;}
 $orgId=(int)($card['organization_id']??$biz['organization_id']);
 return ['organization_id'=>$orgId,'card'=>$card,'business'=>$biz,
  'social_links'=>$card?card_social_list($orgId,(int)$card['id'],true):[],
  'hours'=>$biz?business_hours($orgId,(int)$biz['id']):[],
  'products'=>$biz?product_list($orgId,(int)$biz['id'],true):[],
  'categories'=>$biz?category_list($orgId,(int)$biz['id']):[]];}
/** Strip internal fields before anything public leaves the server. */
function public_profile_clean(array $p):array{
 $drop=['organization_id','registration_no','ip_hash'];
 foreach(['card','business'] as $k)if(!empty($p[$k]))
  foreach($drop as $f)unset($p[$k][$f]);
 unset($p['organization_id']);
 foreach($p['products'] as &$prod)unset($prod['organization_id'],$prod['sku']);
 return $p;}
