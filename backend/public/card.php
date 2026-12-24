<?php
declare(strict_types=1);
/** Public card/business profile: card.php?slug=<card-or-business-slug>
 *  Also: ?slug=..&vcard=1 downloads a .vcf. Enquiry form POSTs here. */
require_once __DIR__.'/../app/cards.php';
start_session();
$slug=(string)($_GET['slug']??'');
try{$profile=$slug!==''?public_profile_by_slug($slug):null;}
catch(Throwable $e){error_log($e->getMessage());$profile=null;}
function page404():void{http_response_code(404);
 echo '<!doctype html><html lang="en"><head><meta charset="utf-8">'
 .'<meta name="viewport" content="width=device-width,initial-scale=1"><title>Not found · Card Sathi</title>'
 .'<link rel="stylesheet" href="assets/css/app.css"></head><body><main>'
 .'<h1>Card not found</h1><p>This card may have been unpublished or the link is wrong.</p>'
 .'<p><a class="btn primary" href="index.php">Card Sathi home</a></p></main></body></html>';exit;}
if(!$profile)page404();
$card=$profile['card'];$biz=$profile['business'];$orgId=(int)$profile['organization_id'];
$name=$card['display_name']??$biz['name'];
$title=$card['title']??($biz['tagline']??($biz['category']??null));
$phone=$card['phone']??($biz['phone']??null);
$whatsapp=$card['whatsapp']??($biz['whatsapp']??null);
$email=$card['email']??($biz['email']??null);
$website=$card['website']??($biz['website']??null);
$address=$card['address']??($biz?trim(($biz['address']??'').' '.($biz['city']??'')):null);
$accent=$card['theme_color']??'#087F8C';
if(!preg_match('/^#[0-9A-Fa-f]{6}$/',$accent))$accent='#087F8C';

/* vCard download */
if(isset($_GET['vcard'])){
 analytics_track($orgId,'vcard_download',['business_id'=>$biz['id']??null,'card_id'=>$card['id']??null]);
 $esc=fn($v)=>str_replace([',',';',"\n"],['\,','\;','\\n'],(string)$v);
 header('Content-Type: text/vcard; charset=utf-8');
 header('Content-Disposition: attachment; filename="'.slugify($name).'.vcf"');
 echo "BEGIN:VCARD\r\nVERSION:3.0\r\nFN:".$esc($name)."\r\n";
 if($biz)echo "ORG:".$esc($biz['name'])."\r\n";
 if($title)echo "TITLE:".$esc($title)."\r\n";
 if($phone)echo "TEL;TYPE=CELL:".$esc($phone)."\r\n";
 if($email)echo "EMAIL:".$esc($email)."\r\n";
 if($website)echo "URL:".$esc($website)."\r\n";
 if($address)echo "ADR:;;".$esc($address).";;;;\r\n";
 echo "END:VCARD\r\n";exit;}

/* Enquiry submit (CSRF + honeypot + rate limit in enquiry_submit) */
$notice=null;$noticeType='ok';
if($_SERVER['REQUEST_METHOD']==='POST'){
 csrf_token(); // ensure a session token exists, so an empty _csrf can never match
 csrf_check();
 if(!$biz){$notice='Enquiries are not open for this card yet.';$noticeType='error';}
 else try{
  $res=enquiry_submit($orgId,(int)$biz['id'],$card?(int)$card['id']:null,$_POST);
  $notice='Thank you! Your enquiry has been sent.'; // same message for honeypot spam
 }catch(DomainException $e){
  $notice=str_starts_with($e->getMessage(),'rate:')
   ?'Too many enquiries. Please try again later.':'Enquiries are not open right now.';
  $noticeType='error';
 }catch(InvalidArgumentException $e){$notice=$e->getMessage();$noticeType='error';}
} else {
 if(cs_device_type()!=='bot')
  analytics_track($orgId,'profile_view',['business_id'=>$biz['id']??null,'card_id'=>$card['id']??null]);
}
$days=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
$fmtTime=fn($t)=>$t?date('g:i A',strtotime($t)):'';
?>
<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title><?=e($name)?><?= $biz&&$card?' · '.e($biz['name']):''?> · Card Sathi</title>
<meta name="description" content="<?=e($card['bio']??($biz['description']??$name))?>">
<link rel="stylesheet" href="assets/css/app.css">
<style>:root{--accent:<?=e($accent)?>}.primary{background:var(--accent);border-color:var(--accent)}
.profile{text-align:center}.avatar{width:104px;height:104px;border-radius:50%;object-fit:cover}
.actions{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin:16px 0}
.actions a{flex:1 1 120px;text-align:center}.price{font-weight:800;color:var(--accent)}
.hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
table.hours{width:100%;border-collapse:collapse}table.hours td{padding:6px 0;border-bottom:1px solid var(--border)}</style>
</head><body><main>
<section class="card profile">
 <?php if(!empty($card['avatar_url'])||!empty($biz['logo_url'])):?>
  <img class="avatar" src="<?=e($card['avatar_url']??$biz['logo_url'])?>" alt="<?=e($name)?>">
 <?php endif;?>
 <h1><?=e($name)?></h1>
 <?php if($title):?><p class="muted"><?=e($title)?></p><?php endif;?>
 <?php if($card&&$biz):?><p><strong><?=e($biz['name'])?></strong><?php if($biz['category']):?> · <?=e($biz['category'])?><?php endif;?></p><?php endif;?>
 <?php if(!empty($card['bio'])):?><p><?=nl2br(e($card['bio']))?></p>
 <?php elseif(!empty($biz['description'])):?><p><?=nl2br(e($biz['description']))?></p><?php endif;?>
 <div class="actions">
  <?php if($phone):?><a class="btn primary" href="tel:<?=e(preg_replace('/[^\d+]/','',$phone))?>">Call</a><?php endif;?>
  <?php if($whatsapp):?><a class="btn" href="https://wa.me/<?=e(preg_replace('/\D/','',$whatsapp))?>" target="_blank" rel="noopener">WhatsApp</a><?php endif;?>
  <?php if($email):?><a class="btn" href="mailto:<?=e($email)?>">Email</a><?php endif;?>
  <?php if($website):?><a class="btn" href="<?=e($website)?>" target="_blank" rel="noopener">Website</a><?php endif;?>
  <a class="btn" href="card.php?slug=<?=e(urlencode($slug))?>&amp;vcard=1">Save contact</a>
 </div>
 <?php if($address):?><p class="muted"><?=e($address)?>
  <?php if(!empty($biz['map_url'])):?> · <a href="<?=e($biz['map_url'])?>" target="_blank" rel="noopener">Directions</a><?php endif;?></p><?php endif;?>
 <?php if(!empty($biz['google_review_url'])):?>
  <p><a class="btn" href="<?=e($biz['google_review_url'])?>" target="_blank" rel="noopener">Review us on Google</a></p><?php endif;?>
 <?php if($profile['social_links']):?><div class="actions">
  <?php foreach($profile['social_links'] as $link):?>
   <a class="btn" href="<?=e($link['url'])?>" target="_blank" rel="noopener"><?=e($link['label']?:ucfirst($link['platform']))?></a>
  <?php endforeach;?></div><?php endif;?>
</section>

<?php if($profile['hours']):?><section class="card"><h2>Opening hours</h2>
 <table class="hours"><?php foreach($profile['hours'] as $h):?>
  <tr><td><?=e($days[(int)$h['weekday']]??'')?></td>
  <td><?php if($h['is_closed']):?>Closed<?php else:?><?=e($fmtTime($h['opens_at']))?> – <?=e($fmtTime($h['closes_at']))?><?php endif;?>
  <?php if($h['note']):?> <span class="muted">(<?=e($h['note'])?>)</span><?php endif;?></td></tr>
 <?php endforeach;?></table></section><?php endif;?>

<?php if($profile['products']):?><section class="card"><h2>Products &amp; services</h2>
 <?php foreach($profile['products'] as $p):?><article>
  <?php if($p['image_url']):?><img src="<?=e($p['image_url'])?>" alt="<?=e($p['name'])?>" style="max-width:100%;border-radius:8px"><?php endif;?>
  <h3><?=e($p['name'])?><?php if($p['category_name']):?> <span class="muted">· <?=e($p['category_name'])?></span><?php endif;?></h3>
  <?php if($p['description']):?><p><?=nl2br(e($p['description']))?></p><?php endif;?>
  <?php if($p['price']!==null):?><p class="price"><?=e($p['currency'])?> <?=e(number_format((float)$p['price'],2))?>
   <?php if($p['compare_at_price']):?><s class="muted"><?=e(number_format((float)$p['compare_at_price'],2))?></s><?php endif;?></p><?php endif;?>
  <?php if($p['stock_status']!=='in_stock'):?><p class="muted"><?=e(str_replace('_',' ',$p['stock_status']))?></p><?php endif;?>
 </article><?php endforeach;?></section><?php endif;?>

<?php if($biz):?><section class="card"><h2>Send an enquiry</h2>
 <?php if($notice):?><p class="alert <?=e($noticeType)?>"><?=e($notice)?></p><?php endif;?>
 <form method="post" action="card.php?slug=<?=e(urlencode($slug))?>">
  <input type="hidden" name="_csrf" value="<?=e(csrf_token())?>">
  <input type="hidden" name="source" value="card">
  <label class="hp" aria-hidden="true">Website<input name="website_hp" tabindex="-1" autocomplete="off"></label>
  <label>Your name<input name="name" required maxlength="120" autocomplete="name"></label>
  <label>Phone<input name="phone" maxlength="32" autocomplete="tel"></label>
  <label>Email<input type="email" name="email" maxlength="190" autocomplete="email"></label>
  <label>Message<textarea name="message" required maxlength="3000" rows="4" style="display:block;width:100%;margin-top:6px;padding:11px;border:1px solid var(--border);border-radius:8px;font:inherit"></textarea></label>
  <button class="btn primary" type="submit">Send enquiry</button>
 </form></section><?php endif;?>
<p class="muted" style="text-align:center">Powered by <a href="index.php">Card Sathi</a> · ONE QR. YOUR ENTIRE BUSINESS.</p>
</main></body></html>
