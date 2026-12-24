<?php
// Copy to config.php (never commit real credentials) OR set env vars.
return [
 'db_host'=>getenv('CS_DB_HOST')?:'127.0.0.1:3308','db_name'=>getenv('CS_DB_NAME')?:'card_sathi',
 'db_user'=>getenv('CS_DB_USER')?:'root','db_pass'=>getenv('CS_DB_PASS')?:'',
 'app_url'=>getenv('CS_APP_URL')?:'http://localhost/card-sathi/backend/public',
 'mail_from'=>getenv('CS_MAIL_FROM')?:'no-reply@example.com','debug'=>false,
];
