<?php
declare(strict_types=1);
require_once __DIR__.'/../app/auth.php';
start_session();$r=$_GET['r']??'home';
function layout(string $title,string $body):void{$f=take_flash();$u=current_user();
 echo '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
 .'<title>'.e($title).' · Card Sathi</title><link rel="stylesheet" href="assets/css/app.css"></head><body>'
 .'<header><a class="brand" href="?r=home">Card Sathi</a><nav>'
 .($u?'<a href="?r=dashboard">Dashboard</a><form method="post" action="?r=logout" class="inline"><input type="hidden" name="_csrf" value="'.csrf_token().'"><button>Logout</button></form>'
     :'<a href="?r=login">Login</a><a class="btn" href="?r=register">Create account</a>')
 .'</nav></header><main>'.($f?'<p class="alert '.e($f[0]).'">'.e($f[1]).'</p>':'').$body.'</main></body></html>';}
function form(string $action,string $fields,string $submit):string{return '<form method="post" action="?r='.$action.'"><input type="hidden" name="_csrf" value="'.csrf_token().'">'.$fields.'<button class="btn primary">'.$submit.'</button></form>';}
try{
if($r==='home'){layout('Home','<section class="hero"><h1>ONE QR. YOUR ENTIRE BUSINESS.</h1><p>Phase 2 backend foundation: secure accounts, organizations and tenant isolation. The public card experience continues on the live frontend while cards migrate in Phase 3.</p><p><a class="btn primary" href="?r=register">Start free</a></p></section>');}
elseif($r==='register'){
 if($_SERVER['REQUEST_METHOD']==='POST'){csrf_check();$name=trim($_POST['name']??'');$email=strtolower(trim($_POST['email']??''));
  $org=trim($_POST['organization']??'');$pass=(string)($_POST['password']??'');
  if($name===''||$org===''||!filter_var($email,FILTER_VALIDATE_EMAIL)||strlen($pass)<8){flash('Fill all fields; password at least 8 characters.','error');redirect('?r=register');}
  $pdo=db();$pdo->beginTransaction();
  try{$pdo->prepare('INSERT INTO users(name,email,password_hash) VALUES(?,?,?)')->execute([$name,$email,password_hash($pass,PASSWORD_DEFAULT)]);
   $uid=(int)$pdo->lastInsertId();$slug=slugify($org).'-'.substr(bin2hex(random_bytes(3)),0,6);
   $pdo->prepare('INSERT INTO organizations(name,slug) VALUES(?,?)')->execute([$org,$slug]);$oid=(int)$pdo->lastInsertId();
   $pdo->prepare("INSERT INTO organization_members(organization_id,user_id,role_id) SELECT ?,?,id FROM roles WHERE slug='owner'")->execute([$oid,$uid]);
   $pdo->commit();}catch(PDOException $ex){$pdo->rollBack();flash('That email is already registered. Login instead.','error');redirect('?r=register');}
  session_regenerate_id(true);$_SESSION['user_id']=$uid;$_SESSION['org_id']=$oid;audit($oid,$uid,'auth.register');
  flash('Welcome to Card Sathi.');redirect('?r=dashboard');}
 layout('Register','<h1>Create account</h1>'.form('register',
  '<label>Your name<input name="name" required autocomplete="name"></label><label>Business / organization<input name="organization" required></label>'
 .'<label>Email<input type="email" name="email" required autocomplete="email"></label><label>Password<input type="password" name="password" minlength="8" required autocomplete="new-password"></label>','Create account'));}
elseif($r==='login'){
 if($_SERVER['REQUEST_METHOD']==='POST'){csrf_check();$email=strtolower(trim($_POST['email']??''));
  if(login_rate_limited($email)){flash('Too many attempts. Try again in 15 minutes.','error');redirect('?r=login');}
  $st=db()->prepare("SELECT * FROM users WHERE email=? AND status='active'");$st->execute([$email]);$u=$st->fetch();
  if(!$u||!password_verify((string)($_POST['password']??''),$u['password_hash'])){record_attempt($email,false);flash('Email or password is incorrect.','error');redirect('?r=login');}
  record_attempt($email,true);session_regenerate_id(true);$_SESSION['user_id']=(int)$u['id'];unset($_SESSION['org_id']);
  db()->prepare('UPDATE users SET last_login_at=NOW() WHERE id=?')->execute([$u['id']]);audit(null,(int)$u['id'],'auth.login');redirect('?r=dashboard');}
 layout('Login','<h1>Login</h1>'.form('login','<label>Email<input type="email" name="email" required autocomplete="email"></label>'
  .'<label>Password<input type="password" name="password" required autocomplete="current-password"></label>','Login')
  .'<p><a href="?r=forgot">Forgot password?</a></p>');}
elseif($r==='logout'){csrf_check();$u=current_user();audit(null,$u?(int)$u['id']:null,'auth.logout');$_SESSION=[];session_destroy();redirect('?r=home');}
elseif($r==='forgot'){
 if($_SERVER['REQUEST_METHOD']==='POST'){csrf_check();$email=strtolower(trim($_POST['email']??''));
  $st=db()->prepare('SELECT id FROM users WHERE email=?');$st->execute([$email]);$id=$st->fetchColumn();
  if($id){$t=make_token((int)$id,'password_reset_tokens');$link=cfg('app_url').'/?r=reset&token='.$t;
   @mail($email,'Reset your Card Sathi password',"Reset link (1 hour): $link",'From: '.cfg('mail_from'));}
  flash('If that email exists, a reset link has been sent.');redirect('?r=login');}
 layout('Forgot password','<h1>Forgot password</h1>'.form('forgot','<label>Email<input type="email" name="email" required></label>','Send reset link'));}
elseif($r==='reset'){
 if($_SERVER['REQUEST_METHOD']==='POST'){csrf_check();$pass=(string)($_POST['password']??'');
  if(strlen($pass)<8){flash('Password at least 8 characters.','error');redirect('?r=reset&token='.urlencode($_POST['token']??''));}
  $st=db()->prepare('SELECT * FROM password_reset_tokens WHERE token_hash=? AND used_at IS NULL AND expires_at>NOW()');
  $st->execute([hash('sha256',(string)($_POST['token']??''))]);$row=$st->fetch();
  if(!$row){flash('Reset link is invalid or expired.','error');redirect('?r=forgot');}
  db()->prepare('UPDATE users SET password_hash=? WHERE id=?')->execute([password_hash($pass,PASSWORD_DEFAULT),$row['user_id']]);
  db()->prepare('UPDATE password_reset_tokens SET used_at=NOW() WHERE id=?')->execute([$row['id']]);
  audit(null,(int)$row['user_id'],'auth.password_reset');flash('Password updated. Login now.');redirect('?r=login');}
 layout('Reset password','<h1>Set new password</h1>'.form('reset','<input type="hidden" name="token" value="'.e($_GET['token']??'').'">'
  .'<label>New password<input type="password" name="password" minlength="8" required autocomplete="new-password"></label>','Update password'));}
elseif($r==='switch-org'){csrf_check();$u=require_user();$oid=(int)($_POST['organization_id']??0);
 $ok=false;foreach(memberships((int)$u['id']) as $m)if((int)$m['id']===$oid)$ok=true;
 if(!$ok){http_response_code(403);exit('Not a member of that organization.');}
 $_SESSION['org_id']=$oid;redirect('?r=dashboard');}
elseif($r==='create-org'){csrf_check();$u=require_user();$name=trim($_POST['name']??'');
 if($name===''){flash('Organization name required.','error');redirect('?r=dashboard');}
 $pdo=db();$pdo->beginTransaction();$slug=slugify($name).'-'.substr(bin2hex(random_bytes(3)),0,6);
 $pdo->prepare('INSERT INTO organizations(name,slug) VALUES(?,?)')->execute([$name,$slug]);$oid=(int)$pdo->lastInsertId();
 $pdo->prepare("INSERT INTO organization_members(organization_id,user_id,role_id) SELECT ?,?,id FROM roles WHERE slug='owner'")->execute([$oid,$u['id']]);
 $pdo->commit();$_SESSION['org_id']=$oid;audit($oid,(int)$u['id'],'org.create');flash('Organization created.');redirect('?r=dashboard');}
elseif($r==='dashboard'){$u=require_user();$org=current_org($u);$ms=memberships((int)$u['id']);
 $opts='';foreach($ms as $m)$opts.='<option value="'.(int)$m['id'].'"'.($org&&(int)$m['id']===(int)$org['id']?' selected':'').'>'.e($m['name']).' ('.e($m['role']).')</option>';
 layout('Dashboard','<h1>Hello, '.e($u['name']).'</h1><section class="card"><h2>'.e($org['name']??'No organization').'</h2>'
 .'<p>Role: '.e($org['role']??'—').' · Tenant context is verified from your membership on the server.</p>'
 .form('switch-org','<label>Switch organization<select name="organization_id">'.$opts.'</select></label>','Switch').'</section>'
 .'<section class="card"><h2>New organization</h2>'.form('create-org','<label>Name<input name="name" required></label>','Create').'</section>'
 .'<p class="muted">Cards, dynamic QR, catalogue & enquiries: use api.php / card.php / qr.php. Platform admin: admin.php (is_platform_admin only).</p>');}
else{http_response_code(404);layout('Not found','<h1>Not found</h1>');}
}catch(PDOException $ex){http_response_code(500);error_log($ex->getMessage());
 layout('Setup needed','<h1>Backend setup needed</h1><p>Database is not reachable yet. Follow <code>backend/README.md</code>: create MySQL database, copy config, run migration.</p>');}
