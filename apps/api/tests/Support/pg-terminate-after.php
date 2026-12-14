<?php

/*
| Test helper (S8 DB-TO D-7A): after <delay_ms>, terminate every backend whose application_name is
| <application_name>. Connection from the environment (S8_PG_DSN, S8_PG_USER, S8_PG_PASS); the test only
| ever passes the *_test database. Prints the number of terminated backends.
|
| Usage: php pg-terminate-after.php <delay_ms> <application_name>
*/

if ($argc !== 3) {
    fwrite(STDERR, "usage: pg-terminate-after.php <delay_ms> <application_name>\n");
    exit(2);
}

usleep(max(0, (int) $argv[1]) * 1000);

$pdo = new PDO((string) getenv('S8_PG_DSN'), (string) getenv('S8_PG_USER'), (string) getenv('S8_PG_PASS'));
$statement = $pdo->prepare(
    'SELECT count(*) FILTER (WHERE pg_terminate_backend(pid)) FROM pg_stat_activity WHERE application_name = ? AND pid <> pg_backend_pid()',
);
$statement->execute([$argv[2]]);
echo (int) $statement->fetchColumn();
