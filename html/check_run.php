<?php
/**
 * Sprawdza które runy modelu są już przetworzone w bazie danych.
 *
 * Używany przez pipeline Python przed pobraniem danych GRIB,
 * aby uniknąć ponownego przetwarzania istniejących runów.
 *
 * Wymaga nagłówka:
 *   X-API-Key: <PHP_API_KEY z .env>
 *
 * Endpoints:
 *
 *   GET ?model=icon-eu-eps
 *       Zwraca listę wszystkich przetworzonych run_time dla danego modelu.
 *       Odpowiedź: {"model":"icon-eu-eps","runs":["2026-05-24 12:00:00",...],"count":3}
 *
 *   GET ?model=icon-eu-eps&run_time=2026-05-24+12:00:00
 *       Sprawdza czy konkretny run jest już przetworzony.
 *       Odpowiedź: {"model":"icon-eu-eps","run_time":"2026-05-24 12:00:00","exists":true,"rows":1234}
 */

define('API_KEY', 'api_key123');   // ← ten sam klucz co PHP_API_KEY w .env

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

// Uwierzytelnianie – ten sam mechanizm co save_forecast.php
$incoming_key = $_SERVER['HTTP_X_API_KEY'] ?? '';
if (API_KEY === '' || $incoming_key !== API_KEY) {
    err('Unauthorized', 401);
}

try {
    $pdo = get_pdo();
} catch (PDOException $e) {
    err('DB connection failed: ' . $e->getMessage(), 500);
}

$model    = trim($_GET['model']    ?? '');
$run_time = trim($_GET['run_time'] ?? '');

if ($model === '') {
    err('Brak parametru model');
}

if ($run_time !== '') {
    // ── Tryb 1: sprawdź konkretny run ──────────────────────────────────────
    $st = $pdo->prepare(
        "SELECT COUNT(*) AS rows_count
         FROM forecasts
         WHERE model = ? AND run_time = ?"
    );
    $st->execute([$model, $run_time]);
    $rows = (int) $st->fetchColumn();

    send([
        'model'    => $model,
        'run_time' => $run_time,
        'exists'   => $rows > 0,
        'rows'     => $rows,
    ]);

} else {
    // ── Tryb 2: lista wszystkich przetworzonych runów ──────────────────────
    // Zwraca maksymalnie 100 ostatnich runów.
    $st = $pdo->prepare(
        "SELECT
             run_time,
             COUNT(*)                        AS rows_count,
             COUNT(DISTINCT short_name)      AS params_count,
             COUNT(DISTINCT target_name)     AS locations_count,
             MIN(forecast_time)              AS forecast_from,
             MAX(forecast_time)              AS forecast_to,
             MAX(created_at)                 AS last_updated
         FROM forecasts
         WHERE model = ?
         GROUP BY run_time
         ORDER BY run_time DESC
         LIMIT 100"
    );
    $st->execute([$model]);
    $runs = $st->fetchAll(PDO::FETCH_ASSOC);

    // Konwertuj liczby z string → int/float
    foreach ($runs as &$r) {
        $r['rows_count']      = (int) $r['rows_count'];
        $r['params_count']    = (int) $r['params_count'];
        $r['locations_count'] = (int) $r['locations_count'];
    }
    unset($r);

    send([
        'model' => $model,
        'runs'  => $runs,
        'count' => count($runs),
    ]);
}
