<?php
declare(strict_types=1);
/**
 * Card Sathi JSON API. Vanilla PHP, session-cookie auth (same login as
 * index.php). Tenant = current_org() from verified membership; a client
 * organization_id is never trusted (mismatch = 403).
 *
 * Every non-GET request needs CSRF: header X-CSRF-Token or field _csrf.
 * Fetch a token first:  GET api.php?r=csrf
 * Responses: {ok:true,data:...} | {ok:false,error:"..."} + HTTP status.
 *
 * Public:  GET  r=csrf | r=plans | r=public-card&slug= | r=catalogue&slug=
 *          POST r=enquiry {slug,name,phone|email,message,website_hp(honeypot)}
 *          POST r=track   {slug,event}   (click events only)
 * Auth:    GET  r=me | r=businesses | r=business&id= | r=hours&business_id=
 *               r=cards | r=card&id= | r=qr | r=categories&business_id=
 *               r=products&business_id= | r=product&id= | r=enquiries&status=
 *               r=analytics-summary&days=30 | r=subscription
 *          POST r=businesses | r=businesses/update?id= | r=businesses/archive?id=
 *               r=hours {business_id,days[]} | r=cards | r=cards/update?id=
 *               r=cards/archive?id= | r=social-links {card_id,links[]}
 *               r=qr | r=qr/revoke?id= | r=qr/status?id= | r=qr/destination?id=
 *               r=categories | r=categories/archive?id= | r=products
 *               r=products/update?id= | r=products/archive?id=
 *               r=enquiries/status?id= | r=subscription {plan_slug,cycle}
 *          PUT/PATCH on r=businesses|cards|products&id= = update,
 *          DELETE on the same = archive.
 */
require_once __DIR__.'/../app/cards.php';
start_session();
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function api_out(int $status,$data):void{http_response_code($status);
 echo json_encode(['ok'=>true,'data'=>$data]);exit;}
function api_err(int $status,string $msg):void{http_response_code($status);
 echo json_encode(['ok'=>false,'error'=>$msg]);exit;}
$raw=file_get_contents('php://input')?:'';
$body=[];
if($raw!==''&&str_starts_with(ltrim($raw),'{')){
 $decoded=json_decode($raw,true);
 if(!is_array($decoded))api_err(400,'Request body is not valid JSON.');
 $body=$decoded;}
$in=array_merge($_POST,$body);
$r=(string)($_GET['r']??'');
$method=strtoupper($_SERVER['REQUEST_METHOD']??'GET');
$id=isset($_GET['id'])?(int)$_GET['id']:(isset($in['id'])?(int)$in['id']:0);
function api_csrf(array $in):void{
 $given=(string)($_SERVER['HTTP_X_CSRF_TOKEN']??($in['_csrf']??''));
 if(empty($_SESSION['_csrf'])||!hash_equals($_SESSION['_csrf'],$given))api_err(419,'Session expired. Refresh and try again.');}
function api_require_id(int $id):int{if($id<=0)api_err(422,'id is required.');return $id;}

try{
/* ------------------------------------------------------------ public */
if($r==='csrf'&&$method==='GET'){
 $u=current_user();$org=$u?current_org($u):null;
 api_out(200,['csrf_token'=>csrf_token(),'user'=>$u,
  'organization'=>$org?['id'=>(int)$org['id'],'name'=>$org['name'],'role'=>$org['role']]:null]);}
if($r==='plans'&&$method==='GET')api_out(200,plan_list());
if($r==='public-card'&&$method==='GET'){
 $p=public_profile_by_slug((string)($_GET['slug']??''));
 if(!$p)api_err(404,'Card not found.');
 api_out(200,public_profile_clean($p));}
if($r==='catalogue'&&$method==='GET'){
 $p=public_profile_by_slug((string)($_GET['slug']??''));
 if(!$p||!$p['business'])api_err(404,'Business not found.');
 $clean=public_profile_clean($p);
 api_out(200,['business'=>$clean['business'],'categories'=>$clean['categories'],
              'products'=>$clean['products']]);}
if($r==='enquiry'&&$method==='POST'){
 api_csrf($in);
 $p=public_profile_by_slug((string)($in['slug']??''));
 if(!$p||!$p['business'])api_err(404,'Business not found.');
 api_out(201,enquiry_submit((int)$p['organization_id'],(int)$p['business']['id'],
  $p['card']?(int)$p['card']['id']:null,$in));}
if($r==='track'&&$method==='POST'){
 api_csrf($in);
 $event=(string)($in['event']??'');
 if(!in_array($event,['call_click','whatsapp_click','email_click','website_click',
    'social_click','product_view','review_click'],true))
  api_err(422,'event is not trackable from the client.');
 $p=public_profile_by_slug((string)($in['slug']??''));
 if(!$p)api_err(404,'Card not found.');
 analytics_track((int)$p['organization_id'],$event,
  ['business_id'=>$p['business']['id']??null,'card_id'=>$p['card']['id']??null,
   'meta'=>isset($in['meta'])&&is_array($in['meta'])?$in['meta']:null]);
 api_out(202,['tracked'=>true]);}

/* -------------------------------------------------------------- auth */
$user=current_user();if(!$user)api_err(401,'Login required.');
$org=current_org($user);if(!$org)api_err(403,'No organization. Create one from the dashboard.');
$orgId=(int)$org['id'];
$claimed=$_GET['organization_id']??($in['organization_id']??null);
if($claimed!==null&&(int)$claimed!==$orgId)
 api_err(403,'organization_id does not match your current organization. Switch organization first.');
if($method!=='GET')api_csrf($in);
$perm=function(string $p)use($user,$orgId):void{
 if(!can($user,$orgId,$p))api_err(403,'Your role cannot do that ('.$p.').');};
// REST verbs map onto the POST update/archive actions.
if(in_array($method,['PUT','PATCH','DELETE'],true)){
 $r.='/'.($method==='DELETE'?'archive':'update');$method='POST';}

if($r==='me'&&$method==='GET')
 api_out(200,['user'=>$user,'organization'=>$org,'memberships'=>memberships((int)$user['id'])]);
elseif($r==='subscription'&&$method==='GET'){$perm('billing.manage');
 api_out(200,subscription_current($orgId));}
elseif($r==='subscription'&&$method==='POST'){$perm('billing.manage');
 api_out(200,subscription_assign($orgId,(string)($in['plan_slug']??''),
  (string)($in['cycle']??'free')));}

elseif($r==='businesses'&&$method==='GET'){$perm('cards.view');
 api_out(200,business_list($orgId));}
elseif($r==='business'&&$method==='GET'){$perm('cards.view');
 $biz=business_get($orgId,api_require_id($id));
 api_out(200,$biz+['hours'=>business_hours($orgId,(int)$biz['id'])]);}
elseif($r==='businesses'&&$method==='POST'){$perm('business.manage');
 api_out(201,business_create($orgId,$in));}
elseif($r==='businesses/update'&&$method==='POST'){$perm('business.manage');
 api_out(200,business_update($orgId,api_require_id($id),$in));}
elseif($r==='businesses/archive'&&$method==='POST'){$perm('business.manage');
 api_out(200,business_archive($orgId,api_require_id($id)));}
elseif($r==='hours'&&$method==='GET'){$perm('cards.view');
 api_out(200,business_hours($orgId,(int)($_GET['business_id']??0)));}
elseif($r==='hours'&&$method==='POST'){$perm('business.manage');
 if(!isset($in['days'])||!is_array($in['days']))api_err(422,'days[] is required.');
 api_out(200,business_hours_set($orgId,(int)($in['business_id']??0),$in['days']));}

elseif($r==='cards'&&$method==='GET'){$perm('cards.view');api_out(200,card_list($orgId));}
elseif($r==='card'&&$method==='GET'){$perm('cards.view');
 $card=card_get($orgId,api_require_id($id));
 api_out(200,$card+['social_links'=>card_social_list($orgId,(int)$card['id'])]);}
elseif($r==='cards'&&$method==='POST'){$perm('cards.manage');
 api_out(201,card_create($orgId,$in));}
elseif($r==='cards/update'&&$method==='POST'){$perm('cards.manage');
 api_out(200,card_update($orgId,api_require_id($id),$in));}
elseif($r==='cards/archive'&&$method==='POST'){$perm('cards.manage');
 api_out(200,card_archive($orgId,api_require_id($id)));}
elseif($r==='social-links'&&$method==='POST'){$perm('cards.manage');
 if(!isset($in['links'])||!is_array($in['links']))api_err(422,'links[] is required.');
 api_out(200,card_social_set($orgId,(int)($in['card_id']??0),$in['links']));}

elseif($r==='qr'&&$method==='GET'){$perm('cards.view');api_out(200,qr_list($orgId));}
elseif($r==='qr'&&$method==='POST'){$perm('qr.manage');api_out(201,qr_create($orgId,$in));}
elseif($r==='qr/revoke'&&$method==='POST'){$perm('qr.manage');
 api_out(200,qr_revoke($orgId,api_require_id($id)));}
elseif($r==='qr/status'&&$method==='POST'){$perm('qr.manage');
 api_out(200,qr_set_status($orgId,api_require_id($id),(string)($in['status']??'')));}
elseif($r==='qr/destination'&&$method==='POST'){$perm('qr.manage');
 api_out(200,qr_update_destination($orgId,api_require_id($id),$in));}

elseif($r==='categories'&&$method==='GET'){$perm('cards.view');
 api_out(200,category_list($orgId,(int)($_GET['business_id']??0)));}
elseif($r==='categories'&&$method==='POST'){$perm('products.manage');
 api_out(201,category_create($orgId,(int)($in['business_id']??0),$in));}
elseif($r==='categories/archive'&&$method==='POST'){$perm('products.manage');
 category_archive($orgId,api_require_id($id));api_out(200,['archived'=>true]);}
elseif($r==='products'&&$method==='GET'){$perm('cards.view');
 api_out(200,product_list($orgId,(int)($_GET['business_id']??0)));}
elseif($r==='product'&&$method==='GET'){$perm('cards.view');
 api_out(200,product_get($orgId,api_require_id($id)));}
elseif($r==='products'&&$method==='POST'){$perm('products.manage');
 api_out(201,product_create($orgId,(int)($in['business_id']??0),$in));}
elseif($r==='products/update'&&$method==='POST'){$perm('products.manage');
 api_out(200,product_update($orgId,api_require_id($id),$in));}
elseif($r==='products/archive'&&$method==='POST'){$perm('products.manage');
 api_out(200,product_archive($orgId,api_require_id($id)));}

elseif($r==='enquiries'&&$method==='GET'){$perm('enquiries.view');
 api_out(200,enquiry_list($orgId,isset($_GET['status'])?(string)$_GET['status']:null,
  (int)($_GET['limit']??100)));}
elseif($r==='enquiries/status'&&$method==='POST'){$perm('enquiries.manage');
 api_out(200,enquiry_set_status($orgId,api_require_id($id),(string)($in['status']??'')));}
elseif($r==='analytics-summary'&&$method==='GET'){$perm('analytics.view');
 api_out(200,analytics_summary($orgId,(int)($_GET['days']??30)));}
else api_err(404,'Unknown endpoint or method.');

}catch(InvalidArgumentException $e){api_err(422,$e->getMessage());}
catch(DomainException $e){$m=$e->getMessage();
 if(str_starts_with($m,'rate:'))api_err(429,trim(substr($m,5)));
 if(str_contains($m,'plan limit'))api_err(403,$m);
 api_err(404,$m);}
catch(PDOException $e){error_log('api: '.$e->getMessage());
 api_err(500,'Database error. Is the backend installed and migrated (002)?');}
catch(Throwable $e){error_log('api: '.$e->getMessage());api_err(500,'Unexpected error.');}
