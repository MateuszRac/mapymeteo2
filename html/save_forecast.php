<?php
/**
 * Endpoint zapisu prognoz NWP do bazy MySQL.
 *
 * Przyjmuje POST z JSON-em (tablica rekordów) i nagłówkiem X-API-Key.
 * Przed wdrożeniem uzupełnij stałe DB_* i API_KEY poniżej.
 *
 * Tworzenie tabeli (wykonaj raz na serwerze):
 *
 *   CREATE TABLE IF NOT EXISTS forecasts (
 *     id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 *     model            VARCHAR(50)  NOT NULL,
 *     run_time         DATETIME     NOT NULL,
 *     forecast_time    DATETIME     NOT NULL,
 *     short_name       VARCHAR(50)  NOT NULL,
 *     target_name      VARCHAR(100) NOT NULL,
 *     aggregation_type VARCHAR(100) NOT NULL,
 *     value            DOUBLE       NOT NULL,
 *     created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 *     UNIQUE KEY uq_forecast (model, run_time, forecast_time,
 *                             short_name, target_name, aggregation_type),
 *     INDEX idx_run    (model, run_time),
 *     INDEX idx_target (target_name, short_name)
 *   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
 */

define('API_KEY', 'api_key123');   // ← ten sam klucz co PHP_API_KEY w .env

require_once __DIR__ . '/config.php';

header('Content-Type: application/json');

function json_error(string $msg, int $code = 400): void {
    http_response_code($code);
    echo json_encode(['success' => false, 'error' => $msg]);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_error('Only POST allowed', 405);
}

$incoming_key = $_SERVER['HTTP_X_API_KEY'] ?? '';
if (API_KEY === '' || $incoming_key !== API_KEY) {
    json_error('Unauthorized', 401);
}

$records = json_decode(file_get_contents('php://input'), true);
if (!is_array($records) || empty($records)) {
    json_error('Invalid or empty JSON payload');
}

try {
    $pdo = get_pdo();
} catch (PDOException $e) {
    json_error('DB connection failed: ' . $e->getMessage(), 500);
}

$sql = '
    INSERT IGNORE INTO forecasts
        (model, run_time, forecast_time, short_name, target_name, aggregation_type, value)
    VALUES
        (:model, :run_time, :forecast_time, :short_name, :target_name, :aggregation_type, :value)
';

$stmt    = $pdo->prepare($sql);
$inserted = 0;

$pdo->beginTransaction();
try {
    foreach ($records as $r) {
        $stmt->execute([
            ':model'            => $r['model']            ?? null,
            ':run_time'         => $r['run_time']         ?? null,
            ':forecast_time'    => $r['forecast_time']    ?? null,
            ':short_name'       => $r['short_name']       ?? null,
            ':target_name'      => $r['target_name']      ?? null,
            ':aggregation_type' => $r['aggregation_type'] ?? null,
            ':value'            => $r['value']            ?? null,
        ]);
        $inserted += $stmt->rowCount();
    }
    $pdo->commit();
} catch (PDOException $e) {
    $pdo->rollBack();
    json_error('Insert failed: ' . $e->getMessage(), 500);
}

echo json_encode(['success' => true, 'inserted' => $inserted]);
