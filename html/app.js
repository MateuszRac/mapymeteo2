// ─── Dashboard parameters ──────────────────────────────────────────────────
const DASHBOARD_PARAMS = [
  { sn: '2t',        name: 'Temperatura 2m',           unit: '°C',   convert: v => v - 273.15, dec: 1, color: '#ef4444' },
  { sn: 'vmax_10m',  name: 'Porywy wiatru 10m',        unit: 'm/s',  convert: v => v,          dec: 1, color: '#0891b2' },
  { sn: 'tp_hourly', name: 'Opad godzinowy',           unit: 'mm/h', convert: v => v,          dec: 2, color: '#3b82f6' },
  { sn: 'cape_ml',   name: 'CAPE (mixed layer)',        unit: 'J/kg', convert: v => v,          dec: 0, color: '#7c3aed' },
  { sn: 'aswdir_s_hourly', name: 'Promieniowanie bezpośred.', unit: 'W/m²', convert: v => v, dec: 0, color: '#eab308' },
  { sn: 'aswdir_s_pct',   name: '% maks. promieniowania',  unit: '%',    convert: v => v, dec: 1, color: '#f59e0b', yMin: 0, yMax: 100 },
  { sn: 'thunder_prob',  name: 'Prawdopodobieństwo burzy', unit: '%',   convert: v => v * 100, dec: 0, color: '#7c3aed', yMin: 0, yMax: 100, skipBands: true },
];

const THRESHOLD_LABELS = {
  frost: '0°C',     warm25: '25°C',      hot30: '30°C',        extreme35: '35°C',
  light01: '0.1 mm/h', mod1: '1 mm/h',  heavy5: '5 mm/h',    vheavy10: '10 mm/h', extreme20: '20 mm/h',
  weak100: '100 J/kg', mod500: '500 J/kg', strong1000: '1000 J/kg', ext2500: '2500 J/kg',
  mod400: '400 W/m²',  high700: '700 W/m²',
  bft6: '10 m/s',   bft7: '15 m/s',     bft8: '20 m/s',       bft9: '25 m/s',
};

function probLabel(agg_type) {
  const dir = agg_type.startsWith('prob_gt_') ? 'P > ' : 'P < ';
  const key = agg_type.replace(/^prob_(gt|lt)_/, '');
  return dir + (THRESHOLD_LABELS[key] ?? key);
}

// ─── Shared chart defaults (light theme) ──────────────────────────────────
const CHART_BASE = {
  background: 'transparent',
  foreColor: '#475569',
  fontFamily: "'Inter', system-ui, sans-serif",
  toolbar: { show: false },
  zoom:    { enabled: false },
  selection: { enabled: false },
  animations: { enabled: true, speed: 300, animateGradually: { enabled: false } },
};

const GRID_BASE = { borderColor: '#e2e8f0', strokeDashArray: 4, padding: { right: 8 } };

function xAxisDatetime() {
  return {
    type: 'datetime',
    tickAmount: 6,
    labels: {
      rotate: -30,
      hideOverlappingLabels: true,
      style: { colors: '#64748b', fontSize: '10px' },
      datetimeFormatter: { day: 'dd MMM', hour: 'HH:mm' },
    },
    axisBorder: { color: '#e2e8f0' },
    axisTicks:  { color: '#e2e8f0' },
  };
}

function yAxisNums(unit, dec) {
  return {
    tickAmount: 4,
    labels: {
      style: { colors: '#64748b', fontSize: '10px' },
      formatter: v => (v !== null && v !== undefined) ? v.toFixed(dec) + ' ' + unit : '',
    },
  };
}

// ─── Global chart instances ───────────────────────────────────────────────
const paramCharts = {}; // sn → { ensemble: ApexCharts|null, prob: ApexCharts|null }

// ─── Initialization ───────────────────────────────────────────────────────
async function init() {
  try {
    clearError();
    const [models, locations] = await Promise.all([api('models'), api('locations')]);
    fillSelect('sel-model',    models,    m => ({ value: m, text: m }));
    fillSelect('sel-location', locations, l => ({ value: l, text: l }));

    document.getElementById('sel-model').addEventListener('change', onModelChange);
    document.getElementById('sel-run').addEventListener('change', onRunChange);
    document.getElementById('sel-location').addEventListener('change', onRunChange);

    if (models.length === 1) {
      document.getElementById('sel-model').value = models[0];
      await onModelChange();
    }
    if (locations.length === 1) {
      document.getElementById('sel-location').value = locations[0];
    }
  } catch (e) {
    showError(e.message);
    console.error('Init failed:', e);
  }
}

async function onModelChange() {
  const model = document.getElementById('sel-model').value;
  if (!model) return;
  const runs = await api('runs', { model });
  fillSelect('sel-run', runs, r => ({ value: r, text: formatRun(r) }));
  if (runs.length) {
    document.getElementById('sel-run').value = runs[0];
    updateRunBadge(runs[0]);
    await onRunChange();
  }
}

async function onRunChange() {
  const model    = document.getElementById('sel-model').value;
  const run_time = document.getElementById('sel-run').value;
  if (!model || !run_time) return;
  updateRunBadge(run_time);
  await loadAllForecasts();
}

// ─── Load all forecasts in parallel ──────────────────────────────────────
async function loadAllForecasts() {
  const model    = document.getElementById('sel-model').value;
  const run_time = document.getElementById('sel-run').value;
  const location = document.getElementById('sel-location').value;
  if (!model || !run_time || !location) return;

  showLoading(true);
  clearError();
  try {
    const [results, daily] = await Promise.all([
      Promise.all(
        DASHBOARD_PARAMS.map(p =>
          api('forecast', { model, run_time, location, short_name: p.sn }).catch(() => [])
        )
      ),
      api('daily', { model, run_time, location, short_name: '2t' }).catch(() => []),
    ]);

    DASHBOARD_PARAMS.forEach((p, i) => renderParamSection(p, results[i]));
    renderDayStrip(
      daily,
      results[DASHBOARD_PARAMS.findIndex(p => p.sn === 'tp_hourly')],
      results[DASHBOARD_PARAMS.findIndex(p => p.sn === 'aswdir_s_pct')],
      results[DASHBOARD_PARAMS.findIndex(p => p.sn === 'thunder_prob')],
    );
    renderDailyTable(daily);
  } catch (e) {
    showError(e.message);
    console.error('loadAllForecasts failed:', e);
  } finally {
    showLoading(false);
  }
}

// ─── Build pivot table from raw rows ─────────────────────────────────────
function buildPivot(p, rows) {
  const timeAxis  = [...new Set(rows.map(r => r.forecast_time))].sort();
  const pivotData = {};
  const map = new Map(rows.map(r => [r.forecast_time + '|' + r.aggregation_type, parseFloat(r.value)]));
  for (const a of new Set(rows.map(r => r.aggregation_type))) {
    pivotData[a] = timeAxis.map(t => {
      const v = map.get(t + '|' + a);
      return v !== undefined ? p.convert(v) : null;
    });
  }
  return { timeAxis, pivotData };
}

function renderParamSection(p, rows) {
  if (!rows.length) {
    setEl('kpi-' + p.sn, '—');
    return;
  }
  const { timeAxis, pivotData } = buildPivot(p, rows);
  renderCompactKPI(p, pivotData, timeAxis);
  renderEnsembleChart(p, pivotData, timeAxis);
  renderProbChartFor(p, pivotData, timeAxis);
}

// ─── Compact KPI per param ────────────────────────────────────────────────
function renderCompactKPI(p, pivotData, timeAxis) {
  const el = document.getElementById('kpi-' + p.sn);
  if (!el) return;

  const mean     = pivotData['mean'] ?? [];
  const fmtV     = v => v.toFixed(p.dec) + ' ' + p.unit;
  const firstIdx = mean.findIndex(v => v !== null);
  const valid    = mean.filter(v => v !== null);
  const maxVal   = valid.length ? Math.max(...valid) : NaN;

  const nowStr = firstIdx >= 0 ? fmtV(mean[firstIdx]) : '—';
  const maxStr = isFinite(maxVal) ? fmtV(maxVal) : '—';
  el.innerHTML  = `<strong>${nowStr}</strong>&ensp;·&ensp;maks&nbsp;<strong>${maxStr}</strong>`;
}

// ─── Ensemble chart per param ─────────────────────────────────────────────
function renderEnsembleChart(p, pivotData, timeAxis) {
  const sn     = p.sn;
  const c      = p.color;
  const xDates = timeAxis.map(t => parseAsUTC(t).getTime());
  const series = [];

  if (!p.skipBands && pivotData['p05'] && pivotData['p95']) {
    series.push({
      name: 'P5–P95',
      type: 'rangeArea',
      data: xDates.map((x, i) => ({ x, y: [pivotData['p05'][i], pivotData['p95'][i]] })),
    });
  }
  if (!p.skipBands && pivotData['p25'] && pivotData['p75']) {
    series.push({
      name: 'P25–P75',
      type: 'rangeArea',
      data: xDates.map((x, i) => ({ x, y: [pivotData['p25'][i], pivotData['p75'][i]] })),
    });
  }
  if (pivotData['mean']) {
    series.push({
      name: 'Średnia',
      type: 'line',
      data: xDates.map((x, i) => ({ x, y: pivotData['mean'][i] })),
    });
  }

  const hasBands   = series.some(s => s.type === 'rangeArea');
  const chartType  = hasBands ? 'rangeArea' : 'line';
  const strokeWidths   = hasBands ? series.map(s => s.type === 'rangeArea' ? 0 : 2) : series.map(() => 2);
  const strokeDashes   = strokeWidths.map(() => 0);

  const opts = {
    series,
    chart:      { ...CHART_BASE, type: chartType, height: 250 },
    colors:     hasBands ? [c + '22', c + '44', c] : [c],
    fill:       { opacity: 1 },
    stroke:     { curve: 'smooth', width: strokeWidths, dashArray: strokeDashes },
    dataLabels: { enabled: false },
    markers:    { size: 0 },
    xaxis:      xAxisDatetime(),
    yaxis: {
      ...yAxisNums(p.unit, p.dec),
      ...(p.yMin !== undefined ? { min: p.yMin } : {}),
      ...(p.yMax !== undefined ? { max: p.yMax } : {}),
    },
    tooltip: {
      theme: 'light',
      shared: true,
      intersect: false,
      x: { format: 'dd MMM HH:mm' },
      y: { formatter: v => v !== null ? v.toFixed(p.dec) + ' ' + p.unit : '—' },
    },
    legend: {
      show: true,
      labels: { colors: '#64748b' },
      fontSize: '11px',
      itemMargin: { horizontal: 8, vertical: 0 },
    },
    grid:  GRID_BASE,
    theme: { mode: 'light' },
  };

  const container = document.getElementById('chart-' + sn);
  if (!container) return;
  if (paramCharts[sn]?.ensemble) paramCharts[sn].ensemble.destroy();
  if (!paramCharts[sn]) paramCharts[sn] = {};
  paramCharts[sn].ensemble = new ApexCharts(container, opts);
  paramCharts[sn].ensemble.render();
}

// ─── Probability chart per param ──────────────────────────────────────────
function renderProbChartFor(p, pivotData, timeAxis) {
  const sn     = p.sn;
  const probEl = document.getElementById('prob-' + sn);
  if (!probEl) return;

  const probKeys = Object.keys(pivotData).filter(k => k.startsWith('prob_'));
  if (!probKeys.length) {
    probEl.innerHTML = '';
    if (paramCharts[sn]?.prob) { paramCharts[sn].prob.destroy(); paramCharts[sn].prob = null; }
    return;
  }

  const xDates     = timeAxis.map(t => parseAsUTC(t).getTime());
  const probColors = ['#3b82f6', '#14b8a6', '#f59e0b', '#a855f7', '#ef4444', '#22c55e'];

  const series = probKeys.map((k, i) => ({
    name: probLabel(k),
    data: xDates.map((x, j) => ({
      x,
      y: pivotData[k][j] !== null ? +(pivotData[k][j] * 100).toFixed(1) : null,
    })),
  }));

  const opts = {
    series,
    chart:      { ...CHART_BASE, type: 'line', height: 170 },
    colors:     probColors.slice(0, probKeys.length),
    stroke:     { curve: 'smooth', width: 1.5 },
    dataLabels: { enabled: false },
    markers:    { size: 0 },
    xaxis:      xAxisDatetime(),
    yaxis: {
      min: 0,
      max: 100,
      tickAmount: 4,
      labels: {
        style: { colors: '#64748b', fontSize: '10px' },
        formatter: v => v.toFixed(0) + '%',
      },
    },
    tooltip: {
      theme: 'light',
      shared: true,
      intersect: false,
      x: { format: 'dd MMM HH:mm' },
      y: { formatter: v => v !== null ? v.toFixed(1) + '%' : '—' },
    },
    legend: {
      show: true,
      labels: { colors: '#64748b' },
      fontSize: '10px',
      itemMargin: { horizontal: 6, vertical: 0 },
    },
    grid:  GRID_BASE,
    theme: { mode: 'light' },
  };

  if (paramCharts[sn]?.prob) paramCharts[sn].prob.destroy();
  if (!paramCharts[sn]) paramCharts[sn] = {};
  paramCharts[sn].prob = new ApexCharts(probEl, opts);
  paramCharts[sn].prob.render();
}

// ─── Day strip ────────────────────────────────────────────────────────────
function renderDayStrip(daily, tpRows, pctRows, thunderRows) {
  const strip = document.getElementById('forecast-strip');
  if (!strip || !daily.length) return;

  const p2t = DASHBOARD_PARAMS.find(p => p.sn === '2t');

  // Helper: is a forecast_time in the daytime window 06–18 UTC (inclusive)?
  const isDaytime = ft => { const h = parseAsUTC(ft).getUTCHours(); return h >= 6 && h <= 18; };

  // Max P(opad > 0.1 mm/h) during daytime hours 06–18 UTC
  const rainByDay = {};
  (tpRows || [])
    .filter(r => r.aggregation_type === 'prob_gt_light01' && isDaytime(r.forecast_time))
    .forEach(r => {
      const day = r.forecast_time.slice(0, 10);
      const v   = parseFloat(r.value);
      if (isNaN(v)) return;
      if (rainByDay[day] === undefined || v > rainByDay[day]) rainByDay[day] = v;
    });

  // Daily precip sum (06–18 UTC) from mean/p50 tp_hourly × step_hours
  const tpSumRows = (tpRows || []).filter(r =>
    (r.aggregation_type === 'p50' || r.aggregation_type === 'mean') && isDaytime(r.forecast_time)
  );
  const hasp50    = tpSumRows.some(r => r.aggregation_type === 'p50');
  const tpP50     = hasp50 ? tpSumRows.filter(r => r.aggregation_type === 'p50') : tpSumRows;
  const tpTimes   = [...new Set((tpRows || []).filter(r => r.aggregation_type === (hasp50 ? 'p50' : 'mean')).map(r => r.forecast_time))].sort();
  const stepHours = {};
  for (let i = 0; i < tpTimes.length; i++) {
    const cur  = parseAsUTC(tpTimes[i]).getTime();
    const next = i + 1 < tpTimes.length ? parseAsUTC(tpTimes[i + 1]).getTime() : null;
    const prev = i > 0 ? parseAsUTC(tpTimes[i - 1]).getTime() : null;
    const dtMs = next !== null ? next - cur : (prev !== null ? cur - prev : 3600000);
    stepHours[tpTimes[i]] = dtMs / 3600000;
  }
  const precipSum = {};
  tpP50.forEach(r => {
    const day = r.forecast_time.slice(0, 10);
    const v   = parseFloat(r.value);
    if (isNaN(v)) return;
    precipSum[day] = (precipSum[day] || 0) + v * (stepHours[r.forecast_time] || 1);
  });

  // Max storm probability during daytime 06–18 UTC
  const stormByDay = {};
  (thunderRows || [])
    .filter(r => r.aggregation_type === 'mean' && isDaytime(r.forecast_time))
    .forEach(r => {
      const day = r.forecast_time.slice(0, 10);
      const v   = parseFloat(r.value);
      if (isNaN(v)) return;
      if (stormByDay[day] === undefined || v > stormByDay[day]) stormByDay[day] = v;
    });

  // Mean daytime clearness index per day (NaN hours excluded)
  const sunSum = {}, sunCnt = {};
  (pctRows || [])
    .filter(r => r.aggregation_type === 'mean')
    .forEach(r => {
      const day = r.forecast_time.slice(0, 10);
      const v   = parseFloat(r.value);
      if (isNaN(v)) return;
      sunSum[day] = (sunSum[day] || 0) + v;
      sunCnt[day] = (sunCnt[day] || 0) + 1;
    });

  // Filtr 12 UTC: pokazuj tylko dni, dla których mamy dane o 12:00 UTC
  const daysWith12 = new Set();
  (tpRows || []).forEach(r => {
    if (parseAsUTC(r.forecast_time).getUTCHours() === 12)
      daysWith12.add(r.forecast_time.slice(0, 10));
  });
  const dailyFiltered = daily.filter(d => daysWith12.has(d.day));

  const todayStr = new Date().toISOString().slice(0, 10);

  strip.innerHTML = dailyFiltered.map(d => {
    const tMax = p2t.convert(parseFloat(d.day_max)).toFixed(0);
    const tMin = p2t.convert(parseFloat(d.day_min)).toFixed(0);

    const dt      = parseAsUTC(d.day + 'T12:00:00Z');
    const dayName = dt.toLocaleDateString('pl-PL', { weekday: 'short', timeZone: 'Europe/Warsaw' });
    const dayNum  = dt.toLocaleDateString('pl-PL', { day: 'numeric', month: 'numeric', timeZone: 'Europe/Warsaw' });
    const isToday = d.day === todayStr;

    const sunMean  = sunCnt[d.day] ? sunSum[d.day] / sunCnt[d.day] : null;
    const rainPct  = rainByDay[d.day] !== undefined ? Math.round(rainByDay[d.day] * 100) : 0;
    const stormPct = stormByDay[d.day] !== undefined ? Math.round(stormByDay[d.day] * 100) : 0;

    // Icon: storm > heavy rain > drizzle > sunny > partly cloudy > overcast
    let weatherIcon;
    if      (stormPct >= 20)                    weatherIcon = 'thunderstorms-day-rain.svg';
    else if (rainPct  >= 60)                    weatherIcon = 'overcast-day-rain.svg';
    else if (rainPct  >= 30)                    weatherIcon = 'overcast-day-drizzle.svg';
    else if (sunMean !== null && sunMean >= 60) weatherIcon = 'clear-day.svg';
    else if (sunMean !== null && sunMean >= 25) weatherIcon = 'partly-cloudy-day.svg';
    else                                        weatherIcon = 'cloudy.svg';

    let rainColor;
    if      (rainPct >= 60) rainColor = '#0891b2';
    else if (rainPct >= 30) rainColor = '#64748b';
    else                    rainColor = '#94a3b8';

    const rainStr    = rainPct ? rainPct + '%' : '—';
    const precipSumV = precipSum[d.day];
    const precipStr  = precipSumV !== undefined ? ' · ' + precipSumV.toFixed(1) + ' mm' : '';

    let stormColor;
    if      (stormPct >= 30) stormColor = '#7c3aed';
    else if (stormPct >= 10) stormColor = '#d97706';
    else                     stormColor = '#94a3b8';
    const stormStr = stormPct ? stormPct + '%' : '—';

    return `
      <div class="day-card${isToday ? ' today' : ''}">
        <div class="day-name">${dayName}</div>
        <div class="day-date">${dayNum}</div>
        <div class="day-sun"><img src="icons/${weatherIcon}" width="40" height="40" alt=""></div>
        <div class="day-tmax">${tMax}°</div>
        <div class="day-tmin">${tMin}°</div>
        <div class="day-rain" style="color:${rainColor}">
          <i class="bi bi-droplet-fill"></i>${rainStr}${precipStr}
        </div>
        <div class="day-storm" style="color:${stormColor}">
          <i class="bi bi-lightning-fill"></i>${stormStr}
        </div>
      </div>`;
  }).join('');
}

// ─── Daily table (temperature only) ──────────────────────────────────────
function renderDailyTable(daily) {
  const p    = DASHBOARD_PARAMS[0]; // 2t
  const conv = v => p.convert(parseFloat(v)).toFixed(p.dec) + ' ' + p.unit;
  document.getElementById('daily-tbody').innerHTML = daily.map(d => `
    <tr>
      <td>${d.day}</td>
      <td style="color:var(--info)">${conv(d.day_min)}</td>
      <td>${conv(d.day_mean)}</td>
      <td style="color:var(--danger)">${conv(d.day_max)}</td>
    </tr>`).join('');
}

// ─── Table toggle ─────────────────────────────────────────────────────────
function toggleTable() {
  const wrap   = document.getElementById('daily-table-wrap');
  const icon   = document.getElementById('table-toggle-icon');
  const hiding = wrap.style.display !== 'none';
  wrap.style.display = hiding ? 'none' : '';
  icon.className = hiding ? 'bi bi-chevron-up' : 'bi bi-chevron-down';
}

// ─── API ──────────────────────────────────────────────────────────────────
async function api(action, params = {}) {
  const qs = new URLSearchParams({ action, ...params }).toString();
  let r;
  try {
    r = await fetch('api.php?' + qs);
  } catch (e) {
    throw new Error('Brak połączenia z serwerem: ' + e.message);
  }
  if (!r.ok) {
    let detail = '';
    try { detail = (await r.json()).error ?? ''; } catch (_) {}
    throw new Error('Błąd API ' + r.status + (detail ? ': ' + detail : ''));
  }
  return r.json();
}

function showError(msg) {
  const box = document.getElementById('error-box');
  if (!box) return;
  box.textContent = msg;
  box.style.display = '';
}

function clearError() {
  const box = document.getElementById('error-box');
  if (box) box.style.display = 'none';
}

// ─── DOM utilities ────────────────────────────────────────────────────────
function fillSelect(id, items, mapFn) {
  const sel = document.getElementById(id);
  sel.innerHTML = '';
  items.forEach(item => {
    const { value, text } = mapFn(item);
    sel.add(new Option(text, value));
  });
}

function setEl(id, html) {
  const el = document.getElementById(id);
  if (el) el.innerHTML = html;
}

// MySQL "YYYY-MM-DD HH:MM:SS" has no timezone — browsers parse it as LOCAL.
// Append Z to force UTC interpretation before any display/math.
function parseAsUTC(dt) {
  if (!dt) return new Date(NaN);
  const s = String(dt).trim();
  return new Date(/[Z+\-]\d*$/.test(s) ? s : s.replace(' ', 'T') + 'Z');
}

function formatRun(dt) {
  const d = parseAsUTC(dt);
  return isNaN(d) ? String(dt) : d.toLocaleString('pl-PL', {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
    timeZone: 'Europe/Warsaw',
  });
}

function fmtTime(dt) {
  if (!dt) return '—';
  const d = parseAsUTC(dt);
  return isNaN(d) ? String(dt) : d.toLocaleString('pl-PL', {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
    timeZone: 'Europe/Warsaw',
  });
}

function updateRunBadge(run_time) {
  const b = document.getElementById('run-badge');
  b.textContent   = 'Run: ' + formatRun(run_time);
  b.style.display = '';
}

function showLoading(on) {
  document.getElementById('loading').classList.toggle('hidden', !on);
}

// ─── Start ────────────────────────────────────────────────────────────────
init().catch(console.error);
