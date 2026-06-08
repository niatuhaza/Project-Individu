/**
 * ============================================================
 *  BayarWatt — Lightweight Canvas Charting Library
 *  Supports: Line, Bar, Donut charts
 *  Available as window.Chart
 * ============================================================
 */
;(function () {
  'use strict';

  /* ──────────────────────────────────────────────
   *  Registry & Helpers
   * ────────────────────────────────────────────── */

  /** Active chart instances keyed by canvasId */
  const _instances = {};

  /** Shared tooltip element */
  let _tooltip = null;

  /**
   * Read a CSS custom property from :root.
   * Falls back to the provided default value.
   */
  function cssVar(name, fallback) {
    const val = getComputedStyle(document.documentElement)
      .getPropertyValue(name)
      .trim();
    return val || fallback;
  }

  /** Hex (#RRGGBB) → { r, g, b } */
  function hexToRgb(hex) {
    hex = hex.replace('#', '');
    if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
    return {
      r: parseInt(hex.substring(0, 2), 16),
      g: parseInt(hex.substring(2, 4), 16),
      b: parseInt(hex.substring(4, 6), 16),
    };
  }

  /** Easing: ease-out cubic */
  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  /** Easing: ease-in-out quad */
  function easeInOutQuad(t) {
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }

  /** Format large numbers with compact notation */
  function compactNumber(v) {
    if (Math.abs(v) >= 1e9) return (v / 1e9).toFixed(1) + 'M';
    if (Math.abs(v) >= 1e6) return (v / 1e6).toFixed(1) + 'Jt';
    if (Math.abs(v) >= 1e3) return (v / 1e3).toFixed(1) + 'Rb';
    return String(v);
  }

  /** Compute nice rounded tick values */
  function niceScale(minVal, maxVal, maxTicks = 6) {
    if (minVal === maxVal) {
      minVal = minVal === 0 ? 0 : minVal * 0.9;
      maxVal = maxVal === 0 ? 10 : maxVal * 1.1;
    }
    const range = maxVal - minVal;
    const roughStep = range / (maxTicks - 1);
    const mag = Math.pow(10, Math.floor(Math.log10(roughStep)));
    const residual = roughStep / mag;
    let niceStep;
    if (residual <= 1.5) niceStep = 1 * mag;
    else if (residual <= 3) niceStep = 2 * mag;
    else if (residual <= 7) niceStep = 5 * mag;
    else niceStep = 10 * mag;

    const niceMin = Math.floor(minVal / niceStep) * niceStep;
    const niceMax = Math.ceil(maxVal / niceStep) * niceStep;
    const ticks = [];
    for (let v = niceMin; v <= niceMax + niceStep * 0.5; v += niceStep) {
      ticks.push(parseFloat(v.toFixed(10)));
    }
    return { min: niceMin, max: niceMax, ticks };
  }

  /* ──────────────────────────────────────────────
   *  Tooltip Management
   * ────────────────────────────────────────────── */

  function ensureTooltip() {
    if (_tooltip) return _tooltip;
    _tooltip = document.createElement('div');
    _tooltip.className = 'bw-chart-tooltip';
    Object.assign(_tooltip.style, {
      position: 'fixed',
      pointerEvents: 'none',
      zIndex: '10000',
      padding: '8px 14px',
      borderRadius: '8px',
      fontSize: '13px',
      fontFamily: "'Inter', sans-serif",
      fontWeight: '500',
      lineHeight: '1.5',
      opacity: '0',
      transition: 'opacity .15s ease, transform .15s ease',
      transform: 'translateY(4px)',
      maxWidth: '260px',
      whiteSpace: 'nowrap',
      boxShadow: '0 4px 20px rgba(0,0,0,.25)',
    });
    document.body.appendChild(_tooltip);
    return _tooltip;
  }

  function showTooltip(html, x, y) {
    const tip = ensureTooltip();
    // Theme-aware styling
    tip.style.background = cssVar('--bg-card', '#ffffff');
    tip.style.color = cssVar('--text-primary', '#0F172A');
    tip.style.border = `1px solid ${cssVar('--border-color', 'rgba(0,0,0,.08)')}`;
    tip.innerHTML = html;
    tip.style.opacity = '1';
    tip.style.transform = 'translateY(0)';

    // Position avoiding edge overflow
    const rect = tip.getBoundingClientRect();
    const pad = 12;
    let left = x + pad;
    let top = y - pad - 10;
    if (left + rect.width + pad > window.innerWidth) left = x - rect.width - pad;
    if (top < pad) top = y + pad + 10;
    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
  }

  function hideTooltip() {
    if (!_tooltip) return;
    _tooltip.style.opacity = '0';
    _tooltip.style.transform = 'translateY(4px)';
  }

  /* ──────────────────────────────────────────────
   *  Base Chart Class
   * ────────────────────────────────────────────── */

  class BaseChart {
    constructor(canvasId, options) {
      this.canvasId = canvasId;
      this.options = options;
      this.canvas = document.getElementById(canvasId);
      if (!this.canvas) throw new Error(`[Chart] Canvas #${canvasId} not found`);
      this.ctx = this.canvas.getContext('2d');
      this.animProgress = 0;
      this.animId = null;

      // Sizing
      this._resize();

      // Responsive: observe container resize
      this._resizeObserver = new ResizeObserver(() => this._resize());
      this._resizeObserver.observe(this.canvas.parentElement || this.canvas);

      // Mouse handlers
      this._onMouseMove = this._onMouseMove.bind(this);
      this._onMouseLeave = this._onMouseLeave.bind(this);
      this.canvas.addEventListener('mousemove', this._onMouseMove);
      this.canvas.addEventListener('mouseleave', this._onMouseLeave);

      // Register instance
      _instances[canvasId] = this;
    }

    /** Resize canvas for devicePixelRatio */
    _resize() {
      const parent = this.canvas.parentElement || this.canvas;
      const rect = parent.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;

      // Use parent width but respect canvas height attribute or default
      const w = rect.width || 400;
      const h = this.canvas.getAttribute('height')
        ? parseInt(this.canvas.getAttribute('height'), 10)
        : rect.height || 300;

      this.width = w;
      this.height = h;
      this.dpr = dpr;

      this.canvas.width = w * dpr;
      this.canvas.height = h * dpr;
      this.canvas.style.width = w + 'px';
      this.canvas.style.height = h + 'px';
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Redraw (skip if in initial animation)
      if (this.animProgress >= 1) this.draw(1);
    }

    /** Start animation */
    animate(duration = 800) {
      const start = performance.now();
      const step = (now) => {
        const elapsed = now - start;
        this.animProgress = Math.min(elapsed / duration, 1);
        const eased = easeOutCubic(this.animProgress);
        this.draw(eased);
        if (this.animProgress < 1) {
          this.animId = requestAnimationFrame(step);
        }
      };
      this.animId = requestAnimationFrame(step);
    }

    /** Override in subclass */
    draw(/* progress */) {}
    _onMouseMove(/* e */) {}
    _onMouseLeave() { hideTooltip(); }

    /** Cleanup */
    destroy() {
      if (this.animId) cancelAnimationFrame(this.animId);
      if (this._resizeObserver) this._resizeObserver.disconnect();
      this.canvas.removeEventListener('mousemove', this._onMouseMove);
      this.canvas.removeEventListener('mouseleave', this._onMouseLeave);
      delete _instances[this.canvasId];
    }
  }

  /* ──────────────────────────────────────────────
   *  LINE CHART
   * ────────────────────────────────────────────── */

  class LineChart extends BaseChart {
    constructor(canvasId, opts) {
      super(canvasId, opts);
      this._computeLayout();

      // Pre-calculate scale
      let allVals = [];
      (opts.datasets || []).forEach(ds => {
        ds.data.forEach(v => allVals.push(v));
      });
      const minV = Math.min(0, ...allVals);
      const maxV = Math.max(...allVals);
      this.scale = niceScale(minV, maxV);

      if (opts.animate !== false) {
        this.animate(1000);
      } else {
        this.animProgress = 1;
        this.draw(1);
      }
    }

    _computeLayout() {
      const fontSize = 12;
      this.padding = {
        top: 20,
        right: 24,
        bottom: 40,
        left: 60,
      };
      this.plotW = this.width - this.padding.left - this.padding.right;
      this.plotH = this.height - this.padding.top - this.padding.bottom;
      this.fontSize = fontSize;
    }

    _resize() {
      super._resize();
      this._computeLayout();
    }

    /** Map value → Y pixel */
    _yPx(v) {
      const ratio = (v - this.scale.min) / (this.scale.max - this.scale.min);
      return this.padding.top + this.plotH - ratio * this.plotH;
    }

    /** Map index → X pixel */
    _xPx(i) {
      const labels = this.options.labels || [];
      const n = labels.length;
      if (n <= 1) return this.padding.left + this.plotW / 2;
      return this.padding.left + (i / (n - 1)) * this.plotW;
    }

    draw(progress) {
      const ctx = this.ctx;
      const opts = this.options;
      const labels = opts.labels || [];
      const datasets = opts.datasets || [];

      ctx.clearRect(0, 0, this.width, this.height);

      const textColor = cssVar('--text-secondary', '#64748B');
      const gridColor = cssVar('--border-color', 'rgba(100,116,139,.15)');

      // ── Grid & Y-axis labels ──
      ctx.save();
      ctx.font = `${this.fontSize - 1}px 'JetBrains Mono', monospace`;
      ctx.fillStyle = textColor;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';

      this.scale.ticks.forEach(tick => {
        const y = this._yPx(tick);
        // Grid line
        ctx.beginPath();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = gridColor;
        ctx.lineWidth = 1;
        ctx.moveTo(this.padding.left, y);
        ctx.lineTo(this.padding.left + this.plotW, y);
        ctx.stroke();
        ctx.setLineDash([]);
        // Label
        const formatter = opts.formatter || compactNumber;
        ctx.fillText(formatter(tick), this.padding.left - 10, y);
      });

      // Y-axis label
      if (opts.yAxisLabel) {
        ctx.save();
        ctx.translate(14, this.padding.top + this.plotH / 2);
        ctx.rotate(-Math.PI / 2);
        ctx.textAlign = 'center';
        ctx.font = `500 ${this.fontSize}px 'Inter', sans-serif`;
        ctx.fillStyle = textColor;
        ctx.fillText(opts.yAxisLabel, 0, 0);
        ctx.restore();
      }

      // ── X-axis labels ──
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = `${this.fontSize - 1}px 'Inter', sans-serif`;
      labels.forEach((lbl, i) => {
        ctx.fillStyle = textColor;
        ctx.fillText(lbl, this._xPx(i), this.padding.top + this.plotH + 12);
      });
      ctx.restore();

      // ── Datasets ──
      datasets.forEach(ds => {
        const data = ds.data || [];
        const color = ds.color || '#0066FF';
        const n = data.length;
        if (n === 0) return;

        // Build control points for smooth bezier
        const points = data.map((v, i) => ({
          x: this._xPx(i),
          y: this._yPx(v),
        }));

        // Animated clip: reveal from left
        ctx.save();
        const clipX = this.padding.left + this.plotW * progress;
        ctx.beginPath();
        ctx.rect(0, 0, clipX, this.height);
        ctx.clip();

        // Draw fill gradient
        if (ds.fill) {
          const rgb = hexToRgb(color);
          const grad = ctx.createLinearGradient(0, this.padding.top, 0, this.padding.top + this.plotH);
          grad.addColorStop(0, `rgba(${rgb.r},${rgb.g},${rgb.b},0.25)`);
          grad.addColorStop(1, `rgba(${rgb.r},${rgb.g},${rgb.b},0.02)`);

          ctx.beginPath();
          ctx.moveTo(points[0].x, this._yPx(this.scale.min));
          this._drawSmoothPath(ctx, points);
          ctx.lineTo(points[n - 1].x, this._yPx(this.scale.min));
          ctx.closePath();
          ctx.fillStyle = grad;
          ctx.fill();
        }

        // Draw line
        ctx.beginPath();
        this._drawSmoothPath(ctx, points);
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.stroke();

        // Dots
        points.forEach(pt => {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
          ctx.fillStyle = cssVar('--bg-card', '#fff');
          ctx.fill();
          ctx.strokeStyle = color;
          ctx.lineWidth = 2;
          ctx.stroke();
        });

        ctx.restore();
      });
    }

    /** Draw smooth bezier path through points (moveTo first, then curves) */
    _drawSmoothPath(ctx, pts) {
      if (pts.length < 2) {
        if (pts.length === 1) { ctx.moveTo(pts[0].x, pts[0].y); ctx.lineTo(pts[0].x, pts[0].y); }
        return;
      }
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[Math.max(i - 1, 0)];
        const p1 = pts[i];
        const p2 = pts[i + 1];
        const p3 = pts[Math.min(i + 2, pts.length - 1)];

        const tension = 0.3;
        const cp1x = p1.x + (p2.x - p0.x) * tension;
        const cp1y = p1.y + (p2.y - p0.y) * tension;
        const cp2x = p2.x - (p3.x - p1.x) * tension;
        const cp2y = p2.y - (p3.y - p1.y) * tension;

        ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2.x, p2.y);
      }
    }

    _onMouseMove(e) {
      const rect = this.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const labels = this.options.labels || [];
      const datasets = this.options.datasets || [];

      // Find nearest data point
      let best = null;
      let bestDist = Infinity;
      datasets.forEach((ds, di) => {
        (ds.data || []).forEach((v, i) => {
          const px = this._xPx(i);
          const py = this._yPx(v);
          const d = Math.hypot(mx - px, my - py);
          if (d < bestDist && d < 30) {
            bestDist = d;
            best = { di, i, v, px, py };
          }
        });
      });

      if (best) {
        const ds = datasets[best.di];
        const formatter = this.options.formatter || compactNumber;
        const html = `
          <div style="font-weight:600;margin-bottom:2px;color:${ds.color || '#0066FF'}">${ds.label || ''}</div>
          <div>${labels[best.i] || ''}: <strong style="font-family:'JetBrains Mono',monospace">${formatter(best.v)}</strong></div>
        `;
        showTooltip(html, e.clientX, e.clientY);
        // Highlight dot
        this.draw(this.animProgress);
        const ctx = this.ctx;
        ctx.beginPath();
        ctx.arc(best.px, best.py, 7, 0, Math.PI * 2);
        ctx.fillStyle = ds.color || '#0066FF';
        ctx.globalAlpha = 0.2;
        ctx.fill();
        ctx.globalAlpha = 1;
      } else {
        hideTooltip();
      }
    }
  }

  /* ──────────────────────────────────────────────
   *  BAR CHART
   * ────────────────────────────────────────────── */

  class BarChart extends BaseChart {
    constructor(canvasId, opts) {
      super(canvasId, opts);
      this._computeLayout();

      let allVals = [];
      (opts.datasets || []).forEach(ds => ds.data.forEach(v => allVals.push(v)));
      this.scale = niceScale(0, Math.max(...allVals));

      this._hoveredBar = null;

      if (opts.animate !== false) {
        this.animate(900);
      } else {
        this.animProgress = 1;
        this.draw(1);
      }
    }

    _computeLayout() {
      this.padding = { top: 20, right: 24, bottom: 40, left: 70 };
      this.plotW = this.width - this.padding.left - this.padding.right;
      this.plotH = this.height - this.padding.top - this.padding.bottom;
      this.fontSize = 12;
    }

    _resize() {
      super._resize();
      this._computeLayout();
    }

    _yPx(v) {
      const ratio = (v - this.scale.min) / (this.scale.max - this.scale.min);
      return this.padding.top + this.plotH - ratio * this.plotH;
    }

    draw(progress) {
      const ctx = this.ctx;
      const opts = this.options;
      const labels = opts.labels || [];
      const datasets = opts.datasets || [];
      const formatter = opts.formatter || compactNumber;

      ctx.clearRect(0, 0, this.width, this.height);

      const textColor = cssVar('--text-secondary', '#64748B');
      const gridColor = cssVar('--border-color', 'rgba(100,116,139,.15)');

      // ── Grid & Y-axis ──
      ctx.save();
      ctx.font = `${this.fontSize - 1}px 'JetBrains Mono', monospace`;
      ctx.fillStyle = textColor;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';

      this.scale.ticks.forEach(tick => {
        const y = this._yPx(tick);
        ctx.beginPath();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = gridColor;
        ctx.lineWidth = 1;
        ctx.moveTo(this.padding.left, y);
        ctx.lineTo(this.padding.left + this.plotW, y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillText(formatter(tick), this.padding.left - 10, y);
      });

      if (opts.yAxisLabel) {
        ctx.save();
        ctx.translate(14, this.padding.top + this.plotH / 2);
        ctx.rotate(-Math.PI / 2);
        ctx.textAlign = 'center';
        ctx.font = `500 ${this.fontSize}px 'Inter', sans-serif`;
        ctx.fillStyle = textColor;
        ctx.fillText(opts.yAxisLabel, 0, 0);
        ctx.restore();
      }
      ctx.restore();

      // ── Bars ──
      const numGroups = labels.length;
      const numDs = datasets.length;
      const groupWidth = this.plotW / numGroups;
      const barPadding = groupWidth * 0.2;
      const totalBarArea = groupWidth - barPadding;
      const barWidth = totalBarArea / numDs;
      const cornerRadius = Math.min(barWidth / 3, 6);

      // Store bar rects for hit testing
      this._barRects = [];

      datasets.forEach((ds, di) => {
        const data = ds.data || [];
        data.forEach((v, i) => {
          const barH = ((v - this.scale.min) / (this.scale.max - this.scale.min)) * this.plotH * progress;
          const x = this.padding.left + i * groupWidth + barPadding / 2 + di * barWidth;
          const y = this.padding.top + this.plotH - barH;

          // Determine color: hovered?
          const isHovered = this._hoveredBar && this._hoveredBar.di === di && this._hoveredBar.i === i;
          const color = isHovered ? (ds.hoverColor || ds.color || '#3D8BFF') : (ds.color || '#0066FF');

          // Draw rounded-top bar
          ctx.beginPath();
          this._roundedTopRect(ctx, x, y, barWidth - 2, barH, cornerRadius);
          ctx.fillStyle = color;
          ctx.fill();

          // Store rect
          this._barRects.push({ x, y, w: barWidth - 2, h: barH, di, i, v });
        });
      });

      // ── X-axis labels ──
      ctx.save();
      ctx.font = `${this.fontSize - 1}px 'Inter', sans-serif`;
      ctx.fillStyle = textColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      labels.forEach((lbl, i) => {
        const x = this.padding.left + i * groupWidth + groupWidth / 2;
        ctx.fillText(lbl, x, this.padding.top + this.plotH + 12);
      });
      ctx.restore();
    }

    /** Draw a rectangle with rounded top corners */
    _roundedTopRect(ctx, x, y, w, h, r) {
      if (h < r) r = h;
      ctx.moveTo(x, y + h);                      // bottom-left
      ctx.lineTo(x, y + r);                      // left side up
      ctx.arcTo(x, y, x + r, y, r);              // top-left corner
      ctx.lineTo(x + w - r, y);                  // top side
      ctx.arcTo(x + w, y, x + w, y + r, r);      // top-right corner
      ctx.lineTo(x + w, y + h);                  // right side down
      ctx.closePath();
    }

    _onMouseMove(e) {
      const rect = this.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      let hit = null;
      (this._barRects || []).forEach(br => {
        if (mx >= br.x && mx <= br.x + br.w && my >= br.y && my <= br.y + br.h) {
          hit = br;
        }
      });

      if (hit) {
        this._hoveredBar = hit;
        this.canvas.style.cursor = 'pointer';
        const ds = this.options.datasets[hit.di];
        const formatter = this.options.formatter || compactNumber;
        const html = `
          <div style="font-weight:600;margin-bottom:2px;color:${ds.color || '#0066FF'}">${ds.label || ''}</div>
          <div>${this.options.labels[hit.i]}: <strong style="font-family:'JetBrains Mono',monospace">${formatter(hit.v)}</strong></div>
        `;
        showTooltip(html, e.clientX, e.clientY);
        this.draw(this.animProgress);
      } else {
        if (this._hoveredBar) {
          this._hoveredBar = null;
          this.draw(this.animProgress);
        }
        this.canvas.style.cursor = 'default';
        hideTooltip();
      }
    }
  }

  /* ──────────────────────────────────────────────
   *  DONUT CHART
   * ────────────────────────────────────────────── */

  class DonutChart extends BaseChart {
    constructor(canvasId, opts) {
      super(canvasId, opts);
      this._hoveredIndex = -1;
      this._computeLayout();

      if (opts.animate !== false) {
        this.animate(1100);
      } else {
        this.animProgress = 1;
        this.draw(1);
      }
    }

    _computeLayout() {
      // Donut takes full canvas; legend drawn below chart
      const legendH = 50;
      const available = Math.min(this.width, this.height - legendH);
      this.cx = this.width / 2;
      this.cy = (this.height - legendH) / 2;
      this.outerR = available * 0.38;
      this.innerR = this.outerR * 0.62;
      this.legendY = this.height - legendH + 8;
    }

    _resize() {
      super._resize();
      this._computeLayout();
    }

    draw(progress) {
      const ctx = this.ctx;
      const opts = this.options;
      const data = opts.data || [];
      const total = data.reduce((s, d) => s + d.value, 0);

      ctx.clearRect(0, 0, this.width, this.height);

      if (total === 0) return;

      // ── Arcs ──
      let startAngle = -Math.PI / 2;
      const gap = 0.03; // small gap between segments

      data.forEach((item, i) => {
        const sliceAngle = (item.value / total) * Math.PI * 2;
        const drawAngle = sliceAngle * progress;
        const isHovered = i === this._hoveredIndex;
        const r = isHovered ? this.outerR + 6 : this.outerR;
        const ir = isHovered ? this.innerR - 2 : this.innerR;

        ctx.beginPath();
        ctx.arc(this.cx, this.cy, r, startAngle + gap / 2, startAngle + drawAngle - gap / 2);
        ctx.arc(this.cx, this.cy, ir, startAngle + drawAngle - gap / 2, startAngle + gap / 2, true);
        ctx.closePath();
        ctx.fillStyle = item.color || '#0066FF';

        if (isHovered) {
          ctx.shadowColor = item.color || '#0066FF';
          ctx.shadowBlur = 16;
        }
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;

        startAngle += sliceAngle;
      });

      // ── Center text ──
      if (opts.centerText || opts.centerValue) {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        if (opts.centerText) {
          ctx.font = `500 13px 'Inter', sans-serif`;
          ctx.fillStyle = cssVar('--text-secondary', '#64748B');
          ctx.fillText(opts.centerText, this.cx, this.cy - 10);
        }
        if (opts.centerValue) {
          ctx.font = `700 18px 'JetBrains Mono', monospace`;
          ctx.fillStyle = cssVar('--text-primary', '#0F172A');
          ctx.fillText(opts.centerValue, this.cx, this.cy + 12);
        }
        ctx.restore();
      }

      // ── Legend ──
      ctx.save();
      const legendFont = `${11}px 'Inter', sans-serif`;
      ctx.font = legendFont;

      // Measure total legend width for centering
      const swatchSize = 10;
      const itemGap = 20;
      let totalLW = 0;
      const itemWidths = data.map(d => {
        const tw = ctx.measureText(d.label).width;
        return swatchSize + 6 + tw;
      });
      totalLW = itemWidths.reduce((s, w) => s + w, 0) + itemGap * (data.length - 1);

      let lx = this.cx - totalLW / 2;
      data.forEach((d, i) => {
        // Swatch
        ctx.fillStyle = d.color || '#0066FF';
        ctx.beginPath();
        ctx.roundRect
          ? ctx.roundRect(lx, this.legendY, swatchSize, swatchSize, 2)
          : ctx.rect(lx, this.legendY, swatchSize, swatchSize);
        ctx.fill();
        // Text
        ctx.fillStyle = cssVar('--text-primary', '#0F172A');
        ctx.textBaseline = 'top';
        ctx.fillText(d.label, lx + swatchSize + 6, this.legendY);
        lx += itemWidths[i] + itemGap;
      });
      ctx.restore();
    }

    _onMouseMove(e) {
      const rect = this.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const dx = mx - this.cx;
      const dy = my - this.cy;
      const dist = Math.hypot(dx, dy);

      if (dist < this.innerR || dist > this.outerR + 10) {
        if (this._hoveredIndex !== -1) {
          this._hoveredIndex = -1;
          this.draw(this.animProgress);
          hideTooltip();
        }
        return;
      }

      // Determine angle
      let angle = Math.atan2(dy, dx);
      if (angle < -Math.PI / 2) angle += Math.PI * 2;
      const normalizedAngle = angle + Math.PI / 2;
      const totalAngle = normalizedAngle < 0 ? normalizedAngle + Math.PI * 2 : normalizedAngle;

      const data = this.options.data || [];
      const total = data.reduce((s, d) => s + d.value, 0);
      let cumAngle = 0;
      let found = -1;

      for (let i = 0; i < data.length; i++) {
        const sliceAngle = (data[i].value / total) * Math.PI * 2;
        if (totalAngle >= cumAngle && totalAngle < cumAngle + sliceAngle) {
          found = i;
          break;
        }
        cumAngle += sliceAngle;
      }

      if (found !== this._hoveredIndex) {
        this._hoveredIndex = found;
        this.draw(this.animProgress);
      }

      if (found >= 0) {
        const item = data[found];
        const pct = ((item.value / total) * 100).toFixed(1);
        const formatter = this.options.formatter || compactNumber;
        const html = `
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:2px">
            <span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${item.color}"></span>
            <strong>${item.label}</strong>
          </div>
          <div style="font-family:'JetBrains Mono',monospace">${formatter(item.value)} <span style="opacity:.6">(${pct}%)</span></div>
        `;
        showTooltip(html, e.clientX, e.clientY);
      } else {
        hideTooltip();
      }
    }
  }

  /* ──────────────────────────────────────────────
   *  Public API — window.Chart
   * ────────────────────────────────────────────── */

  window.Chart = {
    /**
     * Create a line chart.
     * @param {string} canvasId - ID of the <canvas> element
     * @param {object} options  - Chart configuration
     */
    line(canvasId, options) {
      if (_instances[canvasId]) _instances[canvasId].destroy();
      return new LineChart(canvasId, options);
    },

    /**
     * Create a bar chart.
     * @param {string} canvasId - ID of the <canvas> element
     * @param {object} options  - Chart configuration
     */
    bar(canvasId, options) {
      if (_instances[canvasId]) _instances[canvasId].destroy();
      return new BarChart(canvasId, options);
    },

    /**
     * Create a donut chart.
     * @param {string} canvasId - ID of the <canvas> element
     * @param {object} options  - Chart configuration
     */
    donut(canvasId, options) {
      if (_instances[canvasId]) _instances[canvasId].destroy();
      return new DonutChart(canvasId, options);
    },

    /**
     * Destroy a chart instance and free resources.
     * @param {string} canvasId - ID of the canvas
     */
    destroy(canvasId) {
      if (_instances[canvasId]) {
        _instances[canvasId].destroy();
      }
    },
  };
})();
