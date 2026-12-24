<?php
// CLI only: php database/migrate.php
if(PHP_SAPI!=='cli')exit("CLI only\n");
require_once __DIR__.'/../app/bootstrap.php';
$pdo=db();$pdo->exec('CREATE TABLE IF NOT EXISTS schema_migrations(name VARCHAR(190) PRIMARY KEY,applied_at DATETIME DEFAULT CURRENT_TIMESTAMP)');
foreach(glob(__DIR__.'/migrations/*.sql') as $file){$name=basename($file);
 $st=$pdo->prepare('SELECT 1 FROM schema_migrations WHERE name=?');$st->execute([$name]);
 if($st->fetchColumn()){echo "skip $name\n";continue;}
 $pdo->exec(file_get_contents($file));
 $pdo->prepare('INSERT INTO schema_migrations(name) VALUES(?)')->execute([$name]);echo "applied $name\n";}
echo "Done\n";
