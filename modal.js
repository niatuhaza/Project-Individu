/**
 * ============================================================
 *  BayarWatt — Reusable Modal System
 *  Supports: alert, confirm, custom content
 *  Available as window.Modal
 * ============================================================
 */
;(function () {
  'use strict';

  /* ──────────────────────────────────────────────
   *  Constants & State
   * ────────────────────────────────────────────── */

  const ANIM_DURATION = 350; // ms

  /** Stack of open modal objects: { overlay, modal, prevFocus, opts } */
  const _stack = [];

  /** Whether base styles have been injected */
  let _stylesInjected = false;

  /* ──────────────────────────────────────────────
   *  CSS Injection
   * ────────────────────────────────────────────── */

  function injectStyles() {
    if (_stylesInjected) return;
    _stylesInjected = true;

    const css = `
/* ── BayarWatt Modal Styles ────────────────────── */
.bw-modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 9000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(0, 0, 0, 0.45);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  opacity: 0;
  transition: opacity ${ANIM_DURATION}ms ease;
}
.bw-modal-overlay.bw-active { opacity: 1; }

.bw-modal-container {
  position: relative;
  width: 100%;
  max-height: 90vh;
  overflow-y: auto;
  border-radius: 16px;
  background: var(--bg-card, #ffffff);
  border: 1px solid var(--border-color, rgba(0,0,0,.08));
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.2),
              0 0 0 1px rgba(255,255,255,.05) inset;
  transform: translateY(40px) scale(0.96);
  opacity: 0;
  transition: transform ${ANIM_DURATION}ms cubic-bezier(0.34, 1.56, 0.64, 1),
              opacity ${ANIM_DURATION}ms ease;
}
.bw-modal-overlay.bw-active .bw-modal-container {
  transform: translateY(0) scale(1);
  opacity: 1;
}

/* Sizes */
.bw-modal-sm { max-width: 380px; }
.bw-modal-md { max-width: 480px; }
.bw-modal-lg { max-width: 640px; }
.bw-modal-xl { max-width: 860px; }

/* Mobile: full-screen */
@media (max-width: 480px) {
  .bw-modal-container {
    max-width: 100% !important;
    max-height: 100vh;
    border-radius: 16px 16px 0 0;
    margin-top: auto;
  }
  .bw-modal-overlay {
    align-items: flex-end;
    padding: 0;
  }
}

/* Header */
.bw-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px 24px 0;
}
.bw-modal-title {
  font-family: 'Outfit', sans-serif;
  font-weight: 700;
  font-size: 1.15rem;
  color: var(--text-primary, #0F172A);
  margin: 0;
}
.bw-modal-close {
  background: none;
  border: none;
  cursor: pointer;
  padding: 6px;
  border-radius: 8px;
  color: var(--text-secondary, #64748B);
  transition: background .2s, color .2s;
  display: flex;
  align-items: center;
  justify-content: center;
}
.bw-modal-close:hover {
  background: var(--bg-hover, rgba(0,0,0,.06));
  color: var(--text-primary, #0F172A);
}

/* Body */
.bw-modal-body {
  padding: 20px 24px;
  color: var(--text-secondary, #64748B);
  font-family: 'Inter', sans-serif;
  font-size: 0.95rem;
  line-height: 1.6;
}

/* Icon area */
.bw-modal-icon-wrap {
  display: flex;
  justify-content: center;
  padding: 24px 24px 0;
}
.bw-modal-icon {
  width: 64px;
  height: 64px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
}
.bw-modal-icon svg {
  width: 32px;
  height: 32px;
}

/* Icon theme colors */
.bw-modal-icon.bw-icon-success {
  background: rgba(16, 185, 129, 0.12);
  color: #10B981;
}
.bw-modal-icon.bw-icon-warning {
  background: rgba(245, 158, 11, 0.12);
  color: #F59E0B;
}
.bw-modal-icon.bw-icon-error {
  background: rgba(239, 68, 68, 0.12);
  color: #EF4444;
}
.bw-modal-icon.bw-icon-info {
  background: rgba(6, 182, 212, 0.12);
  color: #06B6D4;
}

/* Icon animations */
@keyframes bw-icon-pop {
  0% { transform: scale(0); opacity: 0; }
  60% { transform: scale(1.15); }
  100% { transform: scale(1); opacity: 1; }
}
@keyframes bw-check-draw {
  to { stroke-dashoffset: 0; }
}
@keyframes bw-icon-shake {
  0%, 100% { transform: translateX(0); }
  20%, 60% { transform: translateX(-4px); }
  40%, 80% { transform: translateX(4px); }
}
.bw-modal-icon {
  animation: bw-icon-pop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
}
.bw-modal-icon.bw-icon-success svg .bw-check-path {
  stroke-dasharray: 30;
  stroke-dashoffset: 30;
  animation: bw-check-draw 0.4s ease 0.3s forwards;
}
.bw-modal-icon.bw-icon-error {
  animation: bw-icon-pop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) forwards,
             bw-icon-shake 0.5s ease 0.35s;
}

/* Footer / Buttons */
.bw-modal-footer {
  display: flex;
  gap: 10px;
  padding: 4px 24px 24px;
  justify-content: flex-end;
}
.bw-modal-btn {
  font-family: 'Inter', sans-serif;
  font-weight: 600;
  font-size: 0.9rem;
  padding: 10px 24px;
  border-radius: 10px;
  border: none;
  cursor: pointer;
  transition: background .2s, transform .15s, box-shadow .2s;
  outline: none;
}
.bw-modal-btn:focus-visible {
  box-shadow: 0 0 0 3px rgba(0,102,255,.35);
}
.bw-modal-btn:active { transform: scale(0.97); }

.bw-modal-btn-primary {
  background: var(--primary, #0066FF);
  color: #fff;
}
.bw-modal-btn-primary:hover {
  background: var(--primary-hover, #0052CC);
  box-shadow: 0 4px 16px rgba(0,102,255,.3);
}
.bw-modal-btn-secondary {
  background: var(--bg-secondary, #F1F5F9);
  color: var(--text-primary, #0F172A);
}
.bw-modal-btn-secondary:hover {
  background: var(--bg-hover, #E2E8F0);
}

/* Exit animation */
.bw-modal-overlay.bw-closing {
  opacity: 0;
}
.bw-modal-overlay.bw-closing .bw-modal-container {
  transform: translateY(20px) scale(0.96);
  opacity: 0;
}
`;
    const style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);
  }

  /* ──────────────────────────────────────────────
   *  SVG Icon Templates
   * ────────────────────────────────────────────── */

  const ICONS = {
    success: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="16" cy="16" r="13" opacity=".3"/>
      <path class="bw-check-path" d="M10 16.5 L14.5 21 L22 12"/>
    </svg>`,

    warning: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
      <path d="M16 4 L29 27 H3 Z" opacity=".3" fill="currentColor" stroke="none"/>
      <line x1="16" y1="13" x2="16" y2="19"/>
      <circle cx="16" cy="23" r="0.5" fill="currentColor"/>
    </svg>`,

    error: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="16" cy="16" r="13" opacity=".3"/>
      <line x1="12" y1="12" x2="20" y2="20"/>
      <line x1="20" y1="12" x2="12" y2="20"/>
    </svg>`,

    info: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="16" cy="16" r="13" opacity=".3"/>
      <line x1="16" y1="15" x2="16" y2="22"/>
      <circle cx="16" cy="10.5" r="0.5" fill="currentColor"/>
    </svg>`,

    close: `<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
      <line x1="4" y1="4" x2="14" y2="14"/><line x1="14" y1="4" x2="4" y2="14"/>
    </svg>`,
  };

  /* ──────────────────────────────────────────────
   *  Focus Trap
   * ────────────────────────────────────────────── */

  function trapFocus(container) {
    const focusable = container.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    function handler(e) {
      if (e.key !== 'Tab') return;
      if (focusable.length === 0) { e.preventDefault(); return; }
      if (e.shiftKey) {
        if (document.activeElement === first) { e.preventDefault(); last.focus(); }
      } else {
        if (document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }

    container.addEventListener('keydown', handler);
    // Focus first interactive element
    if (first) setTimeout(() => first.focus(), 50);

    return () => container.removeEventListener('keydown', handler);
  }

  /* ──────────────────────────────────────────────
   *  Core: Build & Show Modal
   * ────────────────────────────────────────────── */

  function buildModal(opts) {
    injectStyles();

    const {
      title = '',
      message = '',
      content = '',
      icon = '',
      confirmText = '',
      cancelText = '',
      size = 'md',
      closable = true,
      onConfirm,
      onCancel,
      onClose,
    } = opts;

    // Save previously focused element
    const prevFocus = document.activeElement;

    // ── Overlay ──
    const overlay = document.createElement('div');
    overlay.className = 'bw-modal-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    if (title) overlay.setAttribute('aria-label', title);

    // ── Modal container ──
    const modal = document.createElement('div');
    modal.className = `bw-modal-container bw-modal-${size}`;

    // ── Icon ──
    if (icon && ICONS[icon]) {
      const iconWrap = document.createElement('div');
      iconWrap.className = 'bw-modal-icon-wrap';
      const iconCircle = document.createElement('div');
      iconCircle.className = `bw-modal-icon bw-icon-${icon}`;
      iconCircle.innerHTML = ICONS[icon];
      iconWrap.appendChild(iconCircle);
      modal.appendChild(iconWrap);
    }

    // ── Header ──
    if (title || closable) {
      const header = document.createElement('div');
      header.className = 'bw-modal-header';
      if (title) {
        const h2 = document.createElement('h2');
        h2.className = 'bw-modal-title';
        h2.textContent = title;
        header.appendChild(h2);
      }
      if (closable) {
        const closeBtn = document.createElement('button');
        closeBtn.className = 'bw-modal-close';
        closeBtn.innerHTML = ICONS.close;
        closeBtn.setAttribute('aria-label', 'Tutup');
        closeBtn.addEventListener('click', () => closeModal(overlay, onClose || onCancel));
        header.appendChild(closeBtn);
      }
      modal.appendChild(header);
    }

    // ── Body ──
    const body = document.createElement('div');
    body.className = 'bw-modal-body';
    if (content) {
      body.innerHTML = content;
    } else if (message) {
      body.textContent = message;
    }
    modal.appendChild(body);

    // ── Footer (buttons) ──
    if (confirmText || cancelText) {
      const footer = document.createElement('div');
      footer.className = 'bw-modal-footer';

      if (cancelText) {
        const cancelBtn = document.createElement('button');
        cancelBtn.className = 'bw-modal-btn bw-modal-btn-secondary';
        cancelBtn.textContent = cancelText;
        cancelBtn.addEventListener('click', () => closeModal(overlay, onCancel));
        footer.appendChild(cancelBtn);
      }
      if (confirmText) {
        const confirmBtn = document.createElement('button');
        confirmBtn.className = 'bw-modal-btn bw-modal-btn-primary';
        confirmBtn.textContent = confirmText;
        confirmBtn.addEventListener('click', () => closeModal(overlay, onConfirm));
        footer.appendChild(confirmBtn);
      }
      modal.appendChild(footer);
    }

    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    // Trigger enter animation
    requestAnimationFrame(() => {
      overlay.classList.add('bw-active');
    });

    // ── Event listeners ──

    // Escape key
    function onKeyDown(e) {
      if (e.key === 'Escape' && closable) {
        e.stopPropagation();
        closeModal(overlay, onClose || onCancel);
      }
    }
    overlay.addEventListener('keydown', onKeyDown);

    // Click outside
    if (closable) {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeModal(overlay, onClose || onCancel);
      });
    }

    // Focus trap
    const removeTrap = trapFocus(modal);

    // Push to stack
    _stack.push({ overlay, modal, prevFocus, removeTrap, opts });

    // Prevent body scroll
    document.body.style.overflow = 'hidden';

    return overlay;
  }

  /* ──────────────────────────────────────────────
   *  Close a specific modal (or topmost)
   * ────────────────────────────────────────────── */

  function closeModal(overlayEl, callback) {
    // Find in stack
    const idx = overlayEl
      ? _stack.findIndex(s => s.overlay === overlayEl)
      : _stack.length - 1;

    if (idx === -1) return;

    const entry = _stack[idx];
    const { overlay, removeTrap, prevFocus } = entry;

    // Exit animation
    overlay.classList.remove('bw-active');
    overlay.classList.add('bw-closing');

    setTimeout(() => {
      overlay.remove();
      removeTrap();
      _stack.splice(idx, 1);

      // Restore focus
      if (prevFocus && prevFocus.focus) prevFocus.focus();

      // Restore scroll if no more modals
      if (_stack.length === 0) {
        document.body.style.overflow = '';
      }

      if (typeof callback === 'function') callback();
    }, ANIM_DURATION);
  }

  /* ──────────────────────────────────────────────
   *  Public API — window.Modal
   * ────────────────────────────────────────────── */

  window.Modal = {
    /**
     * Show an alert modal with a single confirm button.
     * @param {object} opts - { title, message, icon, confirmText }
     */
    alert(opts = {}) {
      return buildModal({
        size: 'sm',
        closable: true,
        confirmText: opts.confirmText || 'OK',
        ...opts,
      });
    },

    /**
     * Show a confirm modal with confirm + cancel buttons.
     * @param {object} opts - { title, message, icon, confirmText, cancelText, onConfirm, onCancel }
     */
    confirm(opts = {}) {
      return buildModal({
        size: 'sm',
        closable: true,
        confirmText: opts.confirmText || 'Konfirmasi',
        cancelText: opts.cancelText || 'Batal',
        ...opts,
      });
    },

    /**
     * Open a modal with custom HTML content.
     * @param {object} opts - { title, content, size, closable, onClose }
     */
    open(opts = {}) {
      return buildModal({
        size: opts.size || 'md',
        closable: opts.closable !== false,
        ...opts,
      });
    },

    /**
     * Close the topmost modal (or all modals).
     * @param {boolean} all - If true, close all stacked modals
     */
    close(all = false) {
      if (all) {
        while (_stack.length) closeModal(null);
      } else {
        closeModal(null);
      }
    },
  };
})();
