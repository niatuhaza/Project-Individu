/**
 * ============================================================
 *  BayarWatt – Settings Page Module  (Pengaturan)
 * ============================================================
 *  Sections:
 *    1. Profil – avatar, name, email, persona selector
 *    2. ID Pelanggan PLN – list, add, delete
 *    3. Notifikasi – toggles, checkboxes
 *    4. Tampilan – theme toggle
 *    5. Data – export CSV, reset
 *    6. Tentang – version, tagline, credits
 *
 *  Dependencies: DataStore, Utils, Modal, Toast
 * ============================================================
 */

window.SettingsPage = (() => {
  /* ---- private state ---- */
  let _listeners = [];

  const _on = (el, evt, fn) => {
    if (!el) return;
    el.addEventListener(evt, fn);
    _listeners.push({ el, evt, fn });
  };

  /* ---- Persona profiles for demo switching ---- */
  const _personas = [
    { id: 'budi',     name: 'Budi Santoso',   email: 'budi@email.com'   },
    { id: 'sari',     name: 'Ibu Sari',       email: 'sari@email.com'   },
    { id: 'hendra',   name: 'Pak Hendra',     email: 'hendra@email.com' },
  ];

  /** Generate initials from a name */
  const _initials = (name) => {
    if (!name) return '?';
    return name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
  };

  /** Build a toggle switch */
  const _toggle = (id, label, checked, description) => {
    return `
      <div class="setting-toggle">
        <div class="setting-toggle__text">
          <span class="setting-toggle__label">${label}</span>
          ${description ? `<span class="setting-toggle__desc">${description}</span>` : ''}
        </div>
        <label class="toggle-switch">
          <input type="checkbox" id="${id}" ${checked ? 'checked' : ''}>
          <span class="toggle-switch__slider"></span>
        </label>
      </div>`;
  };

  /** Export payment history as CSV */
  const _exportCSV = () => {
    const bills = window.DataStore ? DataStore.getBills() : [];
    if (!bills.length) {
      if (window.Toast) Toast.show('Tidak ada data untuk diekspor', 'warning');
      return;
    }

    const headers = ['Periode', 'ID Pelanggan', 'Pemakaian (kWh)', 'Total (Rp)', 'Jatuh Tempo', 'Status', 'Tanggal Bayar', 'Metode'];
    const rows = bills.map(b => {
      const payment = b.payment || {};
      return [
        b.period || '',
        b.customerId || '',
        b.usage || 0,
        b.total || 0,
        b.dueDate || '',
        b.status || '',
        payment.date || '',
        payment.method || '',
      ].map(v => `"${v}"`).join(',');
    });

    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bayarwatt_riwayat_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    if (window.Toast) Toast.show('Data berhasil diekspor sebagai CSV', 'success');
  };

  /** Show add customer ID modal */
  const _showAddIdModal = () => {
    if (!window.Modal) return;
    Modal.show({
      title: 'Tambah ID Pelanggan',
      content: `
        <div class="modal-form">
          <div class="form-group">
            <label class="form-label" for="newIdNumber">Nomor ID Pelanggan</label>
            <input type="text" id="newIdNumber" class="form-input" placeholder="Contoh: 531200012345" maxlength="12" autocomplete="off">
          </div>
          <div class="form-group">
            <label class="form-label" for="newIdLabel">Label (opsional)</label>
            <input type="text" id="newIdLabel" class="form-input" placeholder="Contoh: Rumah, Kantor" autocomplete="off">
          </div>
          <div class="modal-form__actions">
            <button class="btn btn-ghost" data-action="close-modal">Batal</button>
            <button class="btn btn-primary" id="saveNewIdBtn">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              Simpan
            </button>
          </div>
        </div>`,
      size: 'small',
      onReady: (modalEl) => {
        const closeBtn = modalEl.querySelector('[data-action="close-modal"]');
        if (closeBtn) closeBtn.addEventListener('click', () => Modal.close());

        const saveBtn = modalEl.querySelector('#saveNewIdBtn');
        if (saveBtn) {
          saveBtn.addEventListener('click', () => {
            const idNum = modalEl.querySelector('#newIdNumber').value.trim();
            const label = modalEl.querySelector('#newIdLabel').value.trim() || 'Pelanggan';
            if (!idNum) {
              if (window.Toast) Toast.show('Masukkan nomor ID pelanggan', 'warning');
              return;
            }
            if (window.DataStore && DataStore.addCustomerId) {
              DataStore.addCustomerId({ id: idNum, label, tariff: 'R1/1300VA' });
            }
            Modal.close();
            if (window.Toast) Toast.show('ID Pelanggan berhasil ditambahkan', 'success');
            // Re-render the customer IDs section
            _refreshCustomerIds();
          });
        }
      },
    });
  };

  /** Confirm and delete a customer ID */
  const _confirmDeleteId = (idNum) => {
    if (!window.Modal) return;
    Modal.show({
      title: 'Hapus ID Pelanggan',
      content: `
        <div class="modal-confirm">
          <div class="modal-confirm__icon modal-confirm__icon--danger">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          </div>
          <p>Apakah Anda yakin ingin menghapus ID Pelanggan <strong>${idNum}</strong>?</p>
          <p class="text-secondary">Tindakan ini tidak dapat dibatalkan.</p>
          <div class="modal-confirm__actions">
            <button class="btn btn-ghost" data-action="close-modal">Batal</button>
            <button class="btn btn-danger" id="confirmDeleteBtn">Hapus</button>
          </div>
        </div>`,
      size: 'small',
      onReady: (modalEl) => {
        modalEl.querySelector('[data-action="close-modal"]').addEventListener('click', () => Modal.close());
        modalEl.querySelector('#confirmDeleteBtn').addEventListener('click', () => {
          if (window.DataStore && DataStore.removeCustomerId) DataStore.removeCustomerId(idNum);
          Modal.close();
          if (window.Toast) Toast.show('ID Pelanggan berhasil dihapus', 'success');
          _refreshCustomerIds();
        });
      },
    });
  };

  /** Refresh customer IDs list */
  const _refreshCustomerIds = () => {
    const container = document.getElementById('customerIdsList');
    if (!container) return;
    const ids = window.DataStore && DataStore.getCustomerIds ? DataStore.getCustomerIds() : [];
    container.innerHTML = ids.length ? ids.map(c => `
      <div class="customer-id-item">
        <div class="customer-id-item__info">
          <span class="customer-id-item__number">${c.id}</span>
          <span class="customer-id-item__label">${c.label || 'Pelanggan'}</span>
          <span class="customer-id-item__tariff">${c.tariff || 'R1/1300VA'}</span>
        </div>
        <button class="btn btn-sm btn-ghost btn-danger-text" data-action="delete-id" data-id="${c.id}" title="Hapus">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
        </button>
      </div>
    `).join('') : '<p class="text-secondary" style="padding:0.5rem 0">Belum ada ID Pelanggan terdaftar.</p>';
  };

  /* ============================================================
   *  render()
   * ============================================================ */
  const render = () => {
    const user = window.DataStore ? DataStore.getUser() : { name: 'Budi Santoso', email: 'budi@email.com' };
    const settings = window.DataStore && DataStore.getSettings ? DataStore.getSettings() : {};
    const customerIds = window.DataStore && DataStore.getCustomerIds ? DataStore.getCustomerIds() : [];

    const currentTheme = settings.theme || 'system';
    const notifSettings = settings.notifications || {};

    return `
<section class="settings-page page-content" data-page="settings">

  <!-- ===== Page Header ===== -->
  <header class="page-header fade-in">
    <div class="page-header__text">
      <h1 class="page-header__title">Pengaturan</h1>
      <p class="page-header__subtitle">Kelola akun dan preferensi aplikasi Anda</p>
    </div>
  </header>

  <div class="settings-grid">

    <!-- ===== 1. Profil ===== -->
    <div class="settings-card glass-card fade-in" style="animation-delay:.05s">
      <h3 class="settings-card__title">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
        Profil
      </h3>
      <div class="settings-card__body">
        <div class="profile-section">
          <div class="profile-avatar" id="profileAvatar">${_initials(user.name)}</div>
          <div class="profile-fields">
            <div class="form-group">
              <label class="form-label" for="profileName">Nama</label>
              <input type="text" id="profileName" class="form-input" value="${user.name || ''}" autocomplete="off">
            </div>
            <div class="form-group">
              <label class="form-label" for="profileEmail">Email</label>
              <input type="email" id="profileEmail" class="form-input" value="${user.email || ''}" autocomplete="off">
            </div>
          </div>
        </div>

        <div class="form-group" style="margin-top:1rem">
          <label class="form-label">Persona (Demo)</label>
          <div class="persona-selector" id="personaSelector">
            ${_personas.map(p => `
              <button class="persona-chip ${user.name === p.name ? 'active' : ''}" data-persona="${p.id}">
                <span class="persona-chip__avatar">${_initials(p.name)}</span>
                ${p.name}
              </button>
            `).join('')}
          </div>
        </div>

        <button class="btn btn-primary btn-sm" id="saveProfileBtn" style="margin-top:1rem">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
          Simpan Profil
        </button>
      </div>
    </div>

    <!-- ===== 2. ID Pelanggan PLN ===== -->
    <div class="settings-card glass-card fade-in" style="animation-delay:.1s">
      <h3 class="settings-card__title">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><path d="M2 10h20"/></svg>
        ID Pelanggan PLN
      </h3>
      <div class="settings-card__body">
        <div id="customerIdsList">
          ${customerIds.length ? customerIds.map(c => `
          <div class="customer-id-item">
            <div class="customer-id-item__info">
              <span class="customer-id-item__number">${c.id}</span>
              <span class="customer-id-item__label">${c.label || 'Pelanggan'}</span>
              <span class="customer-id-item__tariff">${c.tariff || 'R1/1300VA'}</span>
            </div>
            <button class="btn btn-sm btn-ghost btn-danger-text" data-action="delete-id" data-id="${c.id}" title="Hapus">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
            </button>
          </div>
          `).join('') : '<p class="text-secondary" style="padding:0.5rem 0">Belum ada ID Pelanggan terdaftar.</p>'}
        </div>
        <button class="btn btn-ghost btn-sm" id="addCustomerIdBtn" style="margin-top:0.75rem">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          Tambah ID Pelanggan
        </button>
      </div>
    </div>

    <!-- ===== 3. Notifikasi ===== -->
    <div class="settings-card glass-card fade-in" style="animation-delay:.15s">
      <h3 class="settings-card__title">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
        Notifikasi
      </h3>
      <div class="settings-card__body">
        ${_toggle('notifBrowser', 'Notifikasi Browser', notifSettings.browser !== false, 'Membutuhkan izin browser')}
        ${_toggle('notifInApp', 'Notifikasi In-App', notifSettings.inApp !== false, 'Tampilkan pemberitahuan di dalam aplikasi')}
        ${_toggle('notifSound', 'Suara Notifikasi', notifSettings.sound !== false, 'Mainkan suara saat notifikasi masuk')}

        <div class="setting-divider"></div>

        <p class="form-label" style="margin-bottom:0.5rem">Pengingat Jatuh Tempo</p>
        <div class="notif-checkboxes" id="notifCheckboxes">
          ${['H-7', 'H-3', 'H-1', 'H-0', 'H+1'].map(h => {
            const key = h.replace(/[+-]/g, '');
            const checked = !notifSettings.deadlines || notifSettings.deadlines[h] !== false;
            return `
            <label class="notif-checkbox">
              <input type="checkbox" data-deadline="${h}" ${checked ? 'checked' : ''}>
              <span class="notif-checkbox__box">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M20 6L9 17l-5-5"/></svg>
              </span>
              <span class="notif-checkbox__label">${h}</span>
            </label>`;
          }).join('')}
        </div>
      </div>
    </div>

    <!-- ===== 4. Tampilan ===== -->
    <div class="settings-card glass-card fade-in" style="animation-delay:.2s">
      <h3 class="settings-card__title">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>
        Tampilan
      </h3>
      <div class="settings-card__body">
        <p class="form-label" style="margin-bottom:0.75rem">Tema</p>
        <div class="theme-selector" id="themeSelector">
          <button class="theme-option ${currentTheme === 'light' ? 'active' : ''}" data-theme="light">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>
            Terang
          </button>
          <button class="theme-option ${currentTheme === 'dark' ? 'active' : ''}" data-theme="dark">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
            Gelap
          </button>
          <button class="theme-option ${currentTheme === 'system' ? 'active' : ''}" data-theme="system">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>
            Sistem
          </button>
        </div>

        <div class="setting-divider"></div>

        <div class="form-group">
          <label class="form-label">Bahasa</label>
          <div class="language-display">
            <span class="language-flag">🇮🇩</span>
            <span>Bahasa Indonesia</span>
            <span class="badge-info" style="font-size:0.7rem">Default</span>
          </div>
        </div>
      </div>
    </div>

    <!-- ===== 5. Data ===== -->
    <div class="settings-card glass-card fade-in" style="animation-delay:.25s">
      <h3 class="settings-card__title">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
        Data
      </h3>
      <div class="settings-card__body">
        <div class="data-actions">
          <button class="btn btn-ghost" id="exportDataBtn">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            Ekspor Riwayat (CSV)
          </button>
          <button class="btn btn-danger-outline" id="resetDataBtn">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
            Reset Semua Data
          </button>
        </div>
      </div>
    </div>

    <!-- ===== 6. Tentang ===== -->
    <div class="settings-card glass-card fade-in" style="animation-delay:.3s">
      <h3 class="settings-card__title">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
        Tentang
      </h3>
      <div class="settings-card__body about-section">
        <div class="about-logo">
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
          <div>
            <h4 class="about-name">BayarWatt</h4>
            <span class="about-version">v1.0.0</span>
          </div>
        </div>
        <p class="about-tagline">💡 Bayar sebelum telat, hemat sebelum nyesal</p>
        <div class="about-credits">
          <p>Aplikasi manajemen tagihan listrik PLN untuk membantu Anda memantau, membayar, dan menghemat.</p>
          <p class="text-secondary" style="margin-top:0.5rem">© 2026 BayarWatt. Dibuat dengan ⚡ di Indonesia.</p>
        </div>
      </div>
    </div>

  </div><!-- /settings-grid -->

</section>`;
  };

  /* ============================================================
   *  init()
   * ============================================================ */
  const init = () => {
    /* --- Save Profile --- */
    const saveBtn = document.getElementById('saveProfileBtn');
    _on(saveBtn, 'click', () => {
      const name = document.getElementById('profileName').value.trim();
      const email = document.getElementById('profileEmail').value.trim();
      if (window.DataStore && DataStore.updateUser) {
        DataStore.updateUser({ name, email });
      }
      // Update avatar initials
      const avatar = document.getElementById('profileAvatar');
      if (avatar) avatar.textContent = _initials(name);
      if (window.Toast) Toast.show('Profil berhasil disimpan', 'success');
    });

    /* --- Persona Selector --- */
    const personaSelector = document.getElementById('personaSelector');
    _on(personaSelector, 'click', (e) => {
      const chip = e.target.closest('.persona-chip');
      if (!chip) return;
      const persona = _personas.find(p => p.id === chip.dataset.persona);
      if (!persona) return;

      // Update fields
      const nameInput = document.getElementById('profileName');
      const emailInput = document.getElementById('profileEmail');
      const avatar = document.getElementById('profileAvatar');
      if (nameInput) nameInput.value = persona.name;
      if (emailInput) emailInput.value = persona.email;
      if (avatar) avatar.textContent = _initials(persona.name);

      // Update active state
      personaSelector.querySelectorAll('.persona-chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');

      // Save automatically
      if (window.DataStore && DataStore.updateUser) {
        DataStore.updateUser({ name: persona.name, email: persona.email });
      }
      if (window.Toast) Toast.show(`Persona berubah ke ${persona.name}`, 'info');
    });

    /* --- Add Customer ID --- */
    const addBtn = document.getElementById('addCustomerIdBtn');
    _on(addBtn, 'click', _showAddIdModal);

    /* --- Delete Customer ID (delegated) --- */
    const idsList = document.getElementById('customerIdsList');
    _on(idsList, 'click', (e) => {
      const btn = e.target.closest('[data-action="delete-id"]');
      if (!btn) return;
      _confirmDeleteId(btn.dataset.id);
    });

    /* --- Notification Toggles --- */
    const notifIds = ['notifBrowser', 'notifInApp', 'notifSound'];
    notifIds.forEach(id => {
      const el = document.getElementById(id);
      _on(el, 'change', () => {
        // Request browser notification permission if enabling
        if (id === 'notifBrowser' && el.checked && 'Notification' in window && Notification.permission === 'default') {
          Notification.requestPermission().then(perm => {
            if (perm !== 'granted') {
              el.checked = false;
              if (window.Toast) Toast.show('Izin notifikasi browser ditolak', 'warning');
            }
          });
        }
        _saveNotificationSettings();
        if (window.Toast) Toast.show('Pengaturan notifikasi diperbarui', 'success');
      });
    });

    /* --- Notification Deadline Checkboxes --- */
    const checkboxes = document.getElementById('notifCheckboxes');
    _on(checkboxes, 'change', () => {
      _saveNotificationSettings();
      if (window.Toast) Toast.show('Pengingat diperbarui', 'success');
    });

    /* --- Theme Selector --- */
    const themeSelector = document.getElementById('themeSelector');
    _on(themeSelector, 'click', (e) => {
      const btn = e.target.closest('.theme-option');
      if (!btn) return;
      const theme = btn.dataset.theme;
      themeSelector.querySelectorAll('.theme-option').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      // Apply theme
      if (window.DataStore && DataStore.updateSettings) {
        DataStore.updateSettings({ theme });
      }
      // Trigger theme change on document
      if (theme === 'dark') {
        document.documentElement.setAttribute('data-theme', 'dark');
      } else if (theme === 'light') {
        document.documentElement.setAttribute('data-theme', 'light');
      } else {
        // System
        const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        document.documentElement.setAttribute('data-theme', prefersDark ? 'dark' : 'light');
      }
      if (window.Toast) Toast.show(`Tema berubah ke ${theme === 'dark' ? 'Gelap' : theme === 'light' ? 'Terang' : 'Sistem'}`, 'success');
    });

    /* --- Export Data --- */
    const exportBtn = document.getElementById('exportDataBtn');
    _on(exportBtn, 'click', _exportCSV);

    /* --- Reset Data --- */
    const resetBtn = document.getElementById('resetDataBtn');
    _on(resetBtn, 'click', () => {
      if (!window.Modal) return;
      Modal.show({
        title: 'Reset Semua Data',
        content: `
          <div class="modal-confirm">
            <div class="modal-confirm__icon modal-confirm__icon--danger">
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
            </div>
            <h4>Apakah Anda yakin?</h4>
            <p>Semua data tagihan, pembayaran, dan pengaturan akan dihapus. Tindakan ini <strong>tidak dapat dibatalkan</strong>.</p>
            <div class="modal-confirm__actions">
              <button class="btn btn-ghost" data-action="close-modal">Batal</button>
              <button class="btn btn-danger" id="confirmResetBtn">Ya, Reset Semua</button>
            </div>
          </div>`,
        size: 'small',
        onReady: (modalEl) => {
          modalEl.querySelector('[data-action="close-modal"]').addEventListener('click', () => Modal.close());
          modalEl.querySelector('#confirmResetBtn').addEventListener('click', () => {
            if (window.DataStore && DataStore.clearAll) DataStore.clearAll();
            Modal.close();
            if (window.Toast) Toast.show('Semua data berhasil direset', 'success');
            // Reload the page
            setTimeout(() => {
              if (window.App && App.navigate) App.navigate('dashboard');
              else window.location.reload();
            }, 1500);
          });
        },
      });
    });

    /* --- Fade-in animation --- */
    document.querySelectorAll('.settings-page .fade-in').forEach(el => el.classList.add('visible'));
  };

  /** Save notification settings to DataStore */
  const _saveNotificationSettings = () => {
    const browser = document.getElementById('notifBrowser');
    const inApp = document.getElementById('notifInApp');
    const sound = document.getElementById('notifSound');
    const deadlines = {};
    document.querySelectorAll('#notifCheckboxes input[data-deadline]').forEach(cb => {
      deadlines[cb.dataset.deadline] = cb.checked;
    });

    if (window.DataStore && DataStore.updateSettings) {
      DataStore.updateSettings({
        notifications: {
          browser: browser ? browser.checked : true,
          inApp: inApp ? inApp.checked : true,
          sound: sound ? sound.checked : true,
          deadlines,
        },
      });
    }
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
