/**
 * ============================================================
 *  BayarWatt – Dashboard Page Module
 * ============================================================
 *  Sections:
 *    1. Welcome header with today's date
 *    2. Hero Bill Card (unpaid bill / lunas state)
 *    3. Quick Stats Row (3 cards)
 *    4. Notification Timeline
 *    5. Usage Chart (line – last 6 months)
 *    6. Tips Hemat (rotating energy-saving tip)
 *
 *  Dependencies: DataStore, Utils, Chart, NotificationEngine
 * ============================================================
 */

window.DashboardPage = (() => {
  /* ---- private state ---- */
  let _intervals = [];
  let _chartInstance = null;

  /* ---- helpers ---- */

  /**
   * Register an interval so destroy() can clean it up.
   */
  const _addInterval = (fn, ms) => {
    const id = setInterval(fn, ms);
    _intervals.push(id);
    return id;
  };

  /**
   * Animated counter – increments a number from 0 → target.
   */
  const _animateCounter = (el, target, duration = 1400) => {
    if (!el) return;
    const start = performance.now();
    const step = (now) => {
      const progress = Math.min((now - start) / duration, 1);
      // ease-out cubic
      const ease = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(ease * target);
      el.textContent = window.Utils ? Utils.formatCurrency(current) : `Rp ${current.toLocaleString('id-ID')}`;
      if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  /**
   * Build countdown string DD:HH:MM:SS from a Date target.
   */
  const _calcCountdown = (dueDate) => {
    const now = new Date();
    const diff = dueDate - now;
    if (diff <= 0) return { expired: true, dd: '00', hh: '00', mm: '00', ss: '00', totalDays: 0 };
    const totalDays = Math.floor(diff / 86400000);
    const hh = String(Math.floor((diff % 86400000) / 3600000)).padStart(2, '0');
    const mm = String(Math.floor((diff % 3600000) / 60000)).padStart(2, '0');
    const ss = String(Math.floor((diff % 60000) / 1000)).padStart(2, '0');
    return { expired: false, dd: String(totalDays).padStart(2, '0'), hh, mm, ss, totalDays };
  };

  /**
   * Deadline badge markup (H-7, H-3, etc.)
   */
  const _deadlineBadge = (daysLeft) => {
    let label, cls;
    if (daysLeft > 7) { label = `H-${daysLeft}`; cls = 'badge-info'; }
    else if (daysLeft > 3) { label = `H-${daysLeft}`; cls = 'badge-warning'; }
    else if (daysLeft > 0) { label = `H-${daysLeft}`; cls = 'badge-danger'; }
    else if (daysLeft === 0) { label = 'H-0 Hari Ini!'; cls = 'badge-danger badge-pulse'; }
    else { label = `H+${Math.abs(daysLeft)}`; cls = 'badge-danger badge-pulse'; }
    return `<span class="deadline-badge ${cls}">${label}</span>`;
  };

  /**
   * Resolve current unpaid bill from DataStore.
   */
  const _getCurrentBill = () => {
    if (!window.DataStore) return null;
    const bills = DataStore.getBills();
    // find unpaid bills sorted by due date ascending
    const unpaid = bills
      .filter(b => b.status === 'unpaid' || b.status === 'overdue')
      .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));
    return unpaid.length ? unpaid[0] : null;
  };

  /* ---- energy saving tips pool ---- */
  const _tips = [
    { icon: '❄️', text: 'Atur suhu AC di 24-25°C untuk menghemat hingga 20% konsumsi listrik.' },
    { icon: '💡', text: 'Ganti lampu pijar dengan LED — hemat energi hingga 80%.' },
    { icon: '🧊', text: 'Jangan membuka pintu kulkas terlalu lama agar kompresor tidak bekerja ekstra.' },
    { icon: '👕', text: 'Setrika banyak pakaian sekaligus lebih hemat daripada berkali-kali.' },
    { icon: '🔌', text: 'Cabut charger dan adaptor yang tidak digunakan dari stop kontak.' },
    { icon: '⏰', text: 'Hindari penggunaan alat listrik berat pada jam 17.00–22.00 (peak hours).' },
    { icon: '🌙', text: 'Matikan lampu dan perangkat elektronik saat tidak digunakan.' },
    { icon: '🌀', text: 'Bersihkan filter AC secara rutin agar lebih efisien.' },
  ];

  /* ============================================================
   *  render()
   * ============================================================ */
  const render = () => {
    const user = window.DataStore ? DataStore.getUser() : { name: 'Pengguna' };
    const bill = _getCurrentBill();
    const bills = window.DataStore ? DataStore.getBills() : [];
    const stats = window.DataStore ? DataStore.getUsageStats() : null;
    const today = new Date();

    // Format today's date
    const dateStr = window.Utils
      ? Utils.formatDate(today)
      : today.toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

    // Quick stats data
    const totalBulanIni = bills
      .filter(b => {
        const d = new Date(b.dueDate);
        return d.getMonth() === today.getMonth() && d.getFullYear() === today.getFullYear();
      })
      .reduce((s, b) => s + (b.total || 0), 0);

    const currentUsage = stats ? stats.currentMonth : 0;
    const lastUsage = stats ? stats.lastMonth : 0;
    const usageDiff = lastUsage ? (((currentUsage - lastUsage) / lastUsage) * 100).toFixed(1) : 0;
    const usageUp = currentUsage >= lastUsage;

    const unpaidCount = bills.filter(b => b.status === 'unpaid' || b.status === 'overdue').length;

    // Notification timeline stages
    const stages = [
      { key: 'H-7', label: 'H-7', desc: 'Pengingat awal' },
      { key: 'H-3', label: 'H-3', desc: 'Pengingat kedua' },
      { key: 'H-1', label: 'H-1', desc: 'Besok jatuh tempo' },
      { key: 'H-0', label: 'H-0', desc: 'Hari jatuh tempo' },
      { key: 'H+1', label: 'H+1', desc: 'Lewat jatuh tempo!' },
    ];

    // Determine active stage
    let activeStageIdx = -1;
    if (bill) {
      const due = new Date(bill.dueDate);
      const diff = Math.ceil((due - today) / 86400000);
      if (diff > 7) activeStageIdx = -1;
      else if (diff > 3) activeStageIdx = 0;
      else if (diff > 1) activeStageIdx = 1;
      else if (diff === 1) activeStageIdx = 2;
      else if (diff === 0) activeStageIdx = 3;
      else activeStageIdx = 4;
    }

    // Random tip index for initial display
    const tipIdx = Math.floor(Math.random() * _tips.length);

    return `
<section class="dashboard-page page-content" data-page="dashboard">

  <!-- ===== 1. Page Header ===== -->
  <header class="page-header fade-in">
    <div class="page-header__text">
      <h1 class="page-header__title">Selamat datang, <span class="text-gradient">${user.name || 'Pengguna'}!</span></h1>
      <p class="page-header__subtitle">${dateStr}</p>
    </div>
  </header>

  <!-- ===== 2. Hero Bill Card ===== -->
  <div class="hero-bill-card glass-card fade-in" style="animation-delay:.05s">
    ${bill ? `
    <div class="hero-bill-card__inner">
      <div class="hero-bill-card__left">
        <p class="hero-bill-card__label">Tagihan Bulan ${window.Utils ? Utils.getMonthName(new Date(bill.period + '-01')) : bill.period}</p>
        <p class="hero-bill-card__id">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><path d="M2 10h20"/></svg>
          ID Pelanggan: <strong>${bill.customerId || '-'}</strong>
        </p>
        <p class="hero-bill-card__amount" id="heroBillAmount" data-amount="${bill.total || 0}">Rp 0</p>
        ${_deadlineBadge(Math.ceil((new Date(bill.dueDate) - today) / 86400000))}
      </div>

      <div class="hero-bill-card__right">
        <p class="hero-bill-card__countdown-label">Batas Waktu Pembayaran</p>
        <div class="countdown-clock" id="countdownClock" data-due="${bill.dueDate}">
          <div class="countdown-clock__unit">
            <span class="countdown-clock__value" id="cd-dd">00</span>
            <span class="countdown-clock__label">Hari</span>
          </div>
          <span class="countdown-clock__sep">:</span>
          <div class="countdown-clock__unit">
            <span class="countdown-clock__value" id="cd-hh">00</span>
            <span class="countdown-clock__label">Jam</span>
          </div>
          <span class="countdown-clock__sep">:</span>
          <div class="countdown-clock__unit">
            <span class="countdown-clock__value" id="cd-mm">00</span>
            <span class="countdown-clock__label">Menit</span>
          </div>
          <span class="countdown-clock__sep">:</span>
          <div class="countdown-clock__unit">
            <span class="countdown-clock__value" id="cd-ss">00</span>
            <span class="countdown-clock__label">Detik</span>
          </div>
        </div>
        <button class="btn btn-primary btn-glow hero-bill-card__pay-btn" data-action="pay-now" data-bill-id="${bill.id}">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
          Bayar Sekarang
        </button>
      </div>
    </div>
    ` : `
    <div class="hero-bill-card__success">
      <div class="success-icon-ring">
        <svg class="success-checkmark" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="var(--success)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>
      </div>
      <h2 class="hero-bill-card__success-title">Semua tagihan lunas! ✓</h2>
      <p class="hero-bill-card__success-sub">Tidak ada tagihan yang perlu dibayar saat ini.</p>
    </div>
    `}
  </div>

  <!-- ===== 3. Quick Stats Row ===== -->
  <div class="stats-row fade-in" style="animation-delay:.1s">
    <!-- Total Tagihan -->
    <div class="stat-card glass-card">
      <div class="stat-card__icon stat-card__icon--blue">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M2 10h20"/></svg>
      </div>
      <div class="stat-card__body">
        <p class="stat-card__label">Total Tagihan Bulan Ini</p>
        <p class="stat-card__value">${window.Utils ? Utils.formatCurrency(totalBulanIni) : 'Rp ' + totalBulanIni.toLocaleString('id-ID')}</p>
      </div>
    </div>

    <!-- Penggunaan -->
    <div class="stat-card glass-card">
      <div class="stat-card__icon stat-card__icon--yellow">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
      </div>
      <div class="stat-card__body">
        <p class="stat-card__label">Penggunaan Bulan Ini</p>
        <p class="stat-card__value">
          ${currentUsage.toLocaleString('id-ID')} <small>kWh</small>
          <span class="stat-card__trend ${usageUp ? 'trend-up' : 'trend-down'}">
            ${usageUp ? '↑' : '↓'} ${Math.abs(usageDiff)}%
          </span>
        </p>
      </div>
    </div>

    <!-- Unpaid -->
    <div class="stat-card glass-card">
      <div class="stat-card__icon stat-card__icon--${unpaidCount > 0 ? 'red' : 'green'}">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z"/><path d="M12 8v4l3 3"/></svg>
      </div>
      <div class="stat-card__body">
        <p class="stat-card__label">Status Tagihan</p>
        <p class="stat-card__value">${unpaidCount > 0 ? unpaidCount + ' belum dibayar' : 'Semua lunas ✓'}</p>
      </div>
    </div>
  </div>

  <!-- ===== Bottom Grid: Timeline + Chart + Tips ===== -->
  <div class="dashboard-grid fade-in" style="animation-delay:.15s">

    <!-- 4. Notification Timeline -->
    <div class="timeline-card glass-card">
      <h3 class="card-title">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
        Jadwal Notifikasi
      </h3>
      <div class="notif-timeline">
        ${stages.map((s, i) => `
        <div class="notif-timeline__item ${i < activeStageIdx ? 'past' : ''} ${i === activeStageIdx ? 'active' : ''} ${i > activeStageIdx ? 'future' : ''}">
          <div class="notif-timeline__dot"></div>
          <div class="notif-timeline__content">
            <span class="notif-timeline__tag">${s.label}</span>
            <span class="notif-timeline__desc">${s.desc}</span>
          </div>
        </div>
        `).join('')}
      </div>
    </div>

    <!-- 5. Usage Chart -->
    <div class="chart-card glass-card">
      <h3 class="card-title">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
        Penggunaan 6 Bulan Terakhir
      </h3>
      <div class="chart-wrapper">
        <canvas id="dashUsageChart" width="560" height="260"></canvas>
      </div>
    </div>

    <!-- 6. Tips Hemat -->
    <div class="tips-card glass-card">
      <h3 class="card-title">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
        Tips Hemat Listrik
      </h3>
      <div class="tips-card__body" id="tipRotator">
        <span class="tips-card__icon">${_tips[tipIdx].icon}</span>
        <p class="tips-card__text">${_tips[tipIdx].text}</p>
      </div>
      <div class="tips-card__dots" id="tipDots">
        ${_tips.map((_, i) => `<span class="tips-dot ${i === tipIdx ? 'active' : ''}" data-tip="${i}"></span>`).join('')}
      </div>
    </div>

  </div><!-- /dashboard-grid -->

</section>`;
  };

  /* ============================================================
   *  init()
   * ============================================================ */
  const init = () => {
    /* --- Animated counter on hero bill amount --- */
    const amountEl = document.getElementById('heroBillAmount');
    if (amountEl) {
      const target = parseInt(amountEl.dataset.amount, 10) || 0;
      _animateCounter(amountEl, target);
    }

    /* --- Countdown timer --- */
    const clockEl = document.getElementById('countdownClock');
    if (clockEl) {
      const due = new Date(clockEl.dataset.due);
      const tick = () => {
        const c = _calcCountdown(due);
        const ddEl = document.getElementById('cd-dd');
        const hhEl = document.getElementById('cd-hh');
        const mmEl = document.getElementById('cd-mm');
        const ssEl = document.getElementById('cd-ss');
        if (ddEl) ddEl.textContent = c.dd;
        if (hhEl) hhEl.textContent = c.hh;
        if (mmEl) mmEl.textContent = c.mm;
        if (ssEl) ssEl.textContent = c.ss;
        // Add urgent class if expired
        if (c.expired) clockEl.classList.add('countdown--expired');
      };
      tick();
      _addInterval(tick, 1000);
    }

    /* --- Pay Now button --- */
    const payBtn = document.querySelector('[data-action="pay-now"]');
    if (payBtn) {
      payBtn.addEventListener('click', () => {
        // Navigate to payment page with bill pre-selected
        if (window.App && App.navigate) {
          App.navigate('payment', { billId: payBtn.dataset.billId });
        }
      });
    }

    /* --- Usage Chart (line) --- */
    const chartCanvas = document.getElementById('dashUsageChart');
    if (chartCanvas && window.Chart) {
      const stats = window.DataStore ? DataStore.getUsageStats() : null;
      const months = stats ? stats.monthlyLabels.slice(-6) : ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun'];
      const data = stats ? stats.monthlyUsage.slice(-6) : [320, 340, 310, 360, 355, 370];

      _chartInstance = Chart.line(chartCanvas, {
        labels: months,
        datasets: [{
          label: 'kWh',
          data: data,
          color: 'var(--primary)',
        }],
        yLabel: 'kWh',
      });
    }

    /* --- Rotating tips --- */
    let currentTip = Math.floor(Math.random() * _tips.length);
    const tipRotator = document.getElementById('tipRotator');
    const tipDots = document.getElementById('tipDots');

    const showTip = (idx) => {
      if (!tipRotator) return;
      currentTip = idx;
      tipRotator.classList.add('tip-fade-out');
      setTimeout(() => {
        tipRotator.innerHTML = `
          <span class="tips-card__icon">${_tips[idx].icon}</span>
          <p class="tips-card__text">${_tips[idx].text}</p>`;
        tipRotator.classList.remove('tip-fade-out');
        tipRotator.classList.add('tip-fade-in');
        setTimeout(() => tipRotator.classList.remove('tip-fade-in'), 400);
      }, 300);
      // update dots
      if (tipDots) {
        tipDots.querySelectorAll('.tips-dot').forEach((d, i) => {
          d.classList.toggle('active', i === idx);
        });
      }
    };

    _addInterval(() => {
      showTip((currentTip + 1) % _tips.length);
    }, 6000);

    // Click dots to navigate tips
    if (tipDots) {
      tipDots.addEventListener('click', (e) => {
        const dot = e.target.closest('.tips-dot');
        if (!dot) return;
        showTip(parseInt(dot.dataset.tip, 10));
      });
    }

    /* --- Intersection Observer for fade-in animations --- */
    const fadeEls = document.querySelectorAll('.fade-in');
    if ('IntersectionObserver' in window) {
      const obs = new IntersectionObserver((entries) => {
        entries.forEach(e => {
          if (e.isIntersecting) {
            e.target.classList.add('visible');
            obs.unobserve(e.target);
          }
        });
      }, { threshold: 0.1 });
      fadeEls.forEach(el => obs.observe(el));
    } else {
      fadeEls.forEach(el => el.classList.add('visible'));
    }
  };

  /* ============================================================
   *  destroy()
   * ============================================================ */
  const destroy = () => {
    // Clear all intervals
    _intervals.forEach(id => clearInterval(id));
    _intervals = [];

    // Destroy chart instance
    if (_chartInstance && typeof _chartInstance.destroy === 'function') {
      _chartInstance.destroy();
      _chartInstance = null;
    }
  };

  /* ---- public API ---- */
  return { render, init, destroy };
})();
