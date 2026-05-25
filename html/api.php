<?php
require_once __DIR__ . '/config.php';

header('Content-Type: application/json; charset=utf-8');

function send(mixed $data): void {
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}
function err(string $msg, int $code = 400): void {
    http_response_code($code);
    send(['error' => $msg]);
}

$action = $_GET['action'] ?? '';
try {
    $pdo = get_pdo();
} catch (PDOException $e) {
    err('DB connection failed: ' . $e->getMessage(), 500);
}

switch ($action) {

    // Distinct modele
    case 'models':
        $rows = $pdo->query("SELECT DISTINCT model FROM forecasts ORDER BY model")->fetchAll();
        send(array_column($rows, 'model'));

    // Dostępne lokalizacje
    case 'locations':
        $rows = $pdo->query("SELECT DISTINCT target_name FROM forecasts ORDER BY target_name")->fetchAll();
        send(array_column($rows, 'target_name'));

    // Dostępne runy (ostatnie 20) dla danego modelu
    case 'runs':
        $model = $_GET['model'] ?? '';
        if (!$model) err('Brak parametru model');
        $st = $pdo->prepare(
            "SELECT DISTINCT run_time FROM forecasts WHERE model = ?
             ORDER BY run_time DESC LIMIT 20"
        );
        $st->execute([$model]);
        send(array_column($st->fetchAll(), 'run_time'));

    // Dostępne parametry dla danego modelu + runu + lokalizacji
    case 'params':
        $model    = $_GET['model']    ?? '';
        $run_time = $_GET['run_time'] ?? '';
        $location = $_GET['location'] ?? '';
        if (!$model || !$run_time || !$location) err('Brak parametrów');
        $st = $pdo->prepare(
            "SELECT DISTINCT short_name FROM forecasts
             WHERE model = ? AND run_time = ? AND target_name = ?
             ORDER BY short_name"
        );
        $st->execute([$model, $run_time, $location]);
        send(array_column($st->fetchAll(), 'short_name'));

    // Pełna prognoza: zwraca surowe wiersze (JS pivotuje po stronie klienta)
    case 'forecast':
        $model      = $_GET['model']      ?? '';
        $run_time   = $_GET['run_time']   ?? '';
        $location   = $_GET['location']   ?? '';
        $short_name = $_GET['short_name'] ?? '';
        if (!$model || !$run_time || !$location || !$short_name) err('Brak parametrów');
        $st = $pdo->prepare(
            "SELECT forecast_time, aggregation_type, value
             FROM forecasts
             WHERE model = ? AND run_time = ? AND target_name = ? AND short_name = ?
             ORDER BY forecast_time, aggregation_type"
        );
        $st->execute([$model, $run_time, $location, $short_name]);
        send($st->fetchAll());

    // Agregacja dzienna (min/max/avg mean per day)
    case 'daily':
        $model      = $_GET['model']      ?? '';
        $run_time   = $_GET['run_time']   ?? '';
        $location   = $_GET['location']   ?? '';
        $short_name = $_GET['short_name'] ?? '';
        if (!$model || !$run_time || !$location || !$short_name) err('Brak parametrów');
        $st = $pdo->prepare(
            "SELECT DATE(forecast_time) AS day,
                    MIN(value) AS day_min,
                    AVG(value) AS day_mean,
                    MAX(value) AS day_max
             FROM forecasts
             WHERE model = ? AND run_time = ? AND target_name = ?
               AND short_name = ? AND aggregation_type = 'mean'
             GROUP BY DATE(forecast_time)
             ORDER BY day"
        );
        $st->execute([$model, $run_time, $location, $short_name]);
        send($st->fetchAll());

    default:
        err('Nieznana akcja', 404);
}
