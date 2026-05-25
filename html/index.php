<!DOCTYPE html>
<html lang="pl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>MapyMeteo – Prognozy NWP</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css">
  <link rel="stylesheet" href="style.css">
</head>
<body>

<!-- Loading overlay -->
<div id="loading" class="hidden">
  <div class="spinner"></div>
  <span style="color:var(--muted);font-size:.85rem">Ładowanie danych…</span>
</div>

<!-- Navbar -->
<nav class="nav">
  <a class="nav-brand" href="#">
    <i class="bi bi-cloud-sun-fill"></i>
    MapyMeteo
  </a>
  <span class="nav-sub">Prognozy ensemblowe NWP</span>
  <div class="nav-end">
    <span id="run-badge" class="run-badge" style="display:none"></span>
  </div>
</nav>

<!-- Filter bar -->
<div class="filters">

  <div class="filter-group">
    <i class="bi bi-cpu" style="color:var(--muted)"></i>
    <select id="sel-model">
      <option value="">Model…</option>
    </select>
  </div>

  <div class="filter-group">
    <i class="bi bi-clock-history" style="color:var(--muted)"></i>
    <select id="sel-run" style="min-width:190px">
      <option value="">Run…</option>
    </select>
  </div>

  <div class="filter-group">
    <i class="bi bi-geo-alt" style="color:var(--muted)"></i>
    <select id="sel-location">
      <option value="">Lokalizacja…</option>
    </select>
  </div>

  <button class="btn btn-primary" style="margin-left:auto" onclick="loadAllForecasts()">
    <i class="bi bi-arrow-clockwise"></i> Odśwież
  </button>

</div>

<!-- Error banner -->
<div id="error-box" style="display:none;background:#fef2f2;color:#dc2626;padding:.6rem 1.5rem;font-size:.85rem;border-bottom:1px solid #fecaca"></div>

<!-- Page body -->
<div class="page">

  <!-- Prognoza dzienna – pasek -->
  <div class="card">
    <div class="card-header">
      <div class="card-title"><i class="bi bi-calendar3-week me-1"></i>Prognoza – najbliższe dni</div>
    </div>
    <div id="forecast-strip" class="forecast-strip"></div>
  </div>

  <!-- 2×2 parameter grid -->
  <div class="param-grid">

    <!-- Temperatura 2m -->
    <div class="param-card">
      <div class="param-header">
        <span class="param-title"><i class="bi bi-thermometer-half me-1"></i>Temperatura 2m</span>
        <span class="kpi-pill" id="kpi-2t">—</span>
      </div>
      <div id="chart-2t"></div>
      <div id="prob-2t"></div>
    </div>

    <!-- Porywy wiatru 10m -->
    <div class="param-card">
      <div class="param-header">
        <span class="param-title"><i class="bi bi-wind me-1"></i>Porywy wiatru 10m</span>
        <span class="kpi-pill" id="kpi-vmax_10m">—</span>
      </div>
      <div id="chart-vmax_10m"></div>
      <div id="prob-vmax_10m"></div>
    </div>

    <!-- Opad godzinowy -->
    <div class="param-card">
      <div class="param-header">
        <span class="param-title"><i class="bi bi-cloud-rain me-1"></i>Opad godzinowy</span>
        <span class="kpi-pill" id="kpi-tp_hourly">—</span>
      </div>
      <div id="chart-tp_hourly"></div>
      <div id="prob-tp_hourly"></div>
    </div>

    <!-- CAPE (mixed layer) -->
    <div class="param-card">
      <div class="param-header">
        <span class="param-title"><i class="bi bi-lightning me-1"></i>CAPE (mixed layer)</span>
        <span class="kpi-pill" id="kpi-cape_ml">—</span>
      </div>
      <div id="chart-cape_ml"></div>
      <div id="prob-cape_ml"></div>
    </div>

    <!-- Promieniowanie bezpośrednie -->
    <div class="param-card">
      <div class="param-header">
        <span class="param-title"><i class="bi bi-sun me-1"></i>Promieniowanie bezpośrednie</span>
        <span class="kpi-pill" id="kpi-aswdir_s_hourly">—</span>
      </div>
      <div id="chart-aswdir_s_hourly"></div>
      <div id="prob-aswdir_s_hourly"></div>
    </div>

    <!-- % maksymalnego promieniowania (indeks klarowności) -->
    <div class="param-card">
      <div class="param-header">
        <span class="param-title"><i class="bi bi-brightness-high me-1"></i>% maks. promieniowania (ETR)</span>
        <span class="kpi-pill" id="kpi-aswdir_s_pct">—</span>
      </div>
      <div id="chart-aswdir_s_pct"></div>
      <div id="prob-aswdir_s_pct"></div>
    </div>

    <!-- Prawdopodobieństwo burzy -->
    <div class="param-card">
      <div class="param-header">
        <span class="param-title"><i class="bi bi-cloud-lightning-rain me-1"></i>Prawdopodobieństwo burzy</span>
        <span class="kpi-pill" id="kpi-thunder_prob">—</span>
      </div>
      <div id="chart-thunder_prob"></div>
      <div id="prob-thunder_prob"></div>
    </div>

  </div>

  <!-- Daily table (temperature) -->
  <div class="card">
    <div class="card-header">
      <div class="card-title"><i class="bi bi-table me-1"></i>Tabela dzienna – Temperatura 2m</div>
      <button class="btn btn-ghost" onclick="toggleTable()">
        <i class="bi bi-chevron-down" id="table-toggle-icon"></i>
      </button>
    </div>
    <div id="daily-table-wrap">
      <table>
        <thead>
          <tr>
            <th>Dzień</th>
            <th>Min</th>
            <th>Średnia</th>
            <th>Maks</th>
          </tr>
        </thead>
        <tbody id="daily-tbody"></tbody>
      </table>
    </div>
  </div>

</div><!-- /page -->

<script src="https://cdn.jsdelivr.net/npm/apexcharts@3.49.0/dist/apexcharts.min.js"></script>
<script src="app.js"></script>
</body>
</html>
