/**
 * ============================================================
 *  BayarWatt — Toast Notification System
 *  Types: success, warning, error, info
 *  Available as window.Toast
 * ============================================================
 */
;(function () {
  'use strict';

  /* ──────────────────────────────────────────────
   *  Configuration
   * ────────────────────────────────────────────── */

  const MAX_TOASTS = 5;           // Max visible toasts
  const DEFAULT_DURATION = 4000;  // Default auto-dismiss (ms)
  const ANIM_IN_MS = 400;        // Slide-in duration
  const ANIM_OUT_MS = 300;        // Slide-out duration
  const GAP = 10;                 // Gap between stacked toasts

  /* ──────────────────────────────────────────────
   *  State
   * ────────────────────────────────────────────── */

  let _container = null;
  let _stylesInjected = false;

  /**
   * Each active toast: {
   *   el, timerId, startTime, remaining, duration, isPaused, progressBar
   * }
   */
  const _toasts = [];

  /* ──────────────────────────────────────────────
   *  SVG Icons (inline)
   * ────────────────────────────────────────────── */

  const ICONS = {
    success: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none">
      <circle cx="10" cy="10" r="9" stroke="currentColor" stroke-width="1.5" opacity=".35"/>
      <path d="M6.5 10.5 L9 13 L14 7.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,

    warning: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none">
      <path d="M10 2.5 L18.5 17 H1.5 Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" opacity=".35"/>
      <line x1="10" y1="8" x2="10" y2="12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <circle cx="10" cy="14.5" r="0.8" fill="currentColor"/>
    </svg>`,

    error: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none">
      <circle cx="10" cy="10" r="9" stroke="currentColor" stroke-width="1.5" opacity=".35"/>
      <line x1="7" y1="7" x2="13" y2="13" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <line x1="13" y1="7" x2="7" y2="13" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    </svg>`,

    info: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none">
      <circle cx="10" cy="10" r="9" stroke="currentColor" stroke-width="1.5" opacity=".35"/>
      <line x1="10" y1="9" x2="10" y2="14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <circle cx="10" cy="6.5" r="0.8" fill="currentColor"/>
    </svg>`,

    close: `<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
      <line x1="3" y1="3" x2="11" y2="11"/><line x1="11" y1="3" x2="3" y2="11"/>
    </svg>`,
  };

  /* ──────────────────────────────────────────────
   *  Theme Colors
   * ────────────────────────────────────────────── */

  const THEME = {
    success: { bg: 'rgba(16,185,129,.12)', border: '#10B981', color: '#10B981', progressBg: '#10B981' },
    warning: { bg: 'rgba(245,158,11,.12)', border: '#F59E0B', color: '#F59E0B', progressBg: '#F59E0B' },
    error:   { bg: 'rgba(239,68,68,.12)',  border: '#EF4444', color: '#EF4444', progressBg: '#EF4444' },
    info:    { bg: 'rgba(6,182,212,.12)',   border: '#06B6D4', color: '#06B6D4', progressBg: '#06B6D4' },
  };

  /* ──────────────────────────────────────────────
   *  CSS Injection
   * ────────────────────────────────────────────── */

  function injectStyles() {
    if (_stylesInjected) return;
    _stylesInjected = true;

    const css = `
/* ── BayarWatt Toast Styles ────────────────────── */
.bw-toast-container {
  position: fixed;
  bottom: 20px;
  right: 20px;
  z-index: 11000;
  display: flex;
  flex-direction: column-reverse;
  gap: ${GAP}px;
  pointer-events: none;
  max-width: 400px;
  width: calc(100% - 40px);
}

@media (max-width: 480px) {
  .bw-toast-container {
    right: 12px;
    bottom: 12px;
    max-width: calc(100% - 24px);
    width: calc(100% - 24px);
  }
}

.bw-toast {
  pointer-events: auto;
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 14px 16px;
  border-radius: 12px;
  position: relative;
  overflow: hidden;
  background: var(--bg-card, #ffffff);
  border: 1px solid var(--border-color, rgba(0,0,0,.08));
  box-shadow: 0 8px 32px rgba(0,0,0,.12), 0 2px 8px rgba(0,0,0,.06);
  font-family: 'Inter', sans-serif;
  font-size: 0.9rem;
  line-height: 1.5;
  color: var(--text-primary, #0F172A);

  /* Slide-in from right */
  transform: translateX(120%);
  opacity: 0;
  transition: transform ${ANIM_IN_MS}ms cubic-bezier(0.34, 1.56, 0.64, 1),
              opacity ${ANIM_IN_MS}ms ease;
}
.bw-toast.bw-visible {
  transform: translateX(0);
  opacity: 1;
}
.bw-toast.bw-exit {
  transform: translateX(120%);
  opacity: 0;
  transition: transform ${ANIM_OUT_MS}ms ease-in,
              opacity ${ANIM_OUT_MS}ms ease-in;
}

/* Toast icon */
.bw-toast-icon {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  margin-top: 1px;
}

/* Toast content */
.bw-toast-content {
  flex: 1;
  min-width: 0;
}
.bw-toast-message {
  word-break: break-word;
}

/* Toast action button */
.bw-toast-action {
  background: none;
  border: none;
  cursor: pointer;
  font-family: 'Inter', sans-serif;
  font-weight: 600;
  font-size: 0.85rem;
  padding: 4px 10px;
  border-radius: 6px;
  margin-top: 6px;
  transition: background .2s;
}
.bw-toast-action:hover {
  filter: brightness(1.15);
}

/* Close button */
.bw-toast-close {
  flex-shrink: 0;
  background: none;
  border: none;
  cursor: pointer;
  padding: 4px;
  border-radius: 6px;
  color: var(--text-secondary, #94A3B8);
  transition: background .2s, color .2s;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-top: 1px;
}
.bw-toast-close:hover {
  background: var(--bg-hover, rgba(0,0,0,.06));
  color: var(--text-primary, #0F172A);
}

/* Progress bar */
.bw-toast-progress {
  position: absolute;
  bottom: 0;
  left: 0;
  height: 3px;
  border-radius: 0 0 12px 12px;
  width: 100%;
  transform-origin: left;
  transition: none;
}
.bw-toast-progress.bw-animating {
  transition: transform linear;
}
`;
    const style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);
  }

  /* ──────────────────────────────────────────────
   *  Container
   * ────────────────────────────────────────────── */

  function ensureContainer() {
    if (_container && document.body.contains(_container)) return _container;
    _container = document.createElement('div');
    _container.className = 'bw-toast-container';
    _container.setAttribute('aria-live', 'polite');
    _container.setAttribute('aria-relevant', 'additions');
    document.body.appendChild(_container);
    return _container;
  }

  /* ──────────────────────────────────────────────
   *  Core: Show Toast
   * ────────────────────────────────────────────── */

  function showToast(opts = {}) {
    injectStyles();
    const container = ensureContainer();

    const {
      message = '',
      type = 'info',
      duration = DEFAULT_DURATION,
      action,
    } = opts;

    const theme = THEME[type] || THEME.info;

    // ── Evict oldest if at max ──
    while (_toasts.length >= MAX_TOASTS) {
      dismissToast(_toasts[0], true);
    }

    // ── Build DOM ──
    const el = document.createElement('div');
    el.className = 'bw-toast';
    el.style.borderLeftColor = theme.border;
    el.style.borderLeft = `3px solid ${theme.border}`;

    // Icon
    const iconWrap = document.createElement('div');
    iconWrap.className = 'bw-toast-icon';
    iconWrap.style.background = theme.bg;
    iconWrap.style.color = theme.color;
    iconWrap.innerHTML = ICONS[type] || ICONS.info;
    el.appendChild(iconWrap);

    // Content
    const contentWrap = document.createElement('div');
    contentWrap.className = 'bw-toast-content';

    const msgEl = document.createElement('div');
    msgEl.className = 'bw-toast-message';
    msgEl.textContent = message;
    contentWrap.appendChild(msgEl);

    // Optional action button
    if (action && action.text) {
      const actionBtn = document.createElement('button');
      actionBtn.className = 'bw-toast-action';
      actionBtn.textContent = action.text;
      actionBtn.style.color = theme.color;
      actionBtn.style.background = theme.bg;
      actionBtn.addEventListener('click', () => {
        if (typeof action.onClick === 'function') action.onClick();
        dismissToast(toast);
      });
      contentWrap.appendChild(actionBtn);
    }
    el.appendChild(contentWrap);

    // Close button
    const closeBtn = document.createElement('button');
    closeBtn.className = 'bw-toast-close';
    closeBtn.innerHTML = ICONS.close;
    closeBtn.setAttribute('aria-label', 'Tutup');
    closeBtn.addEventListener('click', () => dismissToast(toast));
    el.appendChild(closeBtn);

    // Progress bar
    let progressBar = null;
    if (duration > 0) {
      progressBar = document.createElement('div');
      progressBar.className = 'bw-toast-progress';
      progressBar.style.background = theme.progressBg;
      progressBar.style.opacity = '0.4';
      el.appendChild(progressBar);
    }

    container.appendChild(el);

    // Toast state object
    const toast = {
      el,
      progressBar,
      duration,
      remaining: duration,
      startTime: 0,
      timerId: null,
      isPaused: false,
      animFrameId: null,
    };

    _toasts.push(toast);

    // ── Trigger enter animation ──
    requestAnimationFrame(() => {
      el.classList.add('bw-visible');
    });

    // ── Auto-dismiss with progress ──
    if (duration > 0) {
      startTimer(toast);
    }

    // ── Hover: pause timer ──
    el.addEventListener('mouseenter', () => pauseTimer(toast));
    el.addEventListener('mouseleave', () => resumeTimer(toast));

    return toast;
  }

  /* ──────────────────────────────────────────────
   *  Timer & Progress Management
   * ────────────────────────────────────────────── */

  function startTimer(toast) {
    toast.startTime = Date.now();
    toast.isPaused = false;

    // Animate progress bar via CSS transition
    if (toast.progressBar) {
      // Reset scale
      toast.progressBar.style.transform = 'scaleX(1)';
      // Force reflow so transition triggers
      toast.progressBar.offsetWidth; // eslint-disable-line
      toast.progressBar.classList.add('bw-animating');
      toast.progressBar.style.transitionDuration = toast.remaining + 'ms';
      toast.progressBar.style.transform = 'scaleX(0)';
    }

    toast.timerId = setTimeout(() => {
      dismissToast(toast);
    }, toast.remaining);
  }

  function pauseTimer(toast) {
    if (toast.isPaused || toast.duration === 0) return;
    toast.isPaused = true;
    clearTimeout(toast.timerId);

    // Calculate remaining
    const elapsed = Date.now() - toast.startTime;
    toast.remaining = Math.max(toast.remaining - elapsed, 0);

    // Pause progress bar
    if (toast.progressBar) {
      const currentScale = toast.remaining / toast.duration;
      toast.progressBar.classList.remove('bw-animating');
      toast.progressBar.style.transform = `scaleX(${currentScale})`;
    }
  }

  function resumeTimer(toast) {
    if (!toast.isPaused || toast.duration === 0) return;
    startTimer(toast);
  }

  /* ──────────────────────────────────────────────
   *  Dismiss Toast
   * ────────────────────────────────────────────── */

  function dismissToast(toast, instant = false) {
    if (!toast || !toast.el) return;

    clearTimeout(toast.timerId);
    cancelAnimationFrame(toast.animFrameId);

    // Remove from array
    const idx = _toasts.indexOf(toast);
    if (idx !== -1) _toasts.splice(idx, 1);

    if (instant) {
      toast.el.remove();
      return;
    }

    // Exit animation
    toast.el.classList.remove('bw-visible');
    toast.el.classList.add('bw-exit');

    setTimeout(() => {
      toast.el.remove();
    }, ANIM_OUT_MS);
  }

  /* ──────────────────────────────────────────────
   *  Public API — window.Toast
   * ────────────────────────────────────────────── */

  window.Toast = {
    /**
     * Show a toast notification.
     * @param {object} opts - { message, type, duration, action }
     */
    show(opts) {
      return showToast(opts);
    },

    /** Shorthand: success toast */
    success(message, opts = {}) {
      return showToast({ ...opts, message, type: 'success' });
    },

    /** Shorthand: warning toast */
    warning(message, opts = {}) {
      return showToast({ ...opts, message, type: 'warning' });
    },

    /** Shorthand: error toast */
    error(message, opts = {}) {
      return showToast({ ...opts, message, type: 'error' });
    },

    /** Shorthand: info toast */
    info(message, opts = {}) {
      return showToast({ ...opts, message, type: 'info' });
    },

    /** Dismiss all active toasts */
    clear() {
      while (_toasts.length) {
        dismissToast(_toasts[0], true);
      }
    },
  };
})();
