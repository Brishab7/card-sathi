<?php
declare(strict_types=1);
require_once __DIR__.'/bootstrap.php';
function current_user():?array{start_session();if(empty($_SESSION['user_id']))return null;
 $st=db()->prepare("SELECT id,name,email,status,email_verified_at FROM users WHERE id=? AND status='active'");$st->execute([$_SESSION['user_id']]);
 $u=$st->fetch();if(!$u){$_SESSION=[];session_destroy();return null;}return $u;}
function require_user():array{$u=current_user();if(!$u)redirect('?r=login');return $u;}
// Tenant context: resolved ONLY from authenticated membership, never client org id alone.
function memberships(int $userId):array{$st=db()->prepare("SELECT o.id,o.name,o.slug,r.slug role FROM organization_members m
 JOIN organizations o ON o.id=m.organization_id JOIN roles r ON r.id=m.role_id
 WHERE m.user_id=? AND m.status='active' AND o.status='active' ORDER BY o.name");$st->execute([$userId]);return $st->fetchAll();}
function current_org(array $user):?array{start_session();$ms=memberships((int)$user['id']);if(!$ms)return null;
 foreach($ms as $m)if((int)$m['id']===(int)($_SESSION['org_id']??0))return $m;
 $_SESSION['org_id']=(int)$ms[0]['id'];return $ms[0];}
function can(array $user,int $orgId,string $perm):bool{$st=db()->prepare("SELECT 1 FROM organization_members m
 JOIN role_permissions rp ON rp.role_id=m.role_id JOIN permissions p ON p.id=rp.permission_id
 WHERE m.user_id=? AND m.organization_id=? AND m.status='active' AND p.slug=? LIMIT 1");
 $st->execute([$user['id'],$orgId,$perm]);return (bool)$st->fetchColumn();}
function login_rate_limited(string $email):bool{$st=db()->prepare("SELECT COUNT(*) FROM login_attempts WHERE email=? AND ip_address=? AND success=0 AND created_at>NOW()-INTERVAL 15 MINUTE");
 $st->execute([$email,$_SERVER['REMOTE_ADDR']??'']);return (int)$st->fetchColumn()>=5;}
function record_attempt(string $email,bool $ok):void{db()->prepare('INSERT INTO login_attempts(email,ip_address,success) VALUES(?,?,?)')
 ->execute([$email,$_SERVER['REMOTE_ADDR']??'',$ok?1:0]);}
function make_token(int $userId,string $table):string{$t=bin2hex(random_bytes(32));
 db()->prepare("INSERT INTO $table(user_id,token_hash,expires_at) VALUES(?,?,NOW()+INTERVAL 1 HOUR)")->execute([$userId,hash('sha256',$t)]);return $t;}
