/**
 * ============================================================
 *  BayarWatt – Bills Page Module  (Daftar Tagihan)
 * ============================================================
 *  Sections:
 *    1. Page header
 *    2. Toolbar – filter chips, search, sort
 *    3. Bills table with status badges & actions
 *    4. Bill detail modal (full breakdown)
 *
 *  Dependencies: DataStore, Utils, Modal, Toast
 * ============================================================
 */

window.BillsPage = (() => {
  /* ---- private state ---- */
  let _filter = 'all';      // all | unpaid | paid | overdue
  let _search = '';
  let _sort = 'newest';     // newest | oldest | highest
  let _listeners = [];      // DOM listener cleanup references

  /* ---- helpers ---- */

  /** Cleanup an event listener (for destroy) */
  const _on = (el, evt, fn) => {
    if (!el) return;
    el.addEventListener(evt, fn);
    _listeners.push({ el, evt, fn });
  };

  /** Get filtered / searched / sorted bills */
  const _getProcessedBills = () => {
    let bills = window.DataStore ? DataStore.getBills() : [];

    // Filter
    if (_filter === 'unpaid') bills = bills.filter(b => b.status === 'unpaid');
    else if (_filter === 'paid') bills = bills.filter(b => b.status === 'paid');
    else if (_filter === 'overdue') bills = bills.filter(b => b.status === 'overdue');

    // Search
    if (_search.trim()) {
      const q = _search.trim().toLowerCase();
      bills = bills.filter(b =>
        (b.customerId && b.customerId.toLowerCase().includes(q)) ||
        (b.period && b.period.toLowerCase().includes(q))
      );
    }

    // Sort
    if (_sort === 'newest') bills.sort((a, b) => new Date(b.period + '-01') - new Date(a.period + '-01'));
    else if (_sort === 'oldest') bills.sort((a, b) => new Date(a.period + '-01') - new Date(b.period + '-01'));
    else if (_sort === 'highest') bills.sort((a, b) => (b.total || 0) - (a.total || 0));

    return bills;
  };

  /** Status badge HTML */
  const _statusBadge = (status) => {
    const map = {
      paid:    { label: 'Lunas',        cls: 'badge-success' },
      unpaid:  { label: 'Belum Bayar',  cls: 'badge-warning' },
      overdue: { label: 'Terlambat',    cls: 'badge-danger'  },
    };
    const s = map[status] || { label: status, cls: 'badge-info' };
    return `<span class="status-badge ${s.cls}">${s.label}</span>`;
  };

  /** Format period string e.g. "2026-05" → "Mei 2026" */
  const _formatPeriod = (period) => {
    if (!period) return '-';
    const d = new Date(period + '-01');
    return window.Utils ? Utils.getMonthName(d) + ' ' + d.getFullYear() : period;
  };

  /** Build table rows HTML */
  const _buildRows = (bills) => {
    if (!bills.length) {
      return `
        <tr class="bills-table__empty-row">
          <td colspan="7">
            <div class="empty-state">
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="var(--text-tertiary)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="15" x2="15" y2="15"/></svg>
              <p>Tidak ada tagihan ditemukan.</p>
            </div>
          </td>
        </tr>`;
    }

    return bills.map(b => {
      const fmt = window.Utils || {};
      const period = _formatPeriod(b.period);
      const usage = (b.usage || 0).toLocaleString('id-ID') + ' kWh';
      const total = fmt.formatCurrency ? fmt.formatCurrency(b.total || 0) : 'Rp ' + (b.total || 0).toLocaleString('id-ID');
      const due = fmt.formatDate ? fmt.formatDate(new Date(b.dueDate)) : b.dueDate;
      const actions = b.status !== 'paid'
        ? `<button class="btn btn-sm btn-primary" data-action="pay-bill" data-bill-id="${b.id}">Bayar</button>
           <button class="btn btn-sm btn-ghost" data-action="view-bill" data-bill-id="${b.id}">Detail</button>`
        : `<button class="btn btn-sm btn-ghost" data-action="view-bill" data-bill-id="${b.id}">Detail</button>`;

      return `
        <tr class="bills-table__row" data-bill-id="${b.id}">
          <td class="cell-period">${period}</td>
          <td class="cell-id"><code>${b.customerId || '-'}</code></td>
          <td class="cell-usage">${usage}</td>
          <td class="cell-total">${total}</td>
          <td class="cell-due">${due}</td>
          <td class="cell-status">${_statusBadge(b.status)}</td>
          <td class="cell-actions">${actions}</td>
        </tr>`;
    }).join('');
  };

  /** Re-render the table body only (for filters / search) */
  const _refreshTable = () => {
    const tbody = document.getElementById('billsTableBody');
    if (!tbody) return;
    const bills = _getProcessedBills();
    tbody.innerHTML = _buildRows(bills);
    // Animate rows in
    tbody.querySelectorAll('.bills-table__row').forEach((row, i) => {
      row.style.animationDelay = `${i * 0.04}s`;
      row.classList.add('row-fade-in');
    });
  };

  /** Show bill detail modal */
  const _showBillDetail = (billId) => {
    const bill = window.DataStore ? DataStore.getBillById(billId) : null;
    if (!bill) return;

    const fmt = window.Utils || {};
    const fc = (v) => fmt.formatCurrency ? fmt.formatCurrency(v || 0) : 'Rp ' + (v || 0).toLocaleString('id-ID');
    const period = _formatPeriod(bill.period);
    const due = fmt.formatDate ? fmt.formatDate(new Date(bill.dueDate)) : bill.dueDate;

    const breakdown = bill.breakdown || {};
    const meterStart = bill.meterStart || 0;
    const meterEnd = bill.meterEnd || 0;

    const content = `
      <div class="bill-detail">
        <div class="bill-detail__header">
          <h3>Tagihan ${period}</h3>
          ${_statusBadge(bill.status)}
        </div>

        <div class="bill-detail__section">
          <h4>Informasi Pelanggan</h4>
          <div class="bill-detail__row"><span>ID Pelanggan</span><strong>${bill.customerId || '-'}</strong></div>
          <div class="bill-detail__row"><span>Tarif / Daya</span><strong>${bill.tariff || 'R1/1300VA'}</strong></div>
          <div class="bill-detail__row"><span>Jatuh Tempo</span><strong>${due}</strong></div>
        </div>

        <div class="bill-detail__section">
          <h4>Pembacaan Meter</h4>
          <div class="meter-visual">
            <div class="meter-visual__box">
              <span class="meter-visual__label">Awal</span>
              <span class="meter-visual__value">${meterStart.toLocaleString('id-ID')}</span>
            </div>
            <div class="meter-visual__arrow">→</div>
            <div class="meter-visual__box">
              <span class="meter-visual__label">Akhir</span>
              <span class="meter-visual__value">${meterEnd.toLocaleString('id-ID')}</span>
            </div>
            <div class="meter-visual__result">
              <span class="meter-visual__label">Pemakaian</span>
              <span class="meter-visual__value">${(bill.usage || 0).toLocaleString('id-ID')} kWh</span>
            </div>
          </div>
        </div>

        <div class="bill-detail__section">
          <h4>Rincian Biaya</h4>
          <div class="bill-detail__row"><span>Biaya Beban</span><span>${fc(breakdown.beban)}</span></div>
          <div class="bill-detail__row"><span>Biaya Pemakaian</span><span>${fc(breakdown.pemakaian)}</span></div>
          <div class="bill-detail__row"><span>PPN (11%)</span><span>${fc(breakdown.ppn)}</span></div>
          <div class="bill-detail__row"><span>PPJ</span><span>${fc(breakdown.ppj)}</span></div>
          <div class="bill-detail__row"><span>Materai</span><span>${fc(breakdown.materai)}</span></div>
          <div class="bill-detail__row bill-detail__row--total"><span>Total</span><strong>${fc(bill.total)}</strong></div>
        </div>

        ${bill.status === 'paid' && bill.payment ? `
        <div class="bill-detail__section">
          <h4>Informasi Pembayaran</h4>
          <div class="bill-detail__row"><span>Tanggal Bayar</span><span>${fmt.formatDate ? fmt.formatDate(new Date(bill.payment.date)) : bill.payment.date}</span></div>
          <div class="bill-detail__row"><span>Metode</span><span>${bill.payment.method || '-'}</span></div>
          <div class="bill-detail__row"><span>ID Transaksi</span><code>${bill.payment.transactionId || '-'}</code></div>
        </div>
        ` : ''}

        <div class="bill-detail__actions">
          ${bill.status !== 'paid' ? `
            <button class="btn btn-primary btn-glow" data-action="modal-pay" data-bill-id="${bill.id}">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
              Bayar Sekarang
            </button>
          ` : `
            <button class="btn btn-primary" data-action="download-receipt" data-bill-id="${bill.id}">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              Unduh Struk
            </button>
          `}
          <button class="btn btn-ghost" data-action="close-modal">Tutup</button>
        </div>
      </div>`;

    if (window.Modal) {
      Modal.show({
        title: `Detail Tagihan – ${period}`,
        content,
        size: 'large',
        onReady: (modalEl) => {
          // Pay button inside modal
          const payBtn = modalEl.querySelector('[data-action="modal-pay"]');
          if (payBtn) {
            payBtn.addEventListener('click', () => {
              Modal.close();
              if (window.App && App.navigate) App.navigate('payment', { billId: bill.id });
            });
          }
          // Download receipt
          const dlBtn = modalEl.querySelector('[data-action="download-receipt"]');
          if (dlBtn) {
            dlBtn.addEventListener('click', () => {
              if (window.Utils && Utils.downloadReceipt) Utils.downloadReceipt(bill);
              if (window.Toast) Toast.show('Struk berhasil diunduh', 'success');
            });
          }
          // Close button
          const closeBtn = modalEl.querySelector('[data-action="close-modal"]');
          if (closeBtn) closeBtn.addEventListener('click', () => Modal.close());
        },
      });
    }
  };

  /* ============================================================
   *  render()
   * ============================================================ */
  const render = () => {
    // Reset state when re-rendering
    _filter = 'all';
    _search = '';
    _sort = 'newest';

    const bills = _getProcessedBills();

    return `
<section class="bills-page page-content" data-page="bills">

  <!-- ===== 1. Page Header ===== -->
  <header class="page-header fade-in">
    <div class="page-header__text">
      <h1 class="page-header__title">Daftar Tagihan</h1>
      <p class="page-header__subtitle">Kelola dan pantau semua tagihan listrik Anda</p>
    </div>
  </header>

  <!-- ===== 2. Toolbar ===== -->
  <div class="bills-toolbar glass-card fade-in" style="animation-delay:.05s">
    <!-- Filter Chips -->
    <div class="filter-chips" id="filterChips">
      <button class="filter-chip active" data-filter="all">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/></svg>
        Semua
      </button>
      <button class="filter-chip" data-filter="unpaid">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
        Belum Bayar
      </button>
      <button class="filter-chip" data-filter="paid">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 6L9 17l-5-5"/></svg>
        Lunas
      </button>
      <button class="filter-chip" data-filter="overdue">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
        Terlambat
      </button>
    </div>

    <div class="bills-toolbar__right">
      <!-- Search -->
      <div class="search-box">
        <svg class="search-box__icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        <input type="text" id="billSearch" class="search-box__input" placeholder="Cari ID pelanggan atau periode..." autocomplete="off">
      </div>

      <!-- Sort -->
      <div class="sort-select-wrapper">
        <select id="billSort" class="sort-select">
          <option value="newest">Terbaru</option>
          <option value="oldest">Terlama</option>
          <option value="highest">Nominal Tertinggi</option>
        </select>
        <svg class="sort-select__arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>
      </div>
    </div>
  </div>

  <!-- ===== 3. Bills Table ===== -->
  <div class="bills-table-wrapper glass-card fade-in" style="animation-delay:.1s">
    <div class="table-scroll">
      <table class="bills-table">
        <thead>
          <tr>
            <th>Periode</th>
            <th>ID Pelanggan</th>
            <th>Pemakaian</th>
            <th>Total</th>
            <th>Jatuh Tempo</th>
            <th>Status</th>
            <th>Aksi</th>
          </tr>
        </thead>
        <tbody id="billsTableBody">
          ${_buildRows(bills)}
        </tbody>
      </table>
    </div>
  </div>

</section>`;
  };

  /* ============================================================
   *  init()
   * ============================================================ */
  const init = () => {
    /* --- Filter chips --- */
    const chipsContainer = document.getElementById('filterChips');
    _on(chipsContainer, 'click', (e) => {
      const chip = e.target.closest('.filter-chip');
      if (!chip) return;
      _filter = chip.dataset.filter;
      // Update active state
      chipsContainer.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      _refreshTable();
    });

    /* --- Search --- */
    const searchInput = document.getElementById('billSearch');
    let debounce;
    _on(searchInput, 'input', () => {
      clearTimeout(debounce);
      debounce = setTimeout(() => {
        _search = searchInput.value;
        _refreshTable();
      }, 250);
    });

    /* --- Sort --- */
    const sortSelect = document.getElementById('billSort');
    _on(sortSelect, 'change', () => {
      _sort = sortSelect.value;
      _refreshTable();
    });

    /* --- Table action buttons (delegated) --- */
    const tbody = document.getElementById('billsTableBody');
    _on(tbody, 'click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;

      const billId = btn.dataset.billId;
      const action = btn.dataset.action;

      if (action === 'view-bill') {
        _showBillDetail(billId);
      } else if (action === 'pay-bill') {
        if (window.App && App.navigate) App.navigate('payment', { billId });
      }
    });

    /* --- Fade-in animation --- */
    document.querySelectorAll('.bills-page .fade-in').forEach(el => el.classList.add('visible'));
  };

  /* ============================================================
   *  destroy()
   * ============================================================ */
  const destroy = () => {
    _listeners.forEach(({ el, evt, fn }) => el.removeEventListener(evt, fn));
    _listeners = [];
  };

  return { render, init, destroy };
})();
