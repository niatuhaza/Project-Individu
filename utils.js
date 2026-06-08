/**
 * BayarWatt - Utility Functions
 * 
 * Core utility module providing formatting, date handling, deadline calculations,
 * animation helpers, and DOM utilities for the BayarWatt application.
 * 
 * All functions are exposed globally via window.Utils.
 */

(function () {
  'use strict';

  // ─── Indonesian Month Names ───────────────────────────────────────────────────

  const MONTH_NAMES = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  const MONTH_SHORT_NAMES = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
    'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
  ];

  const DAY_NAMES = [
    'Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'
  ];

  // ─── Currency Formatting ──────────────────────────────────────────────────────

  /**
   * Format a number to Indonesian Rupiah string.
   * 
   * @param {number} amount - The amount to format
   * @param {boolean} [showPrefix=true] - Whether to include 'Rp' prefix
   * @returns {string} Formatted Rupiah string, e.g. 'Rp 150.000'
   * 
   * @example
   * formatRupiah(150000)        // 'Rp 150.000'
   * formatRupiah(1500000)       // 'Rp 1.500.000'
   * formatRupiah(150000, false) // '150.000'
   */
  function formatRupiah(amount, showPrefix = true) {
    if (amount === null || amount === undefined || isNaN(amount)) return showPrefix ? 'Rp 0' : '0';

    const num = Math.round(Number(amount));
    const formatted = Math.abs(num)
      .toString()
      .replace(/\B(?=(\d{3})+(?!\d))/g, '.');

    const sign = num < 0 ? '-' : '';
    return showPrefix ? `${sign}Rp ${formatted}` : `${sign}${formatted}`;
  }

  // ─── Date Formatting ─────────────────────────────────────────────────────────

  /**
   * Format a date to Indonesian locale string.
   * 
   * @param {Date|string|number} date - The date to format
   * @param {'full'|'short'|'relative'|'month-year'} [format='full'] - Output format
   * @returns {string} Formatted date string
   * 
   * @example
   * formatDate(new Date(2026, 0, 20))              // '20 Januari 2026'
   * formatDate(new Date(2026, 0, 20), 'short')     // '20 Jan 2026'
   * formatDate(new Date(), 'relative')              // '3 hari lalu' or 'baru saja'
   * formatDate(new Date(2026, 5, 1), 'month-year') // 'Juni 2026'
   */
  function formatDate(date, format = 'full') {
    if (!date) return '-';

    const d = date instanceof Date ? date : new Date(date);
    if (isNaN(d.getTime())) return '-';

    switch (format) {
      case 'full':
        return `${d.getDate()} ${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;

      case 'short':
        return `${d.getDate()} ${MONTH_SHORT_NAMES[d.getMonth()]} ${d.getFullYear()}`;

      case 'month-year':
        return `${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;

      case 'day-month':
        return `${d.getDate()} ${MONTH_SHORT_NAMES[d.getMonth()]}`;

      case 'relative':
        return _getRelativeTime(d);

      default:
        return `${d.getDate()} ${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;
    }
  }

  /**
   * Get relative time string in Indonesian.
   * @private
   */
  function _getRelativeTime(date) {
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffSec = Math.floor(Math.abs(diffMs) / 1000);
    const diffMin = Math.floor(diffSec / 60);
    const diffHour = Math.floor(diffMin / 60);
    const diffDay = Math.floor(diffHour / 24);
    const diffWeek = Math.floor(diffDay / 7);
    const diffMonth = Math.floor(diffDay / 30);

    const isFuture = diffMs < 0;

    if (diffSec < 60) return 'baru saja';

    let text;
    if (diffMin < 60) {
      text = `${diffMin} menit`;
    } else if (diffHour < 24) {
      text = `${diffHour} jam`;
    } else if (diffDay < 7) {
      text = `${diffDay} hari`;
    } else if (diffWeek < 5) {
      text = `${diffWeek} minggu`;
    } else if (diffMonth < 12) {
      text = `${diffMonth} bulan`;
    } else {
      const years = Math.floor(diffDay / 365);
      text = `${years} tahun`;
    }

    return isFuture ? `dalam ${text}` : `${text} lalu`;
  }

  // ─── Deadline Calculations ────────────────────────────────────────────────────

  /**
   * Calculate the number of days until a target date.
   * Positive = future, negative = past.
   * 
   * @param {Date|string} targetDate - The target date
   * @returns {number} Days remaining (positive=future, negative=past)
   * 
   * @example
   * daysUntil(futureDate)  // 7
   * daysUntil(pastDate)    // -3
   */
  function daysUntil(targetDate) {
    if (!targetDate) return 0;

    const target = targetDate instanceof Date ? targetDate : new Date(targetDate);
    if (isNaN(target.getTime())) return 0;

    const now = new Date();
    // Normalize to start of day for accurate day counting
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const targetStart = new Date(target.getFullYear(), target.getMonth(), target.getDate());

    const diffMs = targetStart.getTime() - todayStart.getTime();
    return Math.round(diffMs / (1000 * 60 * 60 * 24));
  }

  /**
   * Get a deadline countdown label (H-notation used in Indonesia).
   * 
   * @param {number} daysRemaining - Days until deadline
   * @returns {string} Deadline label, e.g. 'H-7', 'H-0', 'H+3'
   * 
   * @example
   * getDeadlineLabel(7)   // 'H-7'
   * getDeadlineLabel(0)   // 'H-0'
   * getDeadlineLabel(-3)  // 'H+3'
   */
  function getDeadlineLabel(daysRemaining) {
    if (daysRemaining === 0) return 'H-0';
    if (daysRemaining > 0) return `H-${daysRemaining}`;
    return `H+${Math.abs(daysRemaining)}`;
  }

  /**
   * Get the severity level based on days remaining until deadline.
   * Used for color-coding and priority in the UI.
   * 
   * @param {number} daysRemaining - Days until deadline
   * @returns {'info'|'warning'|'urgent'|'danger'|'overdue'} Severity level
   * 
   * @example
   * getDeadlineSeverity(10)  // 'info'
   * getDeadlineSeverity(5)   // 'warning'
   * getDeadlineSeverity(2)   // 'urgent'
   * getDeadlineSeverity(0)   // 'danger'
   * getDeadlineSeverity(-1)  // 'overdue'
   */
  function getDeadlineSeverity(daysRemaining) {
    if (daysRemaining < 0) return 'overdue';
    if (daysRemaining === 0) return 'danger';
    if (daysRemaining <= 2) return 'urgent';
    if (daysRemaining <= 5) return 'warning';
    return 'info';
  }

  // ─── ID Generation ────────────────────────────────────────────────────────────

  /**
   * Generate a unique ID string with an optional prefix.
   * Uses a combination of timestamp and random characters.
   * 
   * @param {string} [prefix='id'] - Optional prefix for the ID
   * @returns {string} Unique ID, e.g. 'id_k7f3x9m2a1'
   */
  function generateId(prefix = 'id') {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 8);
    return `${prefix}_${timestamp}${random}`;
  }

  // ─── Function Utilities ───────────────────────────────────────────────────────

  /**
   * Create a debounced version of a function.
   * The function will only execute after `ms` milliseconds have passed
   * since the last invocation.
   * 
   * @param {Function} fn - Function to debounce
   * @param {number} ms - Debounce delay in milliseconds
   * @returns {Function} Debounced function with .cancel() method
   */
  function debounce(fn, ms = 300) {
    let timeoutId;

    const debounced = function (...args) {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => fn.apply(this, args), ms);
    };

    debounced.cancel = function () {
      clearTimeout(timeoutId);
    };

    return debounced;
  }

  /**
   * Create a throttled version of a function.
   * The function will execute at most once per `ms` milliseconds.
   * 
   * @param {Function} fn - Function to throttle
   * @param {number} ms - Throttle interval in milliseconds
   * @returns {Function} Throttled function
   */
  function throttle(fn, ms = 300) {
    let lastTime = 0;
    let timeoutId;

    return function (...args) {
      const now = Date.now();
      const remaining = ms - (now - lastTime);

      if (remaining <= 0) {
        clearTimeout(timeoutId);
        lastTime = now;
        fn.apply(this, args);
      } else if (!timeoutId) {
        timeoutId = setTimeout(() => {
          lastTime = Date.now();
          timeoutId = null;
          fn.apply(this, args);
        }, remaining);
      }
    };
  }

  // ─── Number Formatting ────────────────────────────────────────────────────────

  /**
   * Format a kWh value with Indonesian decimal formatting.
   * 
   * @param {number} value - kWh value
   * @param {number} [decimals=0] - Number of decimal places
   * @returns {string} Formatted kWh string, e.g. '350,5 kWh'
   * 
   * @example
   * formatKwh(350.5)    // '350,5 kWh'
   * formatKwh(1200)     // '1.200 kWh'
   * formatKwh(1200.75)  // '1.200,8 kWh'
   */
  function formatKwh(value, decimals) {
    if (value === null || value === undefined || isNaN(value)) return '0 kWh';

    const num = Number(value);
    // Auto-detect decimals: use 1 if there's a fractional part, 0 otherwise
    const dec = decimals !== undefined ? decimals : (num % 1 !== 0 ? 1 : 0);

    const fixed = num.toFixed(dec);
    const parts = fixed.split('.');
    const integerPart = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    const decimalPart = parts[1];

    if (decimalPart) {
      return `${integerPart},${decimalPart} kWh`;
    }
    return `${integerPart} kWh`;
  }

  // ─── Month Helpers ────────────────────────────────────────────────────────────

  /**
   * Get the full Indonesian month name for a given month index.
   * 
   * @param {number} monthIndex - Zero-based month index (0=Januari, 11=Desember)
   * @returns {string} Full month name in Indonesian
   */
  function getMonthName(monthIndex) {
    return MONTH_NAMES[monthIndex] || '';
  }

  /**
   * Get the abbreviated Indonesian month name for a given month index.
   * 
   * @param {number} monthIndex - Zero-based month index (0=Jan, 11=Des)
   * @returns {string} Abbreviated month name in Indonesian
   */
  function getMonthShortName(monthIndex) {
    return MONTH_SHORT_NAMES[monthIndex] || '';
  }

  /**
   * Get the Indonesian day name for a given day index.
   * 
   * @param {number} dayIndex - Zero-based day index (0=Minggu, 6=Sabtu)
   * @returns {string} Day name in Indonesian
   */
  function getDayName(dayIndex) {
    return DAY_NAMES[dayIndex] || '';
  }

  // ─── Animation ────────────────────────────────────────────────────────────────

  /**
   * Animate a counter from 0 (or current value) to a target value.
   * Uses requestAnimationFrame for smooth 60fps animation with easing.
   * 
   * @param {HTMLElement} element - The DOM element to update
   * @param {number} target - Target value to animate to
   * @param {number} [duration=1500] - Animation duration in milliseconds
   * @param {Function} [formatter] - Optional formatting function for display
   * @returns {void}
   * 
   * @example
   * animateCounter(el, 1500000, 1200, formatRupiah);
   * animateCounter(el, 350, 800, (v) => formatKwh(v));
   */
  function animateCounter(element, target, duration = 1500, formatter) {
    if (!element) return;

    const start = 0;
    const startTime = performance.now();
    const format = formatter || ((v) => Math.round(v).toLocaleString('id-ID'));

    // Ease-out cubic for natural deceleration
    function easeOutCubic(t) {
      return 1 - Math.pow(1 - t, 3);
    }

    function update(currentTime) {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const easedProgress = easeOutCubic(progress);
      const currentValue = start + (target - start) * easedProgress;

      element.textContent = format(currentValue);

      if (progress < 1) {
        requestAnimationFrame(update);
      }
    }

    requestAnimationFrame(update);
  }

  // ─── DOM Helpers ──────────────────────────────────────────────────────────────

  /**
   * Create a DOM element with optional class names and inner HTML.
   * 
   * @param {string} tag - HTML tag name (e.g., 'div', 'span', 'button')
   * @param {string} [className] - CSS class(es) to apply
   * @param {string} [innerHTML] - Inner HTML content
   * @param {Object} [attributes] - Additional attributes to set
   * @returns {HTMLElement} The created element
   * 
   * @example
   * createElement('div', 'card card--primary', '<h2>Title</h2>');
   * createElement('button', 'btn', 'Click me', { 'data-id': '123' });
   */
  function createElement(tag, className, innerHTML, attributes) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (innerHTML) el.innerHTML = innerHTML;
    if (attributes) {
      Object.entries(attributes).forEach(([key, value]) => {
        el.setAttribute(key, value);
      });
    }
    return el;
  }

  /**
   * Safely query a single element, with optional context.
   * 
   * @param {string} selector - CSS selector
   * @param {HTMLElement} [context=document] - Context element
   * @returns {HTMLElement|null}
   */
  function $(selector, context) {
    return (context || document).querySelector(selector);
  }

  /**
   * Safely query all matching elements, returns a real array.
   * 
   * @param {string} selector - CSS selector
   * @param {HTMLElement} [context=document] - Context element
   * @returns {HTMLElement[]}
   */
  function $$(selector, context) {
    return Array.from((context || document).querySelectorAll(selector));
  }

  // ─── Misc Utilities ───────────────────────────────────────────────────────────

  /**
   * Clamp a number between min and max.
   * 
   * @param {number} value - The value to clamp
   * @param {number} min - Minimum bound
   * @param {number} max - Maximum bound
   * @returns {number}
   */
  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  /**
   * Generate a random number between min and max (inclusive).
   * 
   * @param {number} min
   * @param {number} max
   * @returns {number}
   */
  function randomBetween(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  /**
   * Deep clone an object using structured clone (with JSON fallback).
   * 
   * @param {*} obj - Object to clone
   * @returns {*} Cloned object
   */
  function deepClone(obj) {
    if (typeof structuredClone === 'function') {
      return structuredClone(obj);
    }
    return JSON.parse(JSON.stringify(obj));
  }

  /**
   * Sleep for a given duration (use with async/await).
   * 
   * @param {number} ms - Duration in milliseconds
   * @returns {Promise<void>}
   */
  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Safely parse JSON with a fallback value.
   * 
   * @param {string} jsonString - JSON string to parse
   * @param {*} fallback - Fallback value if parsing fails
   * @returns {*}
   */
  function safeJsonParse(jsonString, fallback = null) {
    try {
      return JSON.parse(jsonString);
    } catch {
      return fallback;
    }
  }

  /**
   * Format a percentage value.
   * 
   * @param {number} value - The percentage value
   * @param {number} [decimals=1] - Decimal places
   * @returns {string} e.g. '12,5%'
   */
  function formatPercent(value, decimals = 1) {
    if (value === null || value === undefined || isNaN(value)) return '0%';
    return Number(value).toFixed(decimals).replace('.', ',') + '%';
  }

  // ─── Export ───────────────────────────────────────────────────────────────────

  window.Utils = {
    // Currency
    formatRupiah,

    // Date
    formatDate,
    getMonthName,
    getMonthShortName,
    getDayName,

    // Deadline
    daysUntil,
    getDeadlineLabel,
    getDeadlineSeverity,

    // ID
    generateId,

    // Functions
    debounce,
    throttle,

    // Formatting
    formatKwh,
    formatPercent,

    // Animation
    animateCounter,

    // DOM
    createElement,
    $,
    $$,

    // Misc
    clamp,
    randomBetween,
    deepClone,
    sleep,
    safeJsonParse,

    // Constants
    MONTH_NAMES,
    MONTH_SHORT_NAMES,
    DAY_NAMES,
  };

})();
