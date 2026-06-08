/**
 * ============================================================
 *  BayarWatt – Analytics Page Module  (Analitik Penggunaan)
 * ============================================================
 *  Sections:
 *    1. Page header + period selector
 *    2. Comparison cards (usage & cost vs last month)
 *    3. Usage bar chart (monthly kWh)
 *    4. Cost line chart (monthly Rp)
 *    5. Cost breakdown donut (current bill components)
 *    6. Prediction card (next month estimate)
 *    7. Tips Hemat Listrik (grid of tip cards)
 *
 *  Dependencies: DataStore, Utils, Chart
 * ============================================================
 */

window.AnalyticsPage = (() => {
  /* ---- private state ---- */
  let _period = 6;         // 6 or 12 months
  let _charts = [];        // Chart instances to destroy
  let _listeners = [];

  const _on = (el, evt, fn) => {
    if (!el) return;
    el.addEventListener(evt, fn);
    _listeners.push({ el, evt, fn });
  };

  const _fc = (v) => window.Utils && Utils.formatCurrency ? Utils.formatCurrency(v || 0) : 'Rp ' + (v || 0).toLocaleString('id-ID');

  /* ---- Tips data ---- */
  const _tips = [
    { icon: '❄️', title: 'AC', desc: 'Atur suhu AC di 24-25°C untuk hemat 20% listrik' },
    { icon: '💡', title: 'Lampu', desc: 'Ganti lampu pijar dengan LED, hemat hingga 80%' },
    { icon: '🧊', title: 'Kulkas', desc: 'Jangan buka pintu kulkas terlalu lama' },
    { icon: '👕', title: 'Setrika', desc: 'Setrika banyak pakaian sekaligus lebih hemat' },
    { icon: '🔌', title: 'Charger', desc: 'Cabut charger yang tidak digunakan' },
    { icon: '⏰', title: 'Peak Hours', desc: 'Hindari penggunaan alat berat di jam 17-22' },
  ];

  /* ---- Prediction helper ---- */
  const _predictNextMonth = (usageData) => {
    if (!usageData || usageData.length < 3) return { value: 0, low: 0, high: 0 };
    const n = usageData.length;
    // Simple linear regression on last few data points
    let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
    for (let i = 0; i < n; i++) {
      sumX += i;
      sumY += usageData[i];
      sumXY += i * usageData[i];
      sumX2 += i * i;
    }
    const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;
    const predicted = Math.round(intercept + slope * n);

    // Confidence range: ±15% of predicted or based on std deviation
    const mean = sumY / n;
    const variance = usageData.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / n;
    const std = Math.sqrt(variance);
    const margin = Math.max(Math.round(std * 0.8), Math.round(predicted * 0.08));

    return {
      value: Math.max(0, predicted),
      low: Math.max(0, predicted - margin),
      high: predicted + margin,
    };
  };

  /* ============================================================
   *  render()
   * ============================================================ */
  const render = () => {
    const stats = window.DataStore ? DataStore.getUsageStats() : null;
    const costStats = window.DataStore && DataStore.getCostStats ? DataStore.getCostStats() : null;
    const bills = window.DataStore ? DataStore.getBills() : [];

    // Current vs last month usage
    const currentUsage = stats ? stats.currentMonth : 0;
    const lastUsage = stats ? stats.lastMonth : 0;
    const usageDiff = lastUsage ? (((currentUsage - lastUsage) / lastUsage) * 100).toFixed(1) : 0;
    const usageUp = currentUsage >= lastUsage;

    // Current vs last month cost
    const currentCost = costStats ? costStats.currentMonth : 0;
    const lastCost = costStats ? costStats.lastMonth : 0;
    const costDiff = lastCost ? (((currentCost - lastCost) / lastCost) * 100).toFixed(1) : 0;
    const costUp = currentCost >= lastCost;

    // Prediction
    const usageHistory = stats ? stats.monthlyUsage : [];
    const prediction = _predictNextMonth(usageHistory);
    // Convert predicted kWh to estimated Rp (rough: 1445 per kWh for R1/1300VA average)
    const avgPerKwh = costStats && stats && stats.currentMonth > 0
      ? costStats.currentMonth / stats.currentMonth
      : 1445;
    const predictedCost = Math.round(prediction.value * avgPerKwh);
    const predictedLow = Math.round(prediction.low * avgPerKwh);
    const predictedHigh = Math.round(prediction.high * avgPerKwh);

    // Current bill breakdown for donut chart
    const latestBill = bills
      .filter(b => b.breakdown)
      .sort((a, b) => new Date(b.period + '-01') - new Date(a.period + '-01'))[0];

    return `
<section class="analytics-page page-content" data-page="analytics">

  <!-- ===== 1. Page Header ===== -->
  <header class="page-header fade-in">
    <div class="page-header__text">
      <h1 class="page-header__title">Analitik Penggunaan</h1>
      <p class="page-header__subtitle">Pantau pola konsumsi listrik dan biaya Anda</p>
    </div>
    <div class="page-header__actions">
      <div class="period-toggle" id="periodToggle">
        <button class="period-toggle__btn ${_period === 6 ? 'active' : ''}" data-period="6">6 Bulan</button>
        <button class="period-toggle__btn ${_period === 12 ? 'active' : ''}" data-period="12">12 Bulan</button>
      </div>
    </div>
  </header>

  <!-- ===== 2. Comparison Cards ===== -->
  <div class="comparison-row fade-in" style="animation-delay:.05s">
    <div class="comparison-card glass-card">
      <div class="comparison-card__icon comparison-card__icon--blue">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
      </div>
      <div class="comparison-card__body">
        <p class="comparison-card__label">Penggunaan Bulan Ini</p>
        <p class="comparison-card__value">${currentUsage.toLocaleString('id-ID')} <small>kWh</small></p>
        <p class="comparison-card__trend ${usageUp ? 'trend-up' : 'trend-down'}">
          <span class="trend-arrow">${usageUp ? '↑' : '↓'}</span>
          ${Math.abs(usageDiff)}% dari bulan lalu
        </p>
      </div>
    </div>

    <div class="comparison-card glass-card">
      <div class="comparison-card__icon comparison-card__icon--green">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
      </div>
      <div class="comparison-card__body">
        <p class="comparison-card__label">Biaya Bulan Ini</p>
        <p class="comparison-card__value">${_fc(currentCost)}</p>
        <p class="comparison-card__trend ${costUp ? 'trend-up' : 'trend-down'}">
          <span class="trend-arrow">${costUp ? '↑' : '↓'}</span>
          ${Math.abs(costDiff)}% dari bulan lalu
        </p>
      </div>
    </div>
  </div>

  <!-- ===== Charts Grid ===== -->
  <div class="analytics-grid fade-in" style="animation-delay:.1s">

    <!-- 3. Usage Bar Chart -->
    <div class="chart-card glass-card">
      <h3 class="card-title">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="12" width="4" height="9"/><rect x="10" y="7" width="4" height="14"/><rect x="17" y="2" width="4" height="19"/></svg>
        Penggunaan Listrik (kWh)
      </h3>
      <div class="chart-wrapper">
        <canvas id="analyticsUsageChart" width="560" height="280"></canvas>
      </div>
    </div>

    <!-- 4. Cost Line Chart -->
    <div class="chart-card glass-card">
      <h3 class="card-title">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
        Biaya Listrik (Rp)
      </h3>
      <div class="chart-wrapper">
        <canvas id="analyticsCostChart" width="560" height="280"></canvas>
      </div>
    </div>

    <!-- 5. Cost Breakdown Donut -->
    <div class="chart-card glass-card">
      <h3 class="card-title">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21.21 15.89A10 10 0 1 1 8 2.83"/><path d="M22 12A10 10 0 0 0 12 2v10z"/></svg>
        Rincian Biaya Terkini
      </h3>
      <div class="chart-wrapper chart-wrapper--donut">
        <canvas id="analyticsDonutChart" width="300" height="300"></canvas>
        <div class="donut-legend" id="donutLegend"></div>
      </div>
    </div>

    <!-- 6. Prediction Card -->
    <div class="prediction-card glass-card">
      <div class="prediction-card__header">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
        <h3 class="card-title">Prediksi Tagihan Bulan Depan</h3>
      </div>
      <div class="prediction-card__body">
        <div class="prediction-card__main">
          <p class="prediction-card__label">Estimasi Biaya</p>
          <p class="prediction-card__value">${_fc(predictedCost)}</p>
          <p class="prediction-card__usage">~${prediction.value.toLocaleString('id-ID')} kWh</p>
        </div>
        <div class="prediction-card__range">
          <div class="prediction-bar">
            <div class="prediction-bar__fill" style="left:20%;right:20%"></div>
            <div class="prediction-bar__marker" style="left:50%"></div>
          </div>
          <div class="prediction-bar__labels">
            <span class="prediction-bar__low">${_fc(predictedLow)}</span>
            <span class="prediction-bar__label">Rentang Kepercayaan</span>
            <span class="prediction-bar__high">${_fc(predictedHigh)}</span>
          </div>
        </div>
        <p class="prediction-card__note">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
          Berdasarkan tren penggunaan ${_period} bulan terakhir
        </p>
      </div>
    </div>
  </div>

  <!-- ===== 7. Tips Hemat Listrik ===== -->
  <div class="tips-section fade-in" style="animation-delay:.15s">
    <h3 class="section-title">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
      Tips Hemat Listrik
    </h3>
    <div class="tips-grid">
      ${_tips.map(t => `
      <div class="tip-card glass-card">
        <span class="tip-card__icon">${t.icon}</span>
        <h4 class="tip-card__title">${t.title}</h4>
        <p class="tip-card__desc">${t.desc}</p>
      </div>
      `).join('')}
    </div>
  </div>

</section>`;
  };

  /* ============================================================
   *  _initCharts() – render all charts with current period
   * ============================================================ */
  const _initCharts = () => {
    // Destroy existing charts
    _charts.forEach(c => { if (c && c.destroy) c.destroy(); });
    _charts = [];

    const stats = window.DataStore ? DataStore.getUsageStats() : null;
    const costStats = window.DataStore && DataStore.getCostStats ? DataStore.getCostStats() : null;

    const months = stats ? stats.monthlyLabels.slice(-_period) : [];
    const usageData = stats ? stats.monthlyUsage.slice(-_period) : [];
    const costData = costStats ? costStats.monthlyCosts.slice(-_period) : [];

    // 3. Usage Bar Chart
    const usageCanvas = document.getElementById('analyticsUsageChart');
    if (usageCanvas && window.Chart) {
      const c = Chart.bar(usageCanvas, {
        labels: months,
        datasets: [{ label: 'kWh', data: usageData, color: 'var(--primary)' }],
        yLabel: 'kWh',
      });
      _charts.push(c);
    }

    // 4. Cost Line Chart
    const costCanvas = document.getElementById('analyticsCostChart');
    if (costCanvas && window.Chart) {
      const c = Chart.line(costCanvas, {
        labels: months,
        datasets: [{ label: 'Rp', data: costData, color: 'var(--success)' }],
        yLabel: 'Rp',
        formatY: (v) => _fc(v),
      });
      _charts.push(c);
    }

    // 5. Cost Breakdown Donut
    const donutCanvas = document.getElementById('analyticsDonutChart');
    const bills = window.DataStore ? DataStore.getBills() : [];
    const latestBill = bills
      .filter(b => b.breakdown)
      .sort((a, b) => new Date(b.period + '-01') - new Date(a.period + '-01'))[0];

    if (donutCanvas && window.Chart && latestBill && latestBill.breakdown) {
      const bd = latestBill.breakdown;
      const segments = [
        { label: 'Pemakaian', value: bd.pemakaian || 0, color: '#0066FF' },
        { label: 'Beban', value: bd.beban || 0, color: '#3D8BFF' },
        { label: 'PPN', value: bd.ppn || 0, color: '#10B981' },
        { label: 'PPJ', value: bd.ppj || 0, color: '#F59E0B' },
        { label: 'Materai', value: bd.materai || 0, color: '#8B5CF6' },
      ];

      const c = Chart.donut(donutCanvas, {
        segments,
        centerLabel: _fc(latestBill.total),
      });
      _charts.push(c);

      // Build legend
      const legendEl = document.getElementById('donutLegend');
      if (legendEl) {
        legendEl.innerHTML = segments.map(s => `
          <div class="donut-legend__item">
            <span class="donut-legend__swatch" style="background:${s.color}"></span>
            <span class="donut-legend__label">${s.label}</span>
            <span class="donut-legend__value">${_fc(s.value)}</span>
          </div>
        `).join('');
      }
    }
  };

  /* ============================================================
   *  init()
   * ============================================================ */
  const init = () => {
    // Initialize charts
    _initCharts();

    // Period toggle
    const toggle = document.getElementById('periodToggle');
    _on(toggle, 'click', (e) => {
      const btn = e.target.closest('.period-toggle__btn');
      if (!btn) return;
      _period = parseInt(btn.dataset.period, 10);
      toggle.querySelectorAll('.period-toggle__btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      // Re-init charts with new period
      _initCharts();
    });

    // Fade in
    document.querySelectorAll('.analytics-page .fade-in').forEach(el => el.classList.add('visible'));
  };

  /* ============================================================
   *  destroy()
   * ============================================================ */
  const destroy = () => {
    _charts.forEach(c => { if (c && c.destroy) c.destroy(); });
    _charts = [];
    _listeners.forEach(({ el, evt, fn }) => el.removeEventListener(evt, fn));
    _listeners = [];
  };

  return { render, init, destroy };
})();
