<?php
declare(strict_types=1);
/** Dynamic QR redirect: qr.php?t=<token> — logs the scan, then 302s to the
 *  QR's current destination (see qr_resolve in app/cards.php). */
require_once __DIR__.'/../app/cards.php';
$token=(string)($_GET['t']??'');
try{$res=qr_resolve($token);}
catch(Throwable $e){error_log($e->getMessage());$res=['status'=>'error'];}
if($res['status']==='ok'){
 header('Cache-Control: no-store');
 header('Location: '.$res['url'],true,302);exit;}
$gone=$res['status']==='gone';
http_response_code($gone?410:404);
$title=$gone?'This QR code is no longer active':'QR code not found';
$msg=$gone?'The owner has paused, revoked or unpublished this QR code. Please ask them for a new one.'
          :'This QR code does not exist. Please check the printed code or ask the owner for a new one.';
echo '<!doctype html><html lang="en"><head><meta charset="utf-8">'
 .'<meta name="viewport" content="width=device-width,initial-scale=1"><title>'.e($title).' · Card Sathi</title>'
 .'<link rel="stylesheet" href="assets/css/app.css"></head><body><main>'
 .'<h1>'.e($title).'</h1><p>'.e($msg).'</p>'
 .'<p><a class="btn primary" href="index.php">Card Sathi home</a></p></main></body></html>';
