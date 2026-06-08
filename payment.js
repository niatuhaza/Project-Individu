/**
 * ============================================================
 *  BayarWatt – Payment Page Module  (Pembayaran)
 * ============================================================
 *  Multi-step wizard:
 *    Step 1 – Pilih Tagihan (select unpaid bill)
 *    Step 2 – Metode Pembayaran (choose payment method)
 *    Step 3 – Konfirmasi (review & confirm)
 *    Step 4 – Selesai (success + receipt)
 *
 *  Dependencies: DataStore, Utils, Toast
 * ============================================================
 */

window.PaymentPage = (() => {
  /* ---- private state ---- */
  let _step = 1;
  let _selectedBillId = null;
  let _selectedMethod = null;
  let _selectedSubMethod = null;
  let _listeners = [];
  let _confettiRAF = null;

  /* ---- constants ---- */
  const ADMIN_FEES = {
    qris: 0,
    bank: 2500,
    ewallet: 1000,
    minimarket: 2500,
  };

  const PAYMENT_METHODS = [
    {
      id: 'qris',
      label: 'QRIS',
      icon: `<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="3" height="3"/><line x1="21" y1="14" x2="21" y2="21"/><line x1="14" y1="21" x2="21" y2="21"/></svg>`,
      subOptions: [],
    },
    {
      id: 'bank',
      label: 'Transfer Bank',
      icon: `<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M2 10h20"/><path d="M6 16h4"/></svg>`,
      subOptions: ['BCA', 'Mandiri', 'BNI', 'BRI'],
    },
    {
      id: 'ewallet',
      label: 'E-Wallet',
      icon: `<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4h-4z"/></svg>`,
      subOptions: ['GoPay', 'OVO', 'Dana', 'ShopeePay'],
    },
    {
      id: 'minimarket',
      label: 'Minimarket',
      icon: `<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>`,
      subOptions: ['Alfamart', 'Indomaret'],
    },
  ];

  /* ---- helpers ---- */
  const _on = (el, evt, fn) => {
    if (!el) return;
    el.addEventListener(evt, fn);
    _listeners.push({ el, evt, fn });
  };

  const _fc = (v) => window.Utils && Utils.formatCurrency ? Utils.formatCurrency(v || 0) : 'Rp ' + (v || 0).toLocaleString('id-ID');

  const _formatPeriod = (period) => {
    if (!period) return '-';
    const d = new Date(period + '-01');
    return window.Utils ? Utils.getMonthName(d) + ' ' + d.getFullYear() : period;
  };

  const _deadlineBadge = (daysLeft) => {
    let label, cls;
    if (daysLeft > 7) { label = `H-${daysLeft}`; cls = 'badge-info'; }
    else if (daysLeft > 3) { label = `H-${daysLeft}`; cls = 'badge-warning'; }
    else if (daysLeft > 0) { label = `H-${daysLeft}`; cls = 'badge-danger'; }
    else if (daysLeft === 0) { label = 'H-0'; cls = 'badge-danger badge-pulse'; }
    else { label = `H+${Math.abs(daysLeft)}`; cls = 'badge-danger badge-pulse'; }
    return `<span class="deadline-badge ${cls}">${label}</span>`;
  };

  /** Generate a random transaction ID */
  const _genTxId = () => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let id = 'BW-';
    for (let i = 0; i < 12; i++) id += chars[Math.floor(Math.random() * chars.length)];
    return id;
  };

  /* ---- step indicator HTML ---- */
  const _stepIndicator = () => {
    const steps = [
      { num: 1, label: 'Pilih Tagihan' },
      { num: 2, label: 'Metode Pembayaran' },
      { num: 3, label: 'Konfirmasi' },
      { num: 4, label: 'Selesai' },
    ];
    return `
      <div class="step-indicator">
        ${steps.map((s, i) => `
          <div class="step-indicator__step ${_step > s.num ? 'completed' : ''} ${_step === s.num ? 'active' : ''}">
            <div class="step-indicator__circle">
              ${_step > s.num
                ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M20 6L9 17l-5-5"/></svg>`
                : s.num}
            </div>
            <span class="step-indicator__label">${s.label}</span>
          </div>
          ${i < steps.length - 1 ? '<div class="step-indicator__line ' + (_step > s.num ? 'completed' : '') + '"></div>' : ''}
        `).join('')}
      </div>`;
  };

  /* ---- Step 1 ---- */
  const _renderStep1 = () => {
    const bills = window.DataStore ? DataStore.getBills().filter(b => b.status === 'unpaid' || b.status === 'overdue') : [];
    const today = new Date();

    if (!bills.length) {
      return `
        <div class="payment-step step-fade-in" data-step="1">
          <div class="empty-state" style="padding:3rem">
            <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="var(--success)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
            <h3 style="margin-top:1rem">Semua tagihan sudah lunas!</h3>
            <p style="color:var(--text-secondary)">Tidak ada tagihan yang perlu dibayar saat ini.</p>
            <button class="btn btn-primary" style="margin-top:1.5rem" data-action="go-dashboard">Kembali ke Dashboard</button>
          </div>
        </div>`;
    }

    return `
      <div class="payment-step step-fade-in" data-step="1">
        <h2 class="payment-step__title">Pilih Tagihan yang Akan Dibayar</h2>
        <p class="payment-step__subtitle">Klik pada tagihan untuk memilih</p>

        <div class="bill-select-list">
          ${bills.map(b => {
            const daysLeft = Math.ceil((new Date(b.dueDate) - today) / 86400000);
            return `
            <div class="bill-select-card glass-card ${_selectedBillId === b.id ? 'selected' : ''}" data-bill-id="${b.id}">
              <div class="bill-select-card__check">
                <div class="bill-select-card__checkbox">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M20 6L9 17l-5-5"/></svg>
                </div>
              </div>
              <div class="bill-select-card__info">
                <p class="bill-select-card__period">${_formatPeriod(b.period)}</p>
                <p class="bill-select-card__id">ID: ${b.customerId || '-'}</p>
                <p class="bill-select-card__due">Jatuh tempo: ${window.Utils && Utils.formatDate ? Utils.formatDate(new Date(b.dueDate)) : b.dueDate}</p>
              </div>
              <div class="bill-select-card__right">
                <p class="bill-select-card__amount">${_fc(b.total)}</p>
                ${_deadlineBadge(daysLeft)}
              </div>
            </div>`;
          }).join('')}
        </div>

        <div class="payment-step__nav">
          <div></div>
          <button class="btn btn-primary btn-glow" id="step1Next" ${!_selectedBillId ? 'disabled' : ''}>
            Lanjutkan
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>
          </button>
        </div>
      </div>`;
  };

  /* ---- Step 2 ---- */
  const _renderStep2 = () => {
    return `
      <div class="payment-step step-fade-in" data-step="2">
        <h2 class="payment-step__title">Pilih Metode Pembayaran</h2>
        <p class="payment-step__subtitle">Pilih cara pembayaran yang Anda inginkan</p>

        <div class="method-grid">
          ${PAYMENT_METHODS.map(m => `
          <div class="method-card glass-card ${_selectedMethod === m.id ? 'selected' : ''}" data-method="${m.id}">
            <div class="method-card__icon">${m.icon}</div>
            <h4 class="method-card__label">${m.label}</h4>
            <p class="method-card__fee">${ADMIN_FEES[m.id] === 0 ? 'Gratis biaya admin' : 'Biaya admin ' + _fc(ADMIN_FEES[m.id])}</p>
            ${m.subOptions.length ? `
            <div class="method-card__sub ${_selectedMethod === m.id ? 'show' : ''}">
              ${m.subOptions.map(s => `
                <button class="sub-option-chip ${_selectedSubMethod === s ? 'active' : ''}" data-sub="${s}">${s}</button>
              `).join('')}
            </div>` : ''}
          </div>
          `).join('')}
        </div>

        <div class="payment-step__nav">
          <button class="btn btn-ghost" data-action="prev-step">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 18 9 12 15 6"/></svg>
            Kembali
          </button>
          <button class="btn btn-primary btn-glow" id="step2Next" ${!_selectedMethod ? 'disabled' : ''}>
            Lanjutkan
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>
          </button>
        </div>
      </div>`;
  };

  /* ---- Step 3 ---- */
  const _renderStep3 = () => {
    const bill = window.DataStore ? DataStore.getBillById(_selectedBillId) : null;
    if (!bill) return '<p>Data tagihan tidak ditemukan.</p>';

    const method = PAYMENT_METHODS.find(m => m.id === _selectedMethod);
    const adminFee = ADMIN_FEES[_selectedMethod] || 0;
    const grandTotal = (bill.total || 0) + adminFee;
    const methodLabel = method ? method.label : _selectedMethod;
    const subLabel = _selectedSubMethod ? ` – ${_selectedSubMethod}` : '';

    return `
      <div class="payment-step step-fade-in" data-step="3">
        <h2 class="payment-step__title">Konfirmasi Pembayaran</h2>
        <p class="payment-step__subtitle">Periksa detail sebelum melanjutkan pembayaran</p>

        <div class="confirm-card glass-card">
          <div class="confirm-card__section">
            <h4>Detail Tagihan</h4>
            <div class="confirm-card__row"><span>Periode</span><strong>${_formatPeriod(bill.period)}</strong></div>
            <div class="confirm-card__row"><span>ID Pelanggan</span><strong>${bill.customerId || '-'}</strong></div>
            <div class="confirm-card__row"><span>Pemakaian</span><strong>${(bill.usage || 0).toLocaleString('id-ID')} kWh</strong></div>
            <div class="confirm-card__row"><span>Total Tagihan</span><strong>${_fc(bill.total)}</strong></div>
          </div>

          <div class="confirm-card__divider"></div>

          <div class="confirm-card__section">
            <h4>Metode Pembayaran</h4>
            <div class="confirm-card__row"><span>Metode</span><strong>${methodLabel}${subLabel}</strong></div>
            <div class="confirm-card__row"><span>Biaya Admin</span><strong>${adminFee === 0 ? 'Gratis' : _fc(adminFee)}</strong></div>
          </div>

          <div class="confirm-card__divider"></div>

          <div class="confirm-card__total">
            <span>Total Bayar</span>
            <span class="confirm-card__grand-total">${_fc(grandTotal)}</span>
          </div>
        </div>

        <label class="terms-check" id="termsLabel">
          <input type="checkbox" id="termsCheckbox">
          <span class="terms-check__box">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M20 6L9 17l-5-5"/></svg>
          </span>
          <span>Saya setuju dengan <a href="#" onclick="event.preventDefault()">syarat dan ketentuan</a> yang berlaku</span>
        </label>

        <div class="payment-step__nav">
          <button class="btn btn-ghost" data-action="prev-step">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 18 9 12 15 6"/></svg>
            Kembali
          </button>
          <button class="btn btn-primary btn-glow btn-lg" id="confirmPayBtn" disabled>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
            Bayar ${_fc(grandTotal)}
          </button>
        </div>
      </div>`;
  };

  /* ---- Step 4 ---- */
  const _renderStep4 = (txData) => {
    const bill = window.DataStore ? DataStore.getBillById(_selectedBillId) : null;
    const method = PAYMENT_METHODS.find(m => m.id === _selectedMethod);
    const adminFee = ADMIN_FEES[_selectedMethod] || 0;
    const grandTotal = (bill ? bill.total : 0) + adminFee;
    const methodLabel = method ? method.label : _selectedMethod;
    const subLabel = _selectedSubMethod ? ` – ${_selectedSubMethod}` : '';
    const now = new Date();
    const dateStr = window.Utils && Utils.formatDate ? Utils.formatDate(now) : now.toLocaleDateString('id-ID');
    const timeStr = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const txId = txData ? txData.transactionId : _genTxId();

    return `
      <div class="payment-step step-fade-in" data-step="4">
        <!-- Success Animation -->
        <div class="success-anim" id="successAnim">
          <div class="success-anim__ring">
            <svg class="success-anim__check" width="80" height="80" viewBox="0 0 24 24" fill="none" stroke="var(--success)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="10" class="success-anim__circle"/>
              <path d="M8 12l3 3 5-6" class="success-anim__path"/>
            </svg>
          </div>
          <h2 class="success-anim__title">Pembayaran Berhasil!</h2>
          <p class="success-anim__subtitle">Tagihan Anda telah berhasil dibayar</p>
        </div>

        <!-- Confetti Canvas -->
        <canvas id="confettiCanvas" class="confetti-canvas"></canvas>

        <!-- Receipt -->
        <div class="receipt-card" id="receiptCard">
          <div class="receipt-card__header">
            <div class="receipt-card__logo">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
              <span>BayarWatt</span>
            </div>
            <span class="receipt-card__status">LUNAS</span>
          </div>

          <div class="receipt-card__divider"></div>

          <div class="receipt-card__body">
            <div class="receipt-card__row"><span>ID Transaksi</span><code>${txId}</code></div>
            <div class="receipt-card__row"><span>Tanggal</span><span>${dateStr}</span></div>
            <div class="receipt-card__row"><span>Waktu</span><span>${timeStr}</span></div>

            <div class="receipt-card__divider"></div>

            <div class="receipt-card__row"><span>Periode</span><span>${bill ? _formatPeriod(bill.period) : '-'}</span></div>
            <div class="receipt-card__row"><span>ID Pelanggan</span><span>${bill ? bill.customerId : '-'}</span></div>
            <div class="receipt-card__row"><span>Pemakaian</span><span>${bill ? (bill.usage || 0).toLocaleString('id-ID') + ' kWh' : '-'}</span></div>
            <div class="receipt-card__row"><span>Tagihan</span><span>${bill ? _fc(bill.total) : '-'}</span></div>
            <div class="receipt-card__row"><span>Biaya Admin</span><span>${adminFee === 0 ? 'Gratis' : _fc(adminFee)}</span></div>
            <div class="receipt-card__row"><span>Metode</span><span>${methodLabel}${subLabel}</span></div>

            <div class="receipt-card__divider"></div>

            <div class="receipt-card__row receipt-card__row--total">
              <span>Total Dibayar</span>
              <strong>${_fc(grandTotal)}</strong>
            </div>
          </div>

          <div class="receipt-card__footer">
            <p>Terima kasih telah menggunakan BayarWatt</p>
            <p class="receipt-card__tagline">Bayar sebelum telat, hemat sebelum nyesal</p>
          </div>
        </div>

        <div class="payment-step__nav payment-step__nav--center">
          <button class="btn btn-ghost" data-action="download-receipt">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            Unduh Struk
          </button>
          <button class="btn btn-primary" data-action="go-dashboard">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
            Kembali ke Dashboard
          </button>
        </div>
      </div>`;
  };

  /** Simple confetti effect on canvas */
  const _startConfetti = () => {
    const canvas = document.getElementById('confettiCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    canvas.width = canvas.parentElement.offsetWidth;
    canvas.height = 400;

    const colors = ['#0066FF', '#3D8BFF', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#06B6D4'];
    const pieces = [];
    for (let i = 0; i < 80; i++) {
      pieces.push({
        x: Math.random() * canvas.width,
        y: Math.random() * -canvas.height,
        w: Math.random() * 8 + 4,
        h: Math.random() * 4 + 2,
        color: colors[Math.floor(Math.random() * colors.length)],
        vx: (Math.random() - 0.5) * 3,
        vy: Math.random() * 3 + 2,
        rotation: Math.random() * 360,
        rotationSpeed: (Math.random() - 0.5) * 10,
        opacity: 1,
      });
    }

    let frame = 0;
    const animate = () => {
      frame++;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = false;
      pieces.forEach(p => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.05;
        p.rotation += p.rotationSpeed;
        if (frame > 60) p.opacity -= 0.005;
        if (p.opacity <= 0) return;
        alive = true;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rotation * Math.PI) / 180);
        ctx.globalAlpha = Math.max(0, p.opacity);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      });
      if (alive) {
        _confettiRAF = requestAnimationFrame(animate);
      }
    };
    _confettiRAF = requestAnimationFrame(animate);
  };

  /** Go to step and re-render step content */
  const _goToStep = (step) => {
    _step = step;
    const container = document.getElementById('paymentStepContainer');
    if (!container) return;

    // Render step indicator
    const indicator = document.getElementById('paymentStepIndicator');
    if (indicator) indicator.innerHTML = _stepIndicator();

    // Render step content with transition
    container.classList.add('step-exit');
    setTimeout(() => {
      let html = '';
      if (step === 1) html = _renderStep1();
      else if (step === 2) html = _renderStep2();
      else if (step === 3) html = _renderStep3();
      else if (step === 4) html = _renderStep4();
      container.innerHTML = html;
      container.classList.remove('step-exit');
      _attachStepListeners();

      // Trigger confetti on step 4
      if (step === 4) {
        setTimeout(_startConfetti, 300);
      }
    }, 250);
  };

  /** Attach listeners for the current step */
  const _attachStepListeners = () => {
    // --- Step 1: Bill selection ---
    if (_step === 1) {
      const cards = document.querySelectorAll('.bill-select-card');
      cards.forEach(card => {
        card.addEventListener('click', () => {
          _selectedBillId = card.dataset.billId;
          cards.forEach(c => c.classList.remove('selected'));
          card.classList.add('selected');
          const nextBtn = document.getElementById('step1Next');
          if (nextBtn) nextBtn.disabled = false;
        });
      });
      const nextBtn = document.getElementById('step1Next');
      if (nextBtn) nextBtn.addEventListener('click', () => { if (_selectedBillId) _goToStep(2); });
      // Go to dashboard
      const dashBtn = document.querySelector('[data-action="go-dashboard"]');
      if (dashBtn) dashBtn.addEventListener('click', () => {
        if (window.App && App.navigate) App.navigate('dashboard');
      });
    }

    // --- Step 2: Method selection ---
    if (_step === 2) {
      const methodCards = document.querySelectorAll('.method-card');
      methodCards.forEach(card => {
        card.addEventListener('click', (e) => {
          // If clicking a sub-option chip, handle that
          if (e.target.closest('.sub-option-chip')) return;

          _selectedMethod = card.dataset.method;
          _selectedSubMethod = null;
          methodCards.forEach(c => {
            c.classList.remove('selected');
            const sub = c.querySelector('.method-card__sub');
            if (sub) sub.classList.remove('show');
          });
          card.classList.add('selected');
          const sub = card.querySelector('.method-card__sub');
          if (sub) sub.classList.add('show');

          // If no sub-options, enable next
          const method = PAYMENT_METHODS.find(m => m.id === _selectedMethod);
          const nextBtn = document.getElementById('step2Next');
          if (method && method.subOptions.length === 0) {
            if (nextBtn) nextBtn.disabled = false;
          } else {
            if (nextBtn) nextBtn.disabled = true;
          }
        });
      });

      // Sub-option chips
      document.querySelectorAll('.sub-option-chip').forEach(chip => {
        chip.addEventListener('click', (e) => {
          e.stopPropagation();
          _selectedSubMethod = chip.dataset.sub;
          // Reset active states within the parent method card
          const parentCard = chip.closest('.method-card');
          parentCard.querySelectorAll('.sub-option-chip').forEach(c => c.classList.remove('active'));
          chip.classList.add('active');
          const nextBtn = document.getElementById('step2Next');
          if (nextBtn) nextBtn.disabled = false;
        });
      });

      const nextBtn = document.getElementById('step2Next');
      if (nextBtn) nextBtn.addEventListener('click', () => { if (_selectedMethod) _goToStep(3); });
    }

    // --- Step 3: Confirmation ---
    if (_step === 3) {
      const checkbox = document.getElementById('termsCheckbox');
      const confirmBtn = document.getElementById('confirmPayBtn');

      if (checkbox && confirmBtn) {
        checkbox.addEventListener('change', () => {
          confirmBtn.disabled = !checkbox.checked;
        });

        confirmBtn.addEventListener('click', () => {
          if (!checkbox.checked) return;
          // Disable button and show loading
          confirmBtn.disabled = true;
          confirmBtn.innerHTML = `
            <span class="btn-spinner"></span>
            Memproses...`;

          // Simulate processing delay
          setTimeout(() => {
            // Mark bill as paid
            const txId = _genTxId();
            const method = PAYMENT_METHODS.find(m => m.id === _selectedMethod);
            const methodLabel = method ? method.label : _selectedMethod;
            const subLabel = _selectedSubMethod ? ` – ${_selectedSubMethod}` : '';

            if (window.DataStore && DataStore.payBill) {
              DataStore.payBill(_selectedBillId, {
                method: methodLabel + subLabel,
                transactionId: txId,
                date: new Date().toISOString(),
                adminFee: ADMIN_FEES[_selectedMethod] || 0,
              });
            }

            if (window.Toast) Toast.show('Pembayaran berhasil!', 'success');

            _goToStep(4);
          }, 1800);
        });
      }
    }

    // --- Step 4: Done ---
    if (_step === 4) {
      const dlBtn = document.querySelector('[data-action="download-receipt"]');
      if (dlBtn) dlBtn.addEventListener('click', () => {
        const bill = window.DataStore ? DataStore.getBillById(_selectedBillId) : null;
        if (window.Utils && Utils.downloadReceipt && bill) Utils.downloadReceipt(bill);
        if (window.Toast) Toast.show('Struk berhasil diunduh', 'success');
      });
      const dashBtn = document.querySelector('[data-action="go-dashboard"]');
      if (dashBtn) dashBtn.addEventListener('click', () => {
        if (window.App && App.navigate) App.navigate('dashboard');
      });
    }

    // --- Shared: Previous step ---
    document.querySelectorAll('[data-action="prev-step"]').forEach(btn => {
      btn.addEventListener('click', () => _goToStep(_step - 1));
    });
  };

  /* ============================================================
   *  render()
   * ============================================================ */
  const render = (params) => {
    // Reset state
    _step = 1;
    _selectedBillId = params && params.billId ? params.billId : null;
    _selectedMethod = null;
    _selectedSubMethod = null;

    return `
<section class="payment-page page-content" data-page="payment">

  <!-- Step Indicator -->
  <div id="paymentStepIndicator" class="fade-in">
    ${_stepIndicator()}
  </div>

  <!-- Step Content Container -->
  <div id="paymentStepContainer" class="payment-step-container fade-in" style="animation-delay:.1s">
    ${_renderStep1()}
  </div>

</section>`;
  };

  /* ============================================================
   *  init()
   * ============================================================ */
  const init = () => {
    _attachStepListeners();
    // Fade in
    document.querySelectorAll('.payment-page .fade-in').forEach(el => el.classList.add('visible'));
  };

  /* ============================================================
   *  destroy()
   * ============================================================ */
  const destroy = () => {
    _listeners.forEach(({ el, evt, fn }) => el.removeEventListener(evt, fn));
    _listeners = [];
    if (_confettiRAF) {
      cancelAnimationFrame(_confettiRAF);
      _confettiRAF = null;
    }
  };

  return { render, init, destroy };
})();
