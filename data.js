/**
 * BayarWatt - Data Store
 * 
 * Mock data system with localStorage persistence. Provides PLN tariff data,
 * demo personas, realistic bill generation (12 months per ID Pelanggan),
 * and a comprehensive API for querying/mutating application state.
 * 
 * All methods are exposed globally via window.DataStore.
 */

(function () {
  'use strict';

  // ─── Constants ────────────────────────────────────────────────────────────────

  const STORAGE_KEY = 'bayarwatt_data';
  const VERSION = '1.0.0';

  // ─── PLN Tariff Data (2024/2025 Reference Rates) ──────────────────────────────

  const TARIFFS = {
    'R-1/900VA': {
      name: 'R-1 / 900 VA',
      code: 'R-1/900VA',
      category: 'Rumah Tangga',
      daya: 900,
      ratePerKwh: 1352,
      minUsage: 50,
      maxUsage: 180,
      abonemen: 20000,
    },
    'R-1/1300VA': {
      name: 'R-1 / 1.300 VA',
      code: 'R-1/1300VA',
      category: 'Rumah Tangga',
      daya: 1300,
      ratePerKwh: 1444,
      minUsage: 100,
      maxUsage: 350,
      abonemen: 26000,
    },
    'R-1/2200VA': {
      name: 'R-1 / 2.200 VA',
      code: 'R-1/2200VA',
      category: 'Rumah Tangga',
      daya: 2200,
      ratePerKwh: 1444,
      minUsage: 200,
      maxUsage: 550,
      abonemen: 40000,
    },
    'R-2/3500-5500VA': {
      name: 'R-2 / 3.500 - 5.500 VA',
      code: 'R-2/3500-5500VA',
      category: 'Rumah Tangga',
      daya: 3500,
      ratePerKwh: 1699,
      minUsage: 300,
      maxUsage: 800,
      abonemen: 52000,
    },
    'R-3/6600VA+': {
      name: 'R-3 / 6.600 VA ke atas',
      code: 'R-3/6600VA+',
      category: 'Rumah Tangga',
      daya: 6600,
      ratePerKwh: 1699,
      minUsage: 500,
      maxUsage: 1500,
      abonemen: 67000,
    },
    'B-2/6600-200kVA': {
      name: 'B-2 / 6.600 VA - 200 kVA',
      code: 'B-2/6600-200kVA',
      category: 'Bisnis',
      daya: 6600,
      ratePerKwh: 1444,
      minUsage: 500,
      maxUsage: 1200,
      abonemen: 67000,
    },
  };

  // ─── Persona Definitions ──────────────────────────────────────────────────────

  const PERSONAS = [
    {
      id: 'persona_budi',
      name: 'Budi Santoso',
      email: 'budi.santoso@email.com',
      phone: '0812-3456-7890',
      avatar: null, // Will use initials
      role: 'Karyawan Swasta',
      description: 'Rumah tangga',
      address: 'Jl. Merpati No. 12, Kelurahan Menteng, Jakarta Pusat',
      customers: [
        {
          customerId: '5412-3456-7890',
          tariffCode: 'R-1/1300VA',
          label: 'Rumah Utama',
          avgKwh: 250,
          meterBaseStart: 45230,
          address: 'Jl. Merpati No. 12, Menteng, Jakarta Pusat',
        },
      ],
    },
    {
      id: 'persona_sari',
      name: 'Ibu Sari Rahayu',
      email: 'sari.rahayu@email.com',
      phone: '0813-6789-0123',
      avatar: null,
      role: 'Ibu Rumah Tangga',
      description: 'Ibu rumah tangga',
      address: 'Jl. Kenanga Raya No. 45, Pondok Indah, Jakarta Selatan',
      customers: [
        {
          customerId: '5412-6789-0123',
          tariffCode: 'R-1/2200VA',
          label: 'Rumah Keluarga',
          avgKwh: 400,
          meterBaseStart: 72580,
          address: 'Jl. Kenanga Raya No. 45, Pondok Indah, Jakarta Selatan',
        },
      ],
    },
    {
      id: 'persona_hendra',
      name: 'Pak Hendra Wijaya',
      email: 'hendra.wijaya@email.com',
      phone: '0857-1111-2222',
      avatar: null,
      role: 'Pemilik Kos',
      description: 'Pemilik kos',
      address: 'Jl. Sudirman No. 88, Setiabudi, Jakarta Selatan',
      customers: [
        {
          customerId: '5412-1111-2222',
          tariffCode: 'B-2/6600-200kVA',
          label: 'Kos Blok A',
          avgKwh: 800,
          meterBaseStart: 124300,
          address: 'Jl. Sudirman No. 88A, Setiabudi, Jakarta Selatan',
        },
        {
          customerId: '5412-3333-4444',
          tariffCode: 'B-2/6600-200kVA',
          label: 'Kos Blok B',
          avgKwh: 800,
          meterBaseStart: 98750,
          address: 'Jl. Sudirman No. 88B, Setiabudi, Jakarta Selatan',
        },
        {
          customerId: '5412-5555-6666',
          tariffCode: 'B-2/6600-200kVA',
          label: 'Kos Blok C',
          avgKwh: 800,
          meterBaseStart: 156200,
          address: 'Jl. Sudirman No. 88C, Setiabudi, Jakarta Selatan',
        },
      ],
    },
  ];

  // Seasonal multipliers per month index (0=Jan, 11=Dec)
  // Higher usage in dry/hot months (Sep-Nov), lower in rainy season (Dec-Feb)
  const SEASONAL_MULTIPLIERS = [
    0.90, // Jan - rainy, cooler
    0.88, // Feb - rainy, cooler
    0.92, // Mar - transition
    0.95, // Apr - warming up
    0.98, // May - dry season starts
    1.00, // Jun - dry
    1.02, // Jul - dry, hot
    1.05, // Aug - dry, hot
    1.10, // Sep - peak heat
    1.08, // Oct - peak heat
    1.04, // Nov - transition
    0.93, // Dec - rainy, holiday
  ];

  // Payment methods available
  const PAYMENT_METHODS = [
    'Transfer Bank BCA',
    'Transfer Bank Mandiri',
    'Transfer Bank BNI',
    'Transfer Bank BRI',
    'GoPay',
    'OVO',
    'DANA',
    'ShopeePay',
    'Tokopedia',
    'Alfamart',
    'Indomaret',
    'Kantor Pos',
  ];

  // ─── Internal State ──────────────────────────────────────────────────────────

  let _state = {
    version: VERSION,
    currentPersonaId: null,
    personas: [],
    bills: [],
    notifications: [],
    settings: {
      theme: 'auto',
      language: 'id',
      currency: 'IDR',
      notifications: true,
      browserNotifications: false,
      reminderDays: [7, 3, 1, 0],
      autoPayEnabled: false,
    },
    generatedAt: null,
  };

  // ─── Data Generation ──────────────────────────────────────────────────────────

  /**
   * Generate all mock data from scratch.
   * Creates 12 months of bills per customer ID with realistic usage patterns.
   * @private
   */
  function _generate() {
    const now = new Date();
    const bills = [];
    const notifications = [];

    // Deep clone personas to avoid mutating the template
    const personas = JSON.parse(JSON.stringify(PERSONAS));

    personas.forEach(persona => {
      persona.customers.forEach(customer => {
        const tariff = TARIFFS[customer.tariffCode];
        if (!tariff) return;

        let meterReading = customer.meterBaseStart;

        // Generate 12 months of bills, ending at current month
        for (let i = 11; i >= 0; i--) {
          const billDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
          const billMonth = billDate.getMonth();
          const billYear = billDate.getFullYear();

          // Calculate kWh usage with seasonal variation + random noise
          const seasonalMultiplier = SEASONAL_MULTIPLIERS[billMonth];
          const randomVariation = 0.85 + Math.random() * 0.30; // ±15% random
          const baseUsage = customer.avgKwh;
          let kwhUsage = Math.round(baseUsage * seasonalMultiplier * randomVariation);

          // Clamp to reasonable bounds
          kwhUsage = Math.max(
            Math.round(tariff.minUsage * 0.8),
            Math.min(kwhUsage, Math.round(tariff.maxUsage * 1.2))
          );

          const meterStart = meterReading;
          meterReading += kwhUsage;
          const meterEnd = meterReading;

          // Calculate cost components
          const bebanListrik = tariff.abonemen;
          const pemakaian = kwhUsage * tariff.ratePerKwh;
          const subtotal = bebanListrik + pemakaian;
          const ppn = Math.round(subtotal * 0.11); // PPN 11%
          const ppjRate = 0.03 + Math.random() * 0.05; // PPJ varies 3-8%
          const ppj = Math.round(subtotal * ppjRate);
          const rawTotal = subtotal + ppn + ppj;
          const materai = rawTotal > 250000 ? 10000 : 0;
          const totalAmount = rawTotal + materai;

          // Due date is the 20th of each bill month
          const dueDate = new Date(billYear, billMonth, 20);

          // Determine payment status
          let status, paidDate, paymentMethod;

          if (i === 0) {
            // Current month: always unpaid
            status = 'belum_bayar';
            paidDate = null;
            paymentMethod = null;
          } else if (i === 2 || i === 4) {
            // 2 and 4 months ago: overdue (late payment simulation)
            status = 'terlambat';
            // Paid late (a few days after due date)
            const lateDays = 3 + Math.floor(Math.random() * 10);
            paidDate = new Date(dueDate);
            paidDate.setDate(paidDate.getDate() + lateDays);
            paidDate = paidDate.toISOString();
            paymentMethod = PAYMENT_METHODS[Math.floor(Math.random() * PAYMENT_METHODS.length)];
          } else {
            // Normal paid bills
            status = 'lunas';
            // Paid a few days before due date
            const earlyDays = 1 + Math.floor(Math.random() * 10);
            paidDate = new Date(dueDate);
            paidDate.setDate(paidDate.getDate() - earlyDays);
            paidDate = paidDate.toISOString();
            paymentMethod = PAYMENT_METHODS[Math.floor(Math.random() * PAYMENT_METHODS.length)];
          }

          const billId = _generateBillId(customer.customerId, billYear, billMonth);

          bills.push({
            id: billId,
            customerId: customer.customerId,
            customerName: persona.name,
            personaId: persona.id,
            customerLabel: customer.label,
            tariffType: tariff.name,
            tariffCode: customer.tariffCode,
            tariffRate: tariff.ratePerKwh,
            period: {
              month: billMonth,
              year: billYear,
              label: `${Utils.getMonthName(billMonth)} ${billYear}`,
            },
            meterStart,
            meterEnd,
            kwhUsage,
            components: {
              bebanListrik,
              pemakaian,
              ppn,
              ppj,
              ppjRate: Math.round(ppjRate * 100 * 10) / 10, // e.g., 5.2
              materai,
            },
            totalAmount,
            dueDate: dueDate.toISOString(),
            status,
            paidDate,
            paymentMethod,
            address: customer.address,
            createdAt: new Date(billYear, billMonth, 1).toISOString(),
          });
        }
      });
    });

    // Sort bills by date (newest first)
    bills.sort((a, b) => new Date(b.dueDate) - new Date(a.dueDate));

    // Generate initial notifications for current unpaid bills
    const unpaidBills = bills.filter(b => b.status === 'belum_bayar');
    unpaidBills.forEach(bill => {
      const daysLeft = Utils.daysUntil(bill.dueDate);
      const severity = Utils.getDeadlineSeverity(daysLeft);
      const label = Utils.getDeadlineLabel(daysLeft);

      notifications.push({
        id: Utils.generateId('notif'),
        type: 'deadline',
        severity,
        title: `Tagihan Jatuh Tempo ${label}`,
        message: `Tagihan listrik ${bill.customerLabel || ''} (${bill.customerId}) sebesar ${Utils.formatRupiah(bill.totalAmount)} jatuh tempo ${Utils.formatDate(bill.dueDate)}.`,
        billId: bill.id,
        customerId: bill.customerId,
        read: false,
        createdAt: new Date().toISOString(),
      });
    });

    // Add a welcome notification
    notifications.unshift({
      id: Utils.generateId('notif'),
      type: 'system',
      severity: 'info',
      title: 'Selamat datang di BayarWatt!',
      message: 'Kelola tagihan listrik PLN Anda dengan mudah dan cepat. Aktifkan notifikasi untuk pengingat jatuh tempo otomatis.',
      billId: null,
      customerId: null,
      read: false,
      createdAt: new Date().toISOString(),
    });

    // Add a tip notification
    notifications.push({
      id: Utils.generateId('notif'),
      type: 'tip',
      severity: 'info',
      title: 'Tips Hemat Listrik',
      message: 'Matikan peralatan elektronik saat tidak digunakan dan gunakan lampu LED untuk menghemat hingga 30% biaya listrik bulanan Anda.',
      billId: null,
      customerId: null,
      read: true,
      createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    });

    _state = {
      version: VERSION,
      currentPersonaId: personas[0].id, // Default to Budi
      personas,
      bills,
      notifications,
      settings: {
        theme: 'auto',
        language: 'id',
        currency: 'IDR',
        notifications: true,
        browserNotifications: false,
        reminderDays: [7, 3, 1, 0],
        autoPayEnabled: false,
      },
      generatedAt: new Date().toISOString(),
    };

    _save();
    return _state;
  }

  /**
   * Generate a deterministic bill ID from customer ID and period.
   * @private
   */
  function _generateBillId(customerId, year, month) {
    const cleanId = customerId.replace(/-/g, '');
    const monthStr = String(month + 1).padStart(2, '0');
    return `bill_${cleanId}_${year}${monthStr}`;
  }

  // ─── Persistence ──────────────────────────────────────────────────────────────

  /**
   * Save current state to localStorage.
   * @private
   */
  function _save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(_state));
    } catch (e) {
      console.warn('[DataStore] Failed to save to localStorage:', e.message);
    }
  }

  /**
   * Load state from localStorage.
   * @private
   * @returns {boolean} True if loaded successfully
   */
  function _load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;

      const data = JSON.parse(raw);
      if (!data || data.version !== VERSION) return false;

      _state = data;
      return true;
    } catch (e) {
      console.warn('[DataStore] Failed to load from localStorage:', e.message);
      return false;
    }
  }

  // ─── Public API ───────────────────────────────────────────────────────────────

  /**
   * Initialize the data store. Loads from localStorage or generates fresh data.
   */
  function init() {
    const loaded = _load();
    if (!loaded) {
      console.log('[DataStore] No saved data found, generating fresh mock data...');
      _generate();
    } else {
      console.log('[DataStore] Loaded data from localStorage.');
    }
    return _state;
  }

  /**
   * Get the currently active persona.
   * @returns {Object} Current persona object
   */
  function getCurrentUser() {
    return _state.personas.find(p => p.id === _state.currentPersonaId) || _state.personas[0];
  }

  /**
   * Switch the active persona.
   * @param {string} personaId - The persona ID to switch to
   * @returns {Object} The new active persona
   */
  function setCurrentUser(personaId) {
    const persona = _state.personas.find(p => p.id === personaId);
    if (!persona) {
      console.warn(`[DataStore] Persona not found: ${personaId}`);
      return getCurrentUser();
    }
    _state.currentPersonaId = personaId;
    _save();

    // Emit custom event for UI updates
    window.dispatchEvent(new CustomEvent('datastore:userchange', { detail: persona }));
    return persona;
  }

  /**
   * Get all available personas.
   * @returns {Object[]} Array of persona objects
   */
  function getPersonas() {
    return _state.personas;
  }

  /**
   * Get all tariff definitions.
   * @returns {Object} Tariff definitions map
   */
  function getTariffs() {
    return { ...TARIFFS };
  }

  /**
   * Get bills with optional filtering.
   * 
   * @param {Object} [filters] - Optional filters
   * @param {string} [filters.status] - Filter by status ('lunas', 'belum_bayar', 'terlambat')
   * @param {string} [filters.customerId] - Filter by customer ID
   * @param {string} [filters.personaId] - Filter by persona ID
   * @param {Object} [filters.period] - Filter by period {month, year}
   * @param {string} [filters.sort] - Sort order ('newest' or 'oldest')
   * @param {number} [filters.limit] - Limit number of results
   * @returns {Object[]} Filtered bill array
   */
  function getBills(filters = {}) {
    let results = [..._state.bills];

    // Default: show current persona's bills
    if (!filters.customerId && !filters.personaId) {
      const user = getCurrentUser();
      const customerIds = user.customers.map(c => c.customerId);
      results = results.filter(b => customerIds.includes(b.customerId));
    }

    if (filters.status) {
      results = results.filter(b => b.status === filters.status);
    }

    if (filters.customerId) {
      results = results.filter(b => b.customerId === filters.customerId);
    }

    if (filters.personaId) {
      results = results.filter(b => b.personaId === filters.personaId);
    }

    if (filters.period) {
      if (filters.period.month !== undefined) {
        results = results.filter(b => b.period.month === filters.period.month);
      }
      if (filters.period.year !== undefined) {
        results = results.filter(b => b.period.year === filters.period.year);
      }
    }

    // Sort
    const sortDir = filters.sort === 'oldest' ? 1 : -1;
    results.sort((a, b) => sortDir * (new Date(b.dueDate) - new Date(a.dueDate)));

    if (filters.limit) {
      results = results.slice(0, filters.limit);
    }

    return results;
  }

  /**
   * Get all bills across all personas (admin view).
   * @returns {Object[]}
   */
  function getAllBills() {
    return [..._state.bills];
  }

  /**
   * Get a single bill by its ID.
   * @param {string} billId - The bill ID
   * @returns {Object|null}
   */
  function getBillById(billId) {
    return _state.bills.find(b => b.id === billId) || null;
  }

  /**
   * Get the current unpaid bill for the active persona.
   * Returns the bill with the nearest future due date.
   * @returns {Object|null}
   */
  function getCurrentBill() {
    const user = getCurrentUser();
    const customerIds = user.customers.map(c => c.customerId);
    const unpaid = _state.bills
      .filter(b => customerIds.includes(b.customerId) && b.status === 'belum_bayar')
      .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));

    return unpaid[0] || null;
  }

  /**
   * Get all unpaid bills for the active persona.
   * @returns {Object[]}
   */
  function getUnpaidBills() {
    const user = getCurrentUser();
    const customerIds = user.customers.map(c => c.customerId);
    return _state.bills.filter(
      b => customerIds.includes(b.customerId) && b.status === 'belum_bayar'
    );
  }

  /**
   * Mark a bill as paid.
   * 
   * @param {string} billId - The bill ID
   * @param {string} method - Payment method description
   * @returns {Object} Updated bill object
   */
  function payBill(billId, method) {
    const bill = _state.bills.find(b => b.id === billId);
    if (!bill) {
      throw new Error(`Tagihan tidak ditemukan: ${billId}`);
    }
    if (bill.status === 'lunas') {
      throw new Error('Tagihan sudah lunas.');
    }

    const now = new Date();
    const dueDate = new Date(bill.dueDate);

    bill.status = now > dueDate ? 'terlambat' : 'lunas';
    bill.paidDate = now.toISOString();
    bill.paymentMethod = method || 'Transfer Bank';

    // Add payment notification
    const notification = {
      id: Utils.generateId('notif'),
      type: 'payment',
      severity: 'info',
      title: 'Pembayaran Berhasil',
      message: `Tagihan ${bill.period.label} (${bill.customerId}) sebesar ${Utils.formatRupiah(bill.totalAmount)} telah dibayar via ${bill.paymentMethod}.`,
      billId: bill.id,
      customerId: bill.customerId,
      read: false,
      createdAt: now.toISOString(),
    };
    _state.notifications.unshift(notification);

    _save();

    // Emit events
    window.dispatchEvent(new CustomEvent('datastore:billpaid', { detail: bill }));
    window.dispatchEvent(new CustomEvent('datastore:notification', { detail: notification }));

    return bill;
  }

  /**
   * Get payment history (paid bills) for the active persona, sorted by paid date.
   * @param {number} [limit] - Optional limit
   * @returns {Object[]}
   */
  function getPaymentHistory(limit) {
    const user = getCurrentUser();
    const customerIds = user.customers.map(c => c.customerId);
    const paid = _state.bills
      .filter(b => customerIds.includes(b.customerId) && (b.status === 'lunas' || b.status === 'terlambat') && b.paidDate)
      .sort((a, b) => new Date(b.paidDate) - new Date(a.paidDate));

    return limit ? paid.slice(0, limit) : paid;
  }

  /**
   * Get kWh usage statistics for the active persona over the last N months.
   * 
   * @param {number} [months=6] - Number of months to include
   * @param {string} [customerId] - Optional specific customer ID
   * @returns {Object} { data: Array<{month, year, label, kwhUsage}>, avg, min, max, total, trend }
   */
  function getUsageStats(months = 6, customerId) {
    const user = getCurrentUser();
    const customerIds = customerId ? [customerId] : user.customers.map(c => c.customerId);

    const relevantBills = _state.bills
      .filter(b => customerIds.includes(b.customerId))
      .sort((a, b) => {
        if (a.period.year !== b.period.year) return a.period.year - b.period.year;
        return a.period.month - b.period.month;
      })
      .slice(-months);

    if (relevantBills.length === 0) {
      return { data: [], avg: 0, min: 0, max: 0, total: 0, trend: 0 };
    }

    // If multiple customer IDs, aggregate by period
    const periodMap = new Map();
    relevantBills.forEach(bill => {
      const key = `${bill.period.year}-${bill.period.month}`;
      if (!periodMap.has(key)) {
        periodMap.set(key, {
          month: bill.period.month,
          year: bill.period.year,
          label: bill.period.label,
          kwhUsage: 0,
        });
      }
      periodMap.get(key).kwhUsage += bill.kwhUsage;
    });

    const data = Array.from(periodMap.values()).sort((a, b) => {
      if (a.year !== b.year) return a.year - b.year;
      return a.month - b.month;
    });

    const usageValues = data.map(d => d.kwhUsage);
    const total = usageValues.reduce((sum, v) => sum + v, 0);
    const avg = Math.round(total / usageValues.length);
    const min = Math.min(...usageValues);
    const max = Math.max(...usageValues);

    // Trend: compare last month vs previous month
    let trend = 0;
    if (usageValues.length >= 2) {
      const last = usageValues[usageValues.length - 1];
      const prev = usageValues[usageValues.length - 2];
      trend = prev > 0 ? Math.round(((last - prev) / prev) * 100) : 0;
    }

    return { data, avg, min, max, total, trend };
  }

  /**
   * Get cost statistics for the active persona over the last N months.
   * 
   * @param {number} [months=6] - Number of months to include
   * @param {string} [customerId] - Optional specific customer ID
   * @returns {Object} { data: Array<{month, year, label, amount}>, avg, min, max, total, trend }
   */
  function getCostStats(months = 6, customerId) {
    const user = getCurrentUser();
    const customerIds = customerId ? [customerId] : user.customers.map(c => c.customerId);

    const relevantBills = _state.bills
      .filter(b => customerIds.includes(b.customerId))
      .sort((a, b) => {
        if (a.period.year !== b.period.year) return a.period.year - b.period.year;
        return a.period.month - b.period.month;
      })
      .slice(-months);

    if (relevantBills.length === 0) {
      return { data: [], avg: 0, min: 0, max: 0, total: 0, trend: 0 };
    }

    // Aggregate by period
    const periodMap = new Map();
    relevantBills.forEach(bill => {
      const key = `${bill.period.year}-${bill.period.month}`;
      if (!periodMap.has(key)) {
        periodMap.set(key, {
          month: bill.period.month,
          year: bill.period.year,
          label: bill.period.label,
          amount: 0,
        });
      }
      periodMap.get(key).amount += bill.totalAmount;
    });

    const data = Array.from(periodMap.values()).sort((a, b) => {
      if (a.year !== b.year) return a.year - b.year;
      return a.month - b.month;
    });

    const amounts = data.map(d => d.amount);
    const total = amounts.reduce((sum, v) => sum + v, 0);
    const avg = Math.round(total / amounts.length);
    const min = Math.min(...amounts);
    const max = Math.max(...amounts);

    let trend = 0;
    if (amounts.length >= 2) {
      const last = amounts[amounts.length - 1];
      const prev = amounts[amounts.length - 2];
      trend = prev > 0 ? Math.round(((last - prev) / prev) * 100) : 0;
    }

    return { data, avg, min, max, total, trend };
  }

  // ─── Notification Management ──────────────────────────────────────────────────

  /**
   * Get all notifications, optionally filtered by persona.
   * @returns {Object[]}
   */
  function getNotifications() {
    const user = getCurrentUser();
    const customerIds = user.customers.map(c => c.customerId);

    return _state.notifications.filter(
      n => !n.customerId || customerIds.includes(n.customerId)
    );
  }

  /**
   * Add a new notification to the store.
   * @param {Object} notif - Notification object
   * @returns {Object} The added notification
   */
  function addNotification(notif) {
    const notification = {
      id: notif.id || Utils.generateId('notif'),
      type: notif.type || 'system',
      severity: notif.severity || 'info',
      title: notif.title || '',
      message: notif.message || '',
      billId: notif.billId || null,
      customerId: notif.customerId || null,
      read: false,
      createdAt: new Date().toISOString(),
    };

    _state.notifications.unshift(notification);
    _save();

    window.dispatchEvent(new CustomEvent('datastore:notification', { detail: notification }));
    return notification;
  }

  /**
   * Mark a notification as read.
   * @param {string} notifId - Notification ID
   */
  function markNotificationRead(notifId) {
    const notif = _state.notifications.find(n => n.id === notifId);
    if (notif) {
      notif.read = true;
      _save();
      window.dispatchEvent(new CustomEvent('datastore:notificationread', { detail: notif }));
    }
  }

  /**
   * Mark all notifications as read.
   */
  function markAllNotificationsRead() {
    const user = getCurrentUser();
    const customerIds = user.customers.map(c => c.customerId);

    _state.notifications.forEach(n => {
      if (!n.customerId || customerIds.includes(n.customerId)) {
        n.read = true;
      }
    });
    _save();
    window.dispatchEvent(new CustomEvent('datastore:notificationread', { detail: null }));
  }

  // ─── Settings ─────────────────────────────────────────────────────────────────

  /**
   * Get current user settings.
   * @returns {Object}
   */
  function getSettings() {
    return { ..._state.settings };
  }

  /**
   * Update user settings (partial update).
   * @param {Object} updates - Settings to update
   * @returns {Object} Updated settings
   */
  function updateSettings(updates) {
    _state.settings = { ..._state.settings, ...updates };
    _save();

    window.dispatchEvent(new CustomEvent('datastore:settingschange', { detail: _state.settings }));
    return _state.settings;
  }

  // ─── Reset ────────────────────────────────────────────────────────────────────

  /**
   * Clear all data and regenerate.
   */
  function clearAll() {
    localStorage.removeItem(STORAGE_KEY);
    _generate();
    console.log('[DataStore] All data cleared and regenerated.');
    window.dispatchEvent(new CustomEvent('datastore:reset'));
  }

  // ─── Summary / Dashboard Helpers ──────────────────────────────────────────────

  /**
   * Get a dashboard summary for the current user.
   * @returns {Object}
   */
  function getDashboardSummary() {
    const user = getCurrentUser();
    const customerIds = user.customers.map(c => c.customerId);
    const userBills = _state.bills.filter(b => customerIds.includes(b.customerId));

    const unpaid = userBills.filter(b => b.status === 'belum_bayar');
    const overdue = userBills.filter(b => {
      if (b.status !== 'belum_bayar') return false;
      return Utils.daysUntil(b.dueDate) < 0;
    });
    const totalUnpaid = unpaid.reduce((sum, b) => sum + b.totalAmount, 0);

    const currentBill = getCurrentBill();
    const daysLeft = currentBill ? Utils.daysUntil(currentBill.dueDate) : null;

    const usageStats = getUsageStats(6);
    const costStats = getCostStats(6);

    const notifications = getNotifications().filter(n => !n.read);

    return {
      user,
      currentBill,
      daysLeft,
      totalUnpaid,
      unpaidCount: unpaid.length,
      overdueCount: overdue.length,
      usageStats,
      costStats,
      unreadNotifications: notifications.length,
      customerCount: user.customers.length,
    };
  }

  // ─── Export ───────────────────────────────────────────────────────────────────

  window.DataStore = {
    // Lifecycle
    init,
    clearAll,

    // Personas
    getCurrentUser,
    setCurrentUser,
    getPersonas,

    // Tariffs
    getTariffs,

    // Bills
    getBills,
    getAllBills,
    getBillById,
    getCurrentBill,
    getUnpaidBills,
    payBill,
    getPaymentHistory,

    // Statistics
    getUsageStats,
    getCostStats,
    getDashboardSummary,

    // Notifications
    getNotifications,
    addNotification,
    markNotificationRead,
    markAllNotificationsRead,

    // Settings
    getSettings,
    updateSettings,

    // Internal (exposed for debugging)
    _save,
    _generate,
    _state: () => _state,

    // Constants
    TARIFFS,
    PERSONAS,
    PAYMENT_METHODS,
  };

})();
