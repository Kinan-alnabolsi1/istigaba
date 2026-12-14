<?php

/*
| Test helper (S8 DB-TO D-7B): a one-connection TCP relay between PDO and PostgreSQL. It forwards bytes
| unchanged until the client sends a simple-query `COMMIT`; it forwards that message, waits
| <close_after_ms>, then closes both sockets. The backend is not terminated: it notices the lost client
| only when it next writes to the socket. Prints "ready:<port>" once listening.
|
| Usage: php pg-relay.php <target_host> <target_port> <close_after_ms>
*/

if ($argc !== 4) {
    fwrite(STDERR, "usage: pg-relay.php <target_host> <target_port> <close_after_ms>\n");
    exit(2);
}

[$_, $targetHost, $targetPort, $closeAfterMs] = $argv;

$server = stream_socket_server('tcp://127.0.0.1:0', $errno, $error);
if ($server === false) {
    fwrite(STDERR, "listen failed: {$error}\n");
    exit(1);
}
$name = (string) stream_socket_get_name($server, false);
echo 'ready:'.substr($name, strrpos($name, ':') + 1).PHP_EOL;

$client = @stream_socket_accept($server, 20);
if ($client === false) {
    exit(1);
}
$upstream = stream_socket_client("tcp://{$targetHost}:{$targetPort}", $errno, $error, 5);
if ($upstream === false) {
    fwrite(STDERR, "connect failed: {$error}\n");
    exit(1);
}

$commitSeenAt = null;
$deadline = microtime(true) + 30;
while (microtime(true) < $deadline) {
    if ($commitSeenAt !== null && (microtime(true) - $commitSeenAt) * 1000 >= (int) $closeAfterMs) {
        break;
    }
    $read = [$client, $upstream];
    $write = $except = null;
    if (stream_select($read, $write, $except, 0, 50_000) === false) {
        break;
    }
    foreach ($read as $socket) {
        $data = fread($socket, 65536);
        if ($data === '' || $data === false) {
            break 2;
        }
        if ($socket === $client) {
            fwrite($upstream, $data);
            // Simple-query message: 'Q', int32 length, "COMMIT\0".
            if ($commitSeenAt === null && str_contains($data, "COMMIT\0")) {
                $commitSeenAt = microtime(true);
            }
        } elseif ($commitSeenAt === null) {
            fwrite($client, $data);
        }
    }
}

fclose($client);
fclose($upstream);
echo 'closed'.PHP_EOL;
