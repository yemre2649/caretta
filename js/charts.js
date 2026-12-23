/* Caretta Digital Twin — bağımlılıksız SVG grafik kütüphanesi */
(function (global) {
  'use strict';
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (v, d = 2) => (v === null || v === undefined || !isFinite(v)) ? '—' : v.toFixed(d).replace('.', ',');
  const C = { sim: 'var(--moon)', fiz: 'var(--art)', grid: 'var(--line)', ink: 'var(--ink)', mute: 'var(--mute)' };

  function scale(d0, d1, r0, r1) { return v => r0 + (v - d0) / (d1 - d0 || 1) * (r1 - r0); }
  function ticks(min, max, n) {
    const step = Math.pow(10, Math.floor(Math.log10((max - min) / n || 1)));
    const err = (max - min) / n / step;
    const s = step * (err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1);
    const out = []; for (let v = Math.ceil(min / s) * s; v <= max + 1e-9; v += s) out.push(+v.toFixed(10));
    return out;
  }
  function frame(w, h, inner, title) {
    return `<svg viewBox="0 0 ${w} ${h}" class="chart" role="img" aria-label="${esc(title || 'grafik')}">${inner}</svg>`;
  }
  function yAxis(ys, x0, x1, y, d) {
    return ys.map(v => `<line x1="${x0}" x2="${x1}" y1="${y(v)}" y2="${y(v)}" stroke="${C.grid}" ${v === 0 ? 'stroke-width="1.6"' : 'stroke-dasharray="3 4"'}/><text x="${x0 - 8}" y="${y(v) + 4}" text-anchor="end" class="ax">${fmt(v, d)}</text>`).join('');
  }

  /** Gruplu sütun grafiği: C_fiz ve C_sim yan yana */
  function groupedBars(rows, opt = {}) {
    const w = 600, h = 380, m = { l: 52, r: 12, t: 34, b: 40 };
    const vals = rows.flatMap(r => [r.a, r.b]).filter(v => v !== null && isFinite(v));
    let min = Math.min(0, ...vals), max = Math.max(0, ...vals);
    const pad = (max - min) * 0.12 || 0.1; min -= pad; max += pad;
    const y = scale(min, max, h - m.b, m.t);
    const bw = (w - m.l - m.r) / rows.length;
    let g = yAxis(ticks(min, max, 6), m.l, w - m.r, y, 1);
    rows.forEach((r, i) => {
      const x = m.l + i * bw, b = bw * 0.32;
      [[r.a, C.fiz, x + bw * 0.16], [r.b, C.sim, x + bw * 0.16 + b + 2]].forEach(([v, col, xx]) => {
        if (v === null || !isFinite(v)) return;
        const y0 = y(0), y1 = y(v);
        g += `<rect x="${xx}" y="${Math.min(y0, y1)}" width="${b}" height="${Math.max(1, Math.abs(y1 - y0))}" rx="3" fill="${col}"><title>${esc(r.label)}: ${fmt(v, 3)}</title></rect>`;
      });
      g += `<text x="${x + bw / 2}" y="${h - m.b + 20}" text-anchor="middle" class="ax strong">${esc(r.label)}</text>`;
    });
    g += legend([[opt.aName || 'Fiziksel (C_fiz)', C.fiz], [opt.bName || 'Simülasyon (C_sim)', C.sim]], m.l, 16);
    return frame(w, h, g, opt.title);
  }

  function legend(items, x, y) {
    let o = '', cx = x;
    items.forEach(([name, col, dash]) => {
      o += dash ? `<line x1="${cx}" x2="${cx + 18}" y1="${y - 4}" y2="${y - 4}" stroke="${col}" stroke-width="2" stroke-dasharray="5 4"/>` : `<rect x="${cx}" y="${y - 10}" width="12" height="12" rx="3" fill="${col}"/>`;
      o += `<text x="${cx + (dash ? 24 : 18)}" y="${y}" class="ax">${esc(name)}</text>`;
      cx += 30 + name.length * 7.2;
    });
    return o;
  }

  /** Saçılım grafiği: x = fiziksel, y = simülasyon, ideal y = x doğrusu */
  function scatter(points, opt = {}) {
    const w = 460, h = 400, m = { l: 58, r: 18, t: 30, b: 50 };
    const vals = points.flatMap(p => [p.x, p.y]);
    let min = Math.min(...vals, 0), max = Math.max(...vals, 0);
    const pad = (max - min) * 0.1 || 0.1; min -= pad; max += pad;
    const x = scale(min, max, m.l, w - m.r), y = scale(min, max, h - m.b, m.t);
    const t = ticks(min, max, 5);
    let g = yAxis(t, m.l, w - m.r, y, 1);
    g += t.map(v => `<text x="${x(v)}" y="${h - m.b + 18}" text-anchor="middle" class="ax">${fmt(v, 1)}</text>`).join('');
    g += `<line x1="${x(min)}" y1="${y(min)}" x2="${x(max)}" y2="${y(max)}" stroke="${C.mute}" stroke-width="1.5" stroke-dasharray="6 5"/>`;
    g += `<text x="${x(max) - 4}" y="${y(max) + 16}" text-anchor="end" class="ax">ideal: C_sim = C_fiz</text>`;
    points.forEach(p => {
      g += `<circle cx="${x(p.x)}" cy="${y(p.y)}" r="7" fill="${p.color || C.sim}" stroke="var(--bg)" stroke-width="2"><title>${esc(p.label)} — fiziksel ${fmt(p.x, 3)}, simülasyon ${fmt(p.y, 3)}</title></circle>`;
      g += `<text x="${x(p.x) + 10}" y="${y(p.y) - 8}" class="ax strong">${esc(p.label)}</text>`;
    });
    g += `<text x="${(m.l + w - m.r) / 2}" y="${h - 10}" text-anchor="middle" class="ax">Fiziksel ölçüm kontrastı (C_fiz)</text>`;
    g += `<text transform="translate(14 ${(m.t + h - m.b) / 2}) rotate(-90)" text-anchor="middle" class="ax">Simülasyon kontrastı (C_sim)</text>`;
    return frame(w, h, g, opt.title);
  }

  /** 3×3 ısı haritası (satır: açı, sütun: yapay ışık) */
  function heatmap(cells, rowLabels, colLabels, opt = {}) {
    const w = 460, h = 330, m = { l: 108, r: 12, t: 46, b: 12 };
    const cw = (w - m.l - m.r) / colLabels.length, ch = (h - m.t - m.b) / rowLabels.length;
    const vals = cells.flat().filter(v => v !== null && isFinite(v));
    const max = opt.max || Math.max(...vals, 1);
    let g = '';
    colLabels.forEach((c, j) => g += `<text x="${m.l + cw * j + cw / 2}" y="${m.t - 14}" text-anchor="middle" class="ax strong">${esc(c)}</text>`);
    rowLabels.forEach((r, i) => g += `<text x="${m.l - 10}" y="${m.t + ch * i + ch / 2 + 4}" text-anchor="end" class="ax strong">${esc(r)}</text>`);
    cells.forEach((row, i) => row.forEach((v, j) => {
      const t = v === null ? 0 : Math.min(1, v / max);
      const fill = v === null ? 'var(--panel2)' : `color-mix(in oklab, var(--art) ${Math.round(12 + t * 88)}%, var(--panel2))`;
      g += `<rect x="${m.l + cw * j + 3}" y="${m.t + ch * i + 3}" width="${cw - 6}" height="${ch - 6}" rx="8" fill="${fill}"/>`;
      g += `<text x="${m.l + cw * j + cw / 2}" y="${m.t + ch * i + ch / 2 - 2}" text-anchor="middle" class="hv ${t > 0.55 ? 'onhot' : ''}">${v === null ? '—' : fmt(v, opt.d ?? 1) + (opt.unit || '')}</text>`;
      if (opt.codes) g += `<text x="${m.l + cw * j + cw / 2}" y="${m.t + ch * i + ch / 2 + 18}" text-anchor="middle" class="ax ${t > 0.55 ? 'onhot' : ''}">${esc(opt.codes[i][j])}</text>`;
    }));
    return frame(w, h, g, opt.title);
  }

  /** Çoklu çizgi grafiği */
  function lines(series, xLabels, opt = {}) {
    const w = 460, h = 330, m = { l: 56, r: 18, t: 34, b: 44 };
    const vals = series.flatMap(s => s.values).filter(v => v !== null && isFinite(v));
    let min = Math.min(0, ...vals), max = Math.max(...vals, 0.01);
    max += (max - min) * 0.12;
    const x = i => m.l + (xLabels.length === 1 ? 0.5 : i / (xLabels.length - 1)) * (w - m.l - m.r - 30) + 15;
    const y = scale(min, max, h - m.b, m.t);
    let g = yAxis(ticks(min, max, 5), m.l, w - m.r, y, opt.d ?? 2);
    xLabels.forEach((l, i) => g += `<text x="${x(i)}" y="${h - m.b + 20}" text-anchor="middle" class="ax strong">${esc(l)}</text>`);
    series.forEach(s => {
      const pts = s.values.map((v, i) => v === null ? null : [x(i), y(v)]).filter(Boolean);
      g += `<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="${s.color}" stroke-width="2.5" ${s.dash ? 'stroke-dasharray="6 5"' : ''}/>`;
      pts.forEach(p => g += `<circle cx="${p[0]}" cy="${p[1]}" r="4.5" fill="${s.color}"/>`);
    });
    g += legend(series.map(s => [s.name, s.color, s.dash]), m.l, 16);
    return frame(w, h, g, opt.title);
  }

  global.CarettaCharts = { groupedBars, scatter, heatmap, lines, fmt, esc };
})(window);
