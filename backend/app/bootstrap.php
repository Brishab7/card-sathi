<?php
declare(strict_types=1);
$configFile=__DIR__.'/../config/config.php';
$CONFIG=is_file($configFile)?require $configFile:require __DIR__.'/../config/config.example.php';
function cfg(string $k){global $CONFIG;return $CONFIG[$k]??null;}
function db():PDO{static $pdo=null;if($pdo)return $pdo;$h=(string)cfg('db_host');$port=3306;
 if(str_contains($h,':')){[$h,$p]=explode(':',$h,2);$port=(int)$p;}
 $pdo=new PDO("mysql:host=$h;port=$port;dbname=".cfg('db_name').";charset=utf8mb4",(string)cfg('db_user'),(string)cfg('db_pass'),
 [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false]);
 return $pdo;}
function e($v):string{return htmlspecialchars((string)$v,ENT_QUOTES,'UTF-8');}
function start_session():void{if(session_status()===PHP_SESSION_ACTIVE)return;
 session_set_cookie_params(['lifetime'=>0,'path'=>'/','httponly'=>true,'samesite'=>'Lax','secure'=>(!empty($_SERVER['HTTPS'])&&$_SERVER['HTTPS']!=='off')]);
 session_start();}
function csrf_token():string{start_session();if(empty($_SESSION['_csrf']))$_SESSION['_csrf']=bin2hex(random_bytes(32));return $_SESSION['_csrf'];}
function csrf_check():void{start_session();if(empty($_SESSION['_csrf'])||empty($_POST['_csrf'])||!hash_equals($_SESSION['_csrf'],(string)$_POST['_csrf'])){http_response_code(419);exit('Session expired. Go back and try again.');}}
function redirect(string $path):void{header('Location: '.$path);exit;}
function flash(string $m,string $t='ok'):void{start_session();$_SESSION['_flash']=[$t,$m];}
function take_flash():?array{start_session();$f=$_SESSION['_flash']??null;unset($_SESSION['_flash']);return $f;}
function audit(?int $org,?int $user,string $action,array $meta=[]):void{try{db()->prepare('INSERT INTO audit_logs(organization_id,user_id,action,meta,ip_address) VALUES(?,?,?,?,?)')
 ->execute([$org,$user,$action,json_encode($meta),$_SERVER['REMOTE_ADDR']??null]);}catch(Throwable $e){}}
function slugify(string $s):string{$s=strtolower(trim(preg_replace('/[^a-zA-Z0-9]+/','-',$s),'-'));return $s!==''?$s:'org';}
