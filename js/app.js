/* Caretta Digital Twin — uygulama arayüzü */
{
'use strict';
const M = window.CarettaModel, CH = window.CarettaCharts, SER = window.CarettaSerial;
const { fmt, esc } = CH;
const $ = id => document.getElementById(id);
const STORE = 'caretta-dt-v1';
const CODES = ['D1','D2','D3','D4','D5','D6','D7','D8','D9'];
const ANGLE_NAMES = ['Açı 1 (Düşük)', 'Açı 2 (Orta)', 'Açı 3 (Yüksek)'];
const LEVEL_NAMES = ['Düzey 1 (Düşük)', 'Düzey 2 (Orta)', 'Düzey 3 (Yüksek)'];
// Proje şablonundaki Tablo 1'de yer alan fiziksel kontrast değerleri (örnek veri seti)
const TEMPLATE_CFIZ = [0.720, 0.380, -0.180, 0.680, 0.320, -0.240, 0.610, 0.240, -0.310];

/* ------------------------------ durum ------------------------------ */
let state = load() || freshState(true);
let sim = { angle: state.params.angles[0], art: state.params.artLevels[1] };
let calResult = null;

function freshState(withDemo) {
  const s = { version: 1, params: M.clone(M.DEFAULTS), physical: {}, useExtended: false, baseParams: null, demo: !!withDemo };
  CODES.forEach((c, i) => s.physical[c] = { reps: [], cDirect: withDemo ? TEMPLATE_CFIZ[i] : null });
  return s;
}
function load() {
  try { const s = JSON.parse(localStorage.getItem(STORE)); if (s && s.params && s.physical) return s; } catch (e) {}
  return null;
}
function save() { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) {} }
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 2600); }
const P = () => state.params;
const levelIndex = L => P().artLevels.indexOf(L);

/* --------------------------- yönlendirme --------------------------- */
const VIEWS = ['panel', 'simulasyon', 'deney', 'veri', 'dogrulama', 'kalibrasyon', 'rapor', 'yontem'];
function route() {
  const h = location.hash.replace('#', '');
  const v = VIEWS.includes(h) ? h : 'panel';
  VIEWS.forEach(n => $('v-' + n).classList.toggle('on', n === v));
  document.querySelectorAll('#tabs a').forEach(a => {
    if (a.getAttribute('href') === '#' + v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  render(v);
  window.scrollTo(0, 0);
}
function render(v) {
  ({ panel: renderPanel, simulasyon: renderSim, deney: renderMatrix, veri: renderData,
     dogrulama: renderValidation, kalibrasyon: renderCal, rapor: renderReport, yontem: renderMethod })[v]();
}

/* ---------------------------- sahne çizimi ---------------------------- */
function fitCanvas(cv) {
  const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  const w = Math.max(320, r.width), h = Math.max(200, r.height || w * 0.62);
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}
function drawScene(cv, angle, art, params) {
  const { ctx, w, h } = fitCanvas(cv);
  const s = M.simulate(angle, art, params);
  const maxArt = params.artLevels[2];
  const artT = Math.min(1, Math.log1p(art / 2000) / Math.log1p(maxArt / 2000));
  const horizon = h * 0.6, mid = w * 0.5;
  // gökyüzü
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#030d13'); sky.addColorStop(1, `rgb(${10 + artT * 50},${30 + artT * 18},${44 - artT * 10})`);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, horizon);
  // yıldızlar (sabit tohum)
  let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 70; i++) { const x = rnd() * w, y = rnd() * horizon * 0.8; ctx.globalAlpha = 0.15 + rnd() * 0.5 * (1 - artT * 0.8); ctx.fillRect(x, y, 1.4, 1.4); }
  ctx.globalAlpha = 1;
  // ay yayı ve ay
  const R = Math.min(w * 0.36, horizon * 0.85), cx = mid, cy = horizon;
  ctx.strokeStyle = 'rgba(167,220,255,.25)'; ctx.setLineDash([4, 6]); ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(cx, cy, R, Math.PI, 2 * Math.PI); ctx.stroke(); ctx.setLineDash([]);
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy - R); ctx.strokeStyle = 'rgba(167,220,255,.18)'; ctx.stroke();
  const a = angle * Math.PI / 180, mx = cx - R * Math.sin(a), my = cy - R * Math.cos(a);
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(mx, my); ctx.strokeStyle = 'rgba(167,220,255,.55)'; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 38, -Math.PI / 2 - a, -Math.PI / 2, false); ctx.strokeStyle = '#a7dcff'; ctx.stroke();
  ctx.fillStyle = '#a7dcff'; ctx.font = '600 13px Inter, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('θ = ' + angle.toFixed(0) + '°', cx - 20 - 30 * Math.sin(a / 2), cy - 48);
  const glow = ctx.createRadialGradient(mx, my, 4, mx, my, 70);
  glow.addColorStop(0, 'rgba(220,240,255,.55)'); glow.addColorStop(1, 'rgba(167,220,255,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(mx, my, 70, 0, 7); ctx.fill();
  ctx.fillStyle = '#eef8ff'; ctx.beginPath(); ctx.arc(mx, my, 13, 0, 7); ctx.fill();
  // ay ışınları
  ctx.strokeStyle = 'rgba(200,232,255,.18)'; ctx.lineWidth = 1;
  [-0.25, 0, 0.25].forEach(k => { ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(w * (0.5 + k), horizon); ctx.stroke(); });
  // deniz ve kara yüzeyleri: parlaklık okumaya göre
  const maxE = Math.max(s.eSea, s.eLand, 1);
  const bS = 0.25 + 0.75 * Math.sqrt(s.eSea / maxE), bL = 0.25 + 0.75 * Math.sqrt(s.eLand / maxE);
  ctx.fillStyle = `rgb(${Math.round(10 + 40 * bS)},${Math.round(50 + 90 * bS)},${Math.round(70 + 110 * bS)})`;
  ctx.fillRect(0, horizon, mid, h - horizon);
  ctx.fillStyle = `rgb(${Math.round(60 + 170 * bL)},${Math.round(48 + 140 * bL)},${Math.round(30 + 90 * bL)})`;
  ctx.fillRect(mid, horizon, w - mid, h - horizon);
  // dalga parıltıları
  ctx.strokeStyle = `rgba(220,240,255,${0.15 + 0.35 * bS})`; ctx.lineWidth = 1.2;
  for (let i = 0; i < 9; i++) { const y = horizon + 10 + i * (h - horizon - 14) / 9; ctx.beginPath(); for (let x = 6; x < mid - 6; x += 6) ctx.lineTo(x, y + Math.sin(x / 14 + i) * 1.6); ctx.stroke(); }
  // yapay ışık direği
  const lx = w - 34, ly = horizon - 70;
  ctx.strokeStyle = '#2b3e45'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(lx, horizon); ctx.lineTo(lx, ly); ctx.lineTo(lx - 18, ly); ctx.stroke();
  if (art > 0) {
    const gr = 30 + artT * Math.min(w * 0.5, 260);
    const g2 = ctx.createRadialGradient(lx - 18, ly + 4, 2, lx - 18, ly + 4, gr);
    g2.addColorStop(0, `rgba(255,170,90,${0.35 + 0.5 * artT})`); g2.addColorStop(1, 'rgba(255,122,61,0)');
    ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(lx - 18, ly + 4, gr, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd2a8'; ctx.beginPath(); ctx.arc(lx - 18, ly + 5, 5, 0, 7); ctx.fill();
  }
  // sensörler
  [[mid - w * 0.19, s.eSea, 'Deniz sensörü'], [mid + w * 0.19 * 1.33, s.eLand, 'Kara sensörü']].forEach(([x, v, name]) => {
    ctx.fillStyle = '#0b2833'; ctx.strokeStyle = '#a7dcff'; ctx.lineWidth = 1.5;
    roundRect(ctx, x - 13, horizon - 9, 26, 12, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffffdd'; ctx.font = '600 12px Inter, sans-serif'; ctx.textAlign = 'center';
    const label = name + ': ' + fmt(v, 1) + ' lx';
    const tw = ctx.measureText(label).width + 14;
    ctx.fillStyle = 'rgba(4,18,23,.78)'; roundRect(ctx, x - tw / 2, horizon + 16, tw, 24, 6); ctx.fill();
    ctx.fillStyle = '#eaf4f6'; ctx.fillText(label, x, horizon + 32);
  });
  // kıyı çizgisi ve etiketler
  ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.setLineDash([3, 5]); ctx.beginPath(); ctx.moveTo(mid, horizon); ctx.lineTo(mid, h); ctx.stroke(); ctx.setLineDash([]);
  ctx.font = '700 14px Outfit, Inter, sans-serif'; ctx.fillStyle = 'rgba(234,244,246,.9)'; ctx.textAlign = 'left';
  ctx.fillText('DENİZ', 12, h - 14); ctx.textAlign = 'right'; ctx.fillText('KARA', w - 12, h - 14);
  // kontrast rozeti
  const pos = s.C >= 0, txt = 'C = ' + fmt(s.C, 3) + (pos ? '  ·  deniz yönü daha parlak' : '  ·  kara yönü daha parlak');
  ctx.font = '700 15px Outfit, Inter, sans-serif'; const bw = ctx.measureText(txt).width + 24;
  ctx.fillStyle = pos ? 'rgba(167,220,255,.95)' : 'rgba(255,122,61,.95)'; roundRect(ctx, 12, 12, bw, 32, 9); ctx.fill();
  ctx.fillStyle = '#062029'; ctx.textAlign = 'left'; ctx.fillText(txt, 24, 33);
  return s;
}
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

function drawTopMap(cv, angle, art, params) {
  const { ctx, w, h } = fitCanvas(cv);
  const nx = 80, ny = 40, g = M.illuminanceGrid(angle, art, params, nx, ny);
  const cw = w / nx, chh = h / ny, lmax = Math.log1p(g.max);
  g.grid.forEach((row, j) => row.forEach((v, i) => {
    const t = Math.log1p(v) / lmax, sea = i < nx / 2;
    ctx.fillStyle = sea ? `rgb(${Math.round(8 + 160 * t)},${Math.round(30 + 200 * t)},${Math.round(50 + 205 * t)})` : `rgb(${Math.round(40 + 215 * t)},${Math.round(25 + 175 * t)},${Math.round(10 + 110 * t)})`;
    ctx.fillRect(i * cw, j * chh, cw + 1, chh + 1);
  }));
  const gx = x => (x + params.geometry.platformLength / 2) / params.geometry.platformLength * w;
  ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.stroke(); ctx.setLineDash([]);
  [params.geometry.sensorSea, params.geometry.sensorLand].forEach(x => { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(gx(x), h / 2, 5, 0, 7); ctx.fill(); ctx.strokeStyle = '#061b23'; ctx.lineWidth = 2; ctx.stroke(); });
}

/* ------------------------------ PANEL ------------------------------ */
function validation() { return M.validate(state.params, state.physical); }

function kpiHTML(sm) {
  if (!sm) return `<div class="kpi"><small>Ölçüm verisi</small><b>yok</b><em>Veri girişi bölümünden ekleyin</em></div>`;
  return [
    ['Ortalama mutlak hata', fmt(sm.mae, 3), 'MAE, kontrast birimi', 'cool'],
    ['Kök ortalama kare hata', fmt(sm.rmse, 3), 'RMSE', 'cool'],
    ['Ortalama yüzde hata', '%' + fmt(sm.mape, 1), 'MAPE', 'hot'],
    ['Belirleme katsayısı', fmt(sm.r2, 3), 'R² · Pearson r = ' + fmt(sm.r, 3), 'cool']
  ].map(k => `<div class="kpi ${k[3]}"><small>${k[0]}</small><b>${k[1]}</b><em>${k[2]}</em></div>`).join('');
}
function renderPanel() {
  const v = validation(), sm = v.summary;
  drawScene($('heroScene'), sim.angle, sim.art, P());
  if (sm) {
    $('heroTitle').textContent = `Simülasyon, ölçülen kontrastın %${Math.round(Math.max(0, sm.r2) * 100)}'ini açıklıyor`;
    $('heroLead').textContent = `${sm.n} deney koşulunda ortalama mutlak hata ${fmt(sm.mae, 3)}. En iyi uyum ${sm.best.code}, en büyük sapma ${sm.worst.code} koşulunda (|ΔC| = ${fmt(sm.worst.abs, 3)}).`;
  }
  $('kpis').innerHTML = kpiHTML(sm);
  $('panelHeat').innerHTML = heatFor(v.rows, 'abs', 3, '');
  $('panelLines').innerHTML = levelLines(v.rows);
}
function heatFor(rows, key, d, unit) {
  const cells = [0, 1, 2].map(ai => [0, 1, 2].map(li => { const r = rows.find(x => x.ai === ai && x.li === li); return r && r[key] !== null ? r[key] : null; }));
  const codes = [0, 1, 2].map(ai => [0, 1, 2].map(li => 'D' + (ai * 3 + li + 1)));
  return CH.heatmap(cells, P().angles.map((a, i) => 'θ = ' + a + '°'), ['Düzey 1', 'Düzey 2', 'Düzey 3'], { d, unit, codes, title: 'Hata ısı haritası' });
}
function levelLines(rows) {
  const cols = ['var(--moon)', 'var(--sand)', 'var(--art)'];
  const series = [];
  [0, 1, 2].forEach(ai => {
    const rs = [0, 1, 2].map(li => rows.find(r => r.ai === ai && r.li === li));
    series.push({ name: 'θ' + (ai + 1) + ' sim', color: cols[ai], values: rs.map(r => r.C) });
    if (rs.some(r => r.cFiz !== null)) series.push({ name: 'θ' + (ai + 1) + ' fiz', color: cols[ai], dash: true, values: rs.map(r => r.cFiz) });
  });
  return CH.lines(series, ['Düzey 1', 'Düzey 2', 'Düzey 3'], { title: 'Kontrast – yapay ışık', d: 1 });
}

/* ---------------------------- SİMÜLASYON ---------------------------- */
const artToSlider = L => 100 * Math.log1p(L / 1000) / Math.log1p(P().artLevels[2] * 1.5 / 1000);
const sliderToArt = v => v <= 0 ? 0 : 1000 * Math.expm1(v / 100 * Math.log1p(P().artLevels[2] * 1.5 / 1000));
function renderSim() {
  const p = P();
  $('sAngle').value = sim.angle; $('sArt').value = artToSlider(sim.art);
  $('sRhoSea').value = p.optics.rhoSea; $('sRhoLand').value = p.optics.rhoLand; $('sMoon').value = p.optics.moonI;
  $('sExt').checked = hasExtended();
  $('angleChips').innerHTML = p.angles.map((a, i) => `<button type="button" data-a="${a}" class="${a == sim.angle ? 'on' : ''}">θ${i + 1} = ${a}°</button>`).join('');
  $('artChips').innerHTML = ['Kapalı', 'Düzey 1', 'Düzey 2', 'Düzey 3'].map((n, i) => { const L = i ? p.artLevels[i - 1] : 0; return `<button type="button" data-l="${L}" class="${Math.abs(L - sim.art) < 1 ? 'on' : ''}">${n}</button>`; }).join('');
  updateSim();
}
function hasExtended() { const e = P().extended || {}; return !!(e.ks || e.beamM || e.kc); }
function updateSim() {
  const p = P();
  $('oAngle').textContent = sim.angle.toFixed(0) + '°';
  const li = levelIndex(sim.art);
  $('oArt').textContent = li >= 0 ? `Düzey ${li + 1} · ${Math.round(sim.art).toLocaleString('tr-TR')} cd*` : Math.round(sim.art).toLocaleString('tr-TR') + ' cd*';
  $('oRhoSea').textContent = fmt(p.optics.rhoSea, 3); $('oRhoLand').textContent = fmt(p.optics.rhoLand, 3);
  $('oMoon').textContent = Math.round(p.optics.moonI).toLocaleString('tr-TR');
  const s = drawScene($('simScene'), sim.angle, sim.art, p);
  drawTopMap($('topMap'), sim.angle, sim.art, p);
  const d = s.detail;
  $('readouts').innerHTML = [
    ['E<sub>deniz</sub> (sensör)', fmt(s.eSea, 2) + ' lx*'],
    ['E<sub>kara</sub> (sensör)', fmt(s.eLand, 2) + ' lx*'],
    ['Ay katkısı (deniz / kara)', fmt(d.sea.moonE, 2) + ' / ' + fmt(d.land.moonE, 2)],
    ['Yapay ışık katkısı (deniz / kara)', fmt(d.sea.artE, 2) + ' / ' + fmt(d.land.artE, 2)],
    ['cos θ (ay ışını)', fmt(d.sea.moonCos, 3)]
  ].map(r => `<div><span>${r[0]}</span><b>${r[1]}</b></div>`).join('');
  const pct = (s.C + 1) / 2 * 100;
  $('gauge').innerHTML = `<svg viewBox="0 0 360 150" class="chart" role="img" aria-label="Kontrast göstergesi">
    <defs><linearGradient id="gg" x1="0" x2="1"><stop offset="0" stop-color="var(--art)"/><stop offset=".5" stop-color="var(--panel2)"/><stop offset="1" stop-color="var(--moon)"/></linearGradient></defs>
    <rect x="20" y="58" width="320" height="22" rx="11" fill="url(#gg)"/>
    <line x1="180" x2="180" y1="50" y2="88" stroke="var(--ink)" stroke-dasharray="3 3"/>
    <circle cx="${20 + pct * 3.2}" cy="69" r="13" fill="var(--ink)" stroke="var(--bg)" stroke-width="3"/>
    <text x="180" y="34" text-anchor="middle" class="hv">C = ${fmt(s.C, 3)}</text>
    <text x="20" y="108" class="ax">−1 · kara baskın</text><text x="340" y="108" text-anchor="end" class="ax">deniz baskın · +1</text>
    <text x="180" y="138" text-anchor="middle" class="ax strong">${s.C >= 0 ? 'Doğal kontrast korunuyor: deniz yönü daha aydınlık' : 'Kontrast tersine döndü: kara yönü daha aydınlık'}</text></svg>`;
}

/* --------------------------- DENEY MATRİSİ --------------------------- */
function renderMatrix() {
  const p = P();
  $('angleInputs').innerHTML = p.angles.map((a, i) => `<input type="number" id="ang${i}" value="${a}" min="0" max="85" step="1" aria-label="${ANGLE_NAMES[i]}">`).join('');
  $('levelInputs').innerHTML = p.artLevels.map((L, i) => `<input type="number" id="lev${i}" value="${L}" min="0" step="100" aria-label="${LEVEL_NAMES[i]}">`).join('');
  const geo = [['platformLength', 'Platform uzunluğu'], ['armRadius', 'Ay kolu yarıçapı'], ['sensorSea', 'Deniz sensörü x'], ['sensorLand', 'Kara sensörü x'], ['artX', 'Yapay ışık x'], ['artH', 'Yapay ışık yüksekliği']];
  $('geoInputs').innerHTML = geo.map(([k, n]) => `<div><label for="geo_${k}">${n}</label><input type="number" id="geo_${k}" data-k="${k}" value="${p.geometry[k]}" step="1"></div>`).join('');
  updateMatrix();
}
function updateMatrix() {
  const rows = M.experimentMatrix(P());
  let g = '<div class="h"></div>' + LEVEL_NAMES.map(n => `<div class="h">${n}</div>`).join('');
  [0, 1, 2].forEach(ai => {
    g += `<div class="h">${ANGLE_NAMES[ai]}<br>θ = ${P().angles[ai]}°</div>`;
    [0, 1, 2].forEach(li => {
      const r = rows[ai * 3 + li], t = (r.C + 1) / 2;
      const bg = r.C >= 0 ? `color-mix(in oklab, var(--moon) ${Math.round(r.C * 85)}%, var(--panel2))` : `color-mix(in oklab, var(--art) ${Math.round(-r.C * 140)}%, var(--panel2))`;
      g += `<div class="c" style="background:${bg};color:${t > 0.75 || t < 0.3 ? '#061b23' : 'var(--ink)'}"><small>${r.code}</small><b>${fmt(r.C, 3)}</b></div>`;
    });
  });
  $('matrixGrid').innerHTML = g;
  $('simTable').innerHTML = `<thead><tr><th>Kod</th><th>Ay ışığı açısı</th><th>Yapay ışık düzeyi</th><th>E<sub>deniz</sub> (lx*)</th><th>E<sub>kara</sub> (lx*)</th><th>C<sub>sim</sub></th></tr></thead><tbody>` +
    rows.map(r => `<tr><td><b>${r.code}</b></td><td>${ANGLE_NAMES[r.ai]} · ${r.angle}°</td><td>${LEVEL_NAMES[r.li]}</td><td>${fmt(r.eSea, 2)}</td><td>${fmt(r.eLand, 2)}</td><td><b>${fmt(r.C, 3)}</b></td></tr>`).join('') + '</tbody>';
}

/* ---------------------------- VERİ GİRİŞİ ---------------------------- */
function renderData() {
  $('dataNote').textContent = state.demo ? 'Şu an proje şablonundaki Tablo 1 fiziksel kontrast değerleri örnek olarak yüklü (yalnızca C değeri, ham lüks verisi yok). Kendi sensör ölçümlerinizi girdiğinizde örnek değerlerin yerini alır.' : '';
  const v = validation();
  $('dataCards').innerHTML = v.rows.map(r => {
    const ph = state.physical[r.code];
    const reps = ph.reps.length ? ph.reps : [];
    return `<div class="dc" data-code="${r.code}">
      <header><b>${r.code}</b><span class="mute small">θ=${r.angle}° · ${LEVEL_NAMES[r.li].split(' (')[0]}</span><span class="src">${r.source === 'sensor' ? r.n + ' tekrar' : r.source === 'manual' ? 'elle C' : 'veri yok'}</span></header>
      <div class="hdr"><span>#</span><span>E deniz (lx)</span><span>E kara (lx)</span><span></span></div>
      ${reps.map((p, i) => `<div class="rep"><span>${i + 1}</span><input type="number" step="any" data-i="${i}" data-f="eSea" value="${p.eSea ?? ''}" aria-label="${r.code} tekrar ${i + 1} deniz"><input type="number" step="any" data-i="${i}" data-f="eLand" value="${p.eLand ?? ''}" aria-label="${r.code} tekrar ${i + 1} kara"><button type="button" data-del="${i}" aria-label="Tekrarı sil">×</button></div>`).join('')}
      <button type="button" class="add" data-add="1">+ Tekrar ekle</button>
      ${reps.length ? '' : `<div class="manual"><label for="cd_${r.code}" style="margin:0">ya da doğrudan C<sub>fiz</sub>:</label><input type="number" step="any" id="cd_${r.code}" data-cdirect="1" value="${ph.cDirect ?? ''}"></div>`}
      <footer><span>C<sub>fiz</sub> = <b>${fmt(r.cFiz, 3)}</b>${r.cSd !== null && r.n > 1 ? ' ± ' + fmt(r.cSd, 3) : ''}</span><span class="mute">C<sub>sim</sub> = ${fmt(r.C, 3)}</span></footer>
    </div>`;
  }).join('');
  $('serialCond').innerHTML = CODES.map(c => `<option>${c}</option>`).join('');
  $('serialBtn').textContent = SER.connected ? 'Bağlantıyı kes' : "Arduino'ya bağlan";
}
function parseCSV(text) {
  const out = {}; let count = 0;
  text.split(/\r?\n/).forEach(line => {
    const p = line.split(/[;,\t]/).map(x => x.trim());
    if (!/^D[1-9]$/i.test(p[0])) return;
    const code = p[0].toUpperCase();
    const num = x => parseFloat(String(x).replace(',', '.'));
    // biçim: kod, tekrar, E_deniz, E_kara  (tekrar sütunu opsiyonel)
    const vals = p.slice(1).map(num).filter(v => isFinite(v));
    let eSea, eLand;
    if (vals.length >= 3) { eSea = vals[1]; eLand = vals[2]; } else if (vals.length === 2) { eSea = vals[0]; eLand = vals[1]; } else return;
    (out[code] = out[code] || []).push({ eSea, eLand }); count++;
  });
  return { out, count };
}
function csvMeasurements() {
  let s = 'kod,tekrar,E_deniz_lux,E_kara_lux\n';
  CODES.forEach(c => state.physical[c].reps.forEach((r, i) => s += `${c},${i + 1},${r.eSea},${r.eLand}\n`));
  return s;
}
function download(name, text, mime) {
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type: mime || 'text/csv;charset=utf-8' }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    toast(name + ' indirildi');
  } catch (e) { toast('İndirme engellendi: ' + e.message); }
}
function clearDemo() {
  if (!state.demo) return;
  state.demo = false; CODES.forEach(c => { state.physical[c].cDirect = null; });
}

/* ----------------------------- DOĞRULAMA ----------------------------- */
function renderValidation() {
  const v = validation(), sm = v.summary;
  $('valKpis').innerHTML = kpiHTML(sm) + (sm ? `<div class="kpi"><small>Kontrast büyüklüğü sapması</small><b>${fmt(sm.magBias, 3)}</b><em>${sm.magBias < 0 ? 'model kontrastın şiddetini küçük tahmin ediyor' : 'model kontrastın şiddetini büyük tahmin ediyor'}</em></div><div class="kpi hot"><small>En büyük hata</small><b>${sm.worst.code}</b><em>|ΔC| = ${fmt(sm.worst.abs, 3)}</em></div>` : '');
  $('valTable').innerHTML = table1HTML(v);
  const rows = v.rows;
  $('valBars').innerHTML = CH.groupedBars(rows.map(r => ({ label: r.code, a: r.cFiz, b: r.C })), { title: 'C_fiz ve C_sim' });
  const ok = rows.filter(r => r.cFiz !== null);
  const cols = ['var(--moon)', 'var(--sand)', 'var(--art)'];
  $('valScatter').innerHTML = ok.length ? CH.scatter(ok.map(r => ({ x: r.cFiz, y: r.C, label: r.code, color: cols[r.ai] })), { title: 'Saçılım' }) + `<p class="mute small">Renk: ay ışığı açısı (açık mavi θ1, kum θ2, turuncu θ3). Noktalar kesikli doğrunun altındaysa model kontrastı olduğundan küçük tahmin ediyor.</p>` : '<p class="mute">Ölçüm verisi yok.</p>';
  $('valHeat').innerHTML = heatFor(rows, 'pct', 1, '');
  const byAngle = [0, 1, 2].map(ai => { const r = ok.filter(x => x.ai === ai); return r.length ? M.stats.mean(r.map(x => x.abs)) : null; });
  const byLevel = [0, 1, 2].map(li => { const r = ok.filter(x => x.li === li); return r.length ? M.stats.mean(r.map(x => x.abs)) : null; });
  $('valLines').innerHTML = CH.lines([{ name: 'Açıya göre MAE', color: 'var(--moon)', values: byAngle }, { name: 'Işık düzeyine göre MAE', color: 'var(--art)', values: byLevel, dash: true }], ['Kademe 1', 'Kademe 2', 'Kademe 3'], { d: 3 });
  $('rqAnswers').innerHTML = rqHTML(v);
  $('valTitle').textContent = sm ? `Simülasyon ${sm.n} koşulda ortalama ${fmt(sm.mae, 3)} kontrast birimi sapıyor` : 'Simülasyon doğrulaması ve hata analizi';
}
function table1HTML(v) {
  const sm = v.summary;
  return `<thead><tr><th>Deney Kodu</th><th>Ay Işığı Açısı (°)</th><th>Yapay Işık Düzeyi</th><th>Fiziksel Kontrast (C_fiz)</th><th>Simülasyon Kontrastı (C_sim)</th><th>Mutlak Hata (|ΔC|)</th><th>Yüzde Hata (%)</th></tr></thead><tbody>` +
    v.rows.map(r => `<tr class="${sm && r === sm.best ? 'best' : sm && r === sm.worst ? 'worst' : ''}"><td><b>${r.code}</b></td><td>${ANGLE_NAMES[r.ai].replace('Açı', 'Açı')} · ${r.angle}°</td><td>${LEVEL_NAMES[r.li]}</td><td>${fmt(r.cFiz, 3)}${r.cSd !== null && r.n > 1 ? ' ± ' + fmt(r.cSd, 3) : ''}</td><td>${fmt(r.C, 3)}</td><td>${fmt(r.abs, 3)}</td><td>${fmt(r.pct, 2)}</td></tr>`).join('') +
    `</tbody>${sm ? `<tfoot><tr><td colspan="5">Ortalama (MAE / MAPE)</td><td>${fmt(sm.mae, 3)}</td><td>${fmt(sm.mape, 2)}</td></tr></tfoot>` : ''}`;
}
function table1TSV(v) {
  let s = 'Deney Kodu\tAy Işığı Açısı (°)\tYapay Işık Düzeyi\tFiziksel Kontrast (C_fiz)\tSimülasyon Kontrastı (C_sim)\tMutlak Hata (|ΔC|)\tYüzde Hata (%)\n';
  v.rows.forEach(r => s += [r.code, ANGLE_NAMES[r.ai] + ' – ' + r.angle + '°', LEVEL_NAMES[r.li], fmt(r.cFiz, 3), fmt(r.C, 3), fmt(r.abs, 3), fmt(r.pct, 2)].join('\t') + '\n');
  return s;
}
function rqHTML(v) {
  const sm = v.summary; if (!sm) return '<p class="mute">Yanıt üretmek için ölçüm verisi gerekli.</p>';
  const ok = v.rows.filter(r => r.cFiz !== null);
  const mean = (arr, k) => M.stats.mean(arr.map(r => r[k]));
  const a1 = ok.filter(r => r.ai === 0), a3 = ok.filter(r => r.ai === 2), l1 = ok.filter(r => r.li === 0), l3 = ok.filter(r => r.li === 2);
  const sig = p => isFinite(p) ? (p < 0.05 ? `istatistiksel olarak anlamlı (p = ${fmt(p, 3)} &lt; 0,05)` : `0,05 düzeyinde anlamlı değil (p = ${fmt(p, 3)})`) : 'hesaplanamadı';
  return `
  <p><b>AS1 · Açının etkisi:</b> θ ${P().angles[0]}°'den ${P().angles[2]}°'ye çıktığında ortalama simülasyon kontrastı ${fmt(mean(a1, 'C'), 3)} → ${fmt(mean(a3, 'C'), 3)}, fiziksel kontrast ${fmt(mean(a1, 'cFiz'), 3)} → ${fmt(mean(a3, 'cFiz'), 3)} olarak değişmiştir. Ay ışığı eğikleştikçe kosinüs yasası gereği doğal aydınlanma azalır ve yapay ışığın göreli payı artar.</p>
  <p><b>AS2 · Yapay ışığın etkisi:</b> Düzey 1'de ortalama mutlak hata ${fmt(mean(l1, 'abs'), 3)}, Düzey 3'te ${fmt(mean(l3, 'abs'), 3)} olarak bulunmuştur. Yüksek yapay ışıkta her iki sistemde de kontrast negatife dönmektedir.</p>
  <p><b>AS3 · Hatanın arttığı ve azaldığı koşullar:</b> En iyi uyum ${sm.best.code} (θ=${sm.best.angle}°, ${LEVEL_NAMES[sm.best.li]}; |ΔC| = ${fmt(sm.best.abs, 3)}), en büyük sapma ${sm.worst.code} (θ=${sm.worst.angle}°, ${LEVEL_NAMES[sm.worst.li]}; |ΔC| = ${fmt(sm.worst.abs, 3)}) koşulundadır.</p>
  <p><b>AS4 · İlişkinin anlamlılığı:</b> Mutlak hata ile açı arasındaki doğrusal ilişkinin eğimi ${fmt(sm.angleReg.b * 10, 4)} / 10° ve ${sig(sm.angleReg.p)}; ışık düzeyi ile eğim ${fmt(sm.levelReg.b, 4)} / kademe ve ${sig(sm.levelReg.p)}. Not: 9 koşulla güç sınırlıdır; tekrar sayısını artırmak önerilir.</p>`;
}

/* ---------------------------- KALİBRASYON ---------------------------- */
function renderCal() {
  const v = validation();
  if (!v.summary) { $('calOut').innerHTML = 'Kalibrasyon için önce ölçüm verisi girin.'; $('calBars').innerHTML = ''; return; }
  const base = state.baseParams ? M.validate(state.baseParams, state.physical) : null;
  if (!calResult && !base) { $('calOut').innerHTML = `Mevcut model RMSE = <b>${fmt(v.summary.rmse, 4)}</b>. “Kalibrasyonu çalıştır” ile genişletilmiş modeli uydurun.`; $('calBars').innerHTML = CH.groupedBars(v.rows.map(r => ({ label: r.code, a: r.cFiz, b: r.C })), {}); return; }
  const cp = calResult ? calResult.params : state.params, bp = state.baseParams || state.params;
  const vb = M.validate(bp, state.physical), vc = M.validate(cp, state.physical);
  const pr = k => ({ rhoSea: ['ρ deniz', cp.optics.rhoSea, bp.optics.rhoSea], rhoLand: ['ρ kara', cp.optics.rhoLand, bp.optics.rhoLand], ks: ['k_s (speküler)', cp.extended.ks, bp.extended.ks || 0], beamM: ['m (LED yönlülük)', cp.extended.beamM, bp.extended.beamM || 0], kc: ['k_c (kosinüs)', cp.extended.kc, bp.extended.kc || 0] })[k];
  $('calOut').innerHTML = `<div class="kpis"><div class="kpi"><small>Temel model RMSE</small><b>${fmt(vb.summary.rmse, 4)}</b><em>R² = ${fmt(vb.summary.r2, 3)}</em></div><div class="kpi cool"><small>Kalibre model RMSE</small><b>${fmt(vc.summary.rmse, 4)}</b><em>R² = ${fmt(vc.summary.r2, 3)} · iyileşme %${fmt((1 - vc.summary.rmse / vb.summary.rmse) * 100, 1)}</em></div></div>
  <table><thead><tr><th>Katsayı</th><th>Temel</th><th>Kalibre</th></tr></thead><tbody>${['rhoSea', 'rhoLand', 'ks', 'beamM', 'kc'].map(k => { const x = pr(k); return `<tr><td>${x[0]}</td><td>${fmt(x[2], 3)}</td><td><b>${fmt(x[1], 3)}</b></td></tr>`; }).join('')}</tbody></table>`;
  $('calBars').innerHTML = threeBars(vb, vc);
  $('applyCal').disabled = !calResult;
}
function threeBars(vb, vc) {
  // C_fiz, temel, kalibre — iki ayrı gruplu grafik yerine üç seri
  const w = 760, h = 320, m = { l: 56, r: 16, t: 34, b: 44 };
  const rows = vb.rows.map((r, i) => [r.cFiz, r.C, vc.rows[i].C]);
  const all = rows.flat().filter(x => x !== null);
  let min = Math.min(0, ...all) - 0.08, max = Math.max(0, ...all) + 0.08;
  const y = v => m.t + (max - v) / (max - min) * (h - m.t - m.b);
  const bw = (w - m.l - m.r) / rows.length, cols = ['var(--art)', 'var(--mute)', 'var(--moon)'];
  let g = '';
  for (let t = Math.ceil(min * 5) / 5; t <= max; t += 0.2) g += `<line x1="${m.l}" x2="${w - m.r}" y1="${y(t)}" y2="${y(t)}" stroke="var(--line)" ${Math.abs(t) < 1e-9 ? '' : 'stroke-dasharray="3 4"'}/><text x="${m.l - 8}" y="${y(t) + 4}" text-anchor="end" class="ax">${fmt(t, 1)}</text>`;
  rows.forEach((r, i) => {
    r.forEach((v, k) => { if (v === null) return; const x = m.l + i * bw + bw * 0.12 + k * bw * 0.26; g += `<rect x="${x}" y="${Math.min(y(0), y(v))}" width="${bw * 0.24}" height="${Math.max(1, Math.abs(y(v) - y(0)))}" rx="3" fill="${cols[k]}"/>`; });
    g += `<text x="${m.l + i * bw + bw / 2}" y="${h - m.b + 20}" text-anchor="middle" class="ax strong">${CODES[i]}</text>`;
  });
  [['Fiziksel', 0], ['Temel model', 1], ['Kalibre model', 2]].forEach(([n, k], j) => g += `<rect x="${m.l + j * 130}" y="8" width="12" height="12" rx="3" fill="${cols[k]}"/><text x="${m.l + j * 130 + 18}" y="18" class="ax">${n}</text>`);
  return `<svg viewBox="0 0 ${w} ${h}" class="chart" role="img" aria-label="Kalibrasyon karşılaştırması">${g}</svg>`;
}

/* ------------------------------- RAPOR ------------------------------- */
function renderReport() {
  const v = validation(), sm = v.summary, p = P(), today = new Date();
  const d = today.toLocaleDateString('tr-TR', { year: 'numeric', month: 'long', day: 'numeric' });
  $('reportSheet').innerHTML = `
    <h2>Caretta Digital Twin — Simülasyon Doğrulama Raporu</h2>
    <p class="mute">Kıyı Işık Kontrastının Web Tabanlı Simülasyon ve Fiziksel Modelle Karşılaştırılması · Oluşturma tarihi: ${esc(d)}${state.demo ? ' · <b>Örnek veri (şablon Tablo 1)</b>' : ''}</p>
    <h3>1. Model ve deney parametreleri</h3>
    <div class="scroll"><table><tbody>
      <tr><td>Ay ışığı açıları (yüzey normaline göre)</td><td>${p.angles.join('° · ')}°</td></tr>
      <tr><td>Yapay ışık düzeyleri (cd*)</td><td>${p.artLevels.map(x => x.toLocaleString('tr-TR')).join(' · ')}</td></tr>
      <tr><td>Ay kaynağı şiddeti / kol yarıçapı</td><td>${p.optics.moonI.toLocaleString('tr-TR')} cd* · ${p.geometry.armRadius} cm</td></tr>
      <tr><td>Yüzey yansıtıcılıkları ρ<sub>deniz</sub> / ρ<sub>kara</sub></td><td>${fmt(p.optics.rhoSea, 3)} / ${fmt(p.optics.rhoLand, 3)}</td></tr>
      <tr><td>Sensör konumları (deniz / kara)</td><td>${p.geometry.sensorSea} cm / ${p.geometry.sensorLand} cm</td></tr>
      <tr><td>Model türü</td><td>${hasExtended() ? `Genişletilmiş (k_s=${fmt(p.extended.ks, 3)}, m=${fmt(p.extended.beamM, 3)}, k_c=${fmt(p.extended.kc, 3)})` : 'Temel Lambert modeli'}</td></tr>
    </tbody></table></div>
    <h3>2. Tablo 1 — Fiziksel ölçüm ve simülasyon karşılaştırması</h3>
    <div class="scroll"><table>${table1HTML(v)}</table></div>
    ${sm ? `<p>MAE = <b>${fmt(sm.mae, 3)}</b> · RMSE = <b>${fmt(sm.rmse, 3)}</b> · MAPE = <b>%${fmt(sm.mape, 1)}</b> · Pearson r = <b>${fmt(sm.r, 3)}</b> · R² = <b>${fmt(sm.r2, 3)}</b> · büyüklük sapması = <b>${fmt(sm.magBias, 3)}</b></p>` : ''}
    <h3>3. Şekiller</h3>
    <div class="figs">
      <figure>${CH.groupedBars(v.rows.map(r => ({ label: r.code, a: r.cFiz, b: r.C })), {})}<figcaption class="mute small">Şekil 1. Koşul bazında fiziksel ve simülasyon kontrastı.</figcaption></figure>
      <figure>${sm ? CH.scatter(v.rows.filter(r => r.cFiz !== null).map(r => ({ x: r.cFiz, y: r.C, label: r.code })), {}) : ''}<figcaption class="mute small">Şekil 2. Simülasyon ile fiziksel ölçüm arasındaki uyum.</figcaption></figure>
      <figure>${heatFor(v.rows, 'pct', 1, '')}<figcaption class="mute small">Şekil 3. Açı × yapay ışık düzeyine göre yüzde hata.</figcaption></figure>
      <figure>${levelLines(v.rows)}<figcaption class="mute small">Şekil 4. Kontrastın yapay ışık düzeyiyle değişimi.</figcaption></figure>
    </div>
    <h3>4. Araştırma sorularına yanıt taslağı</h3>
    <div class="rq">${rqHTML(v)}</div>
    <p class="mute small">Bu rapor Caretta Digital Twin v1.0 tarafından otomatik üretilmiştir. Yorumlar araştırmacılar tarafından gözden geçirilmelidir.</p>`;
}

/* ------------------------------- YÖNTEM ------------------------------- */
function renderMethod() {
  const g = P().geometry, W = 460, H = 250, sx = x => 30 + (x + g.platformLength / 2) / g.platformLength * (W - 60), base = 190;
  $('geoSvg').innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Düzenek geometrisi">
    <rect x="30" y="${base}" width="${(W - 60) / 2}" height="16" fill="var(--sea)"/><rect x="${W / 2}" y="${base}" width="${(W - 60) / 2}" height="16" fill="var(--sand)"/>
    <text x="${W / 4 + 15}" y="${base + 36}" text-anchor="middle" class="ax strong">Deniz yüzeyi (ρ=${fmt(P().optics.rhoSea, 2)})</text>
    <text x="${W * 3 / 4 - 15}" y="${base + 36}" text-anchor="middle" class="ax strong">Kara yüzeyi (ρ=${fmt(P().optics.rhoLand, 2)})</text>
    <circle cx="${W / 2}" cy="40" r="10" fill="var(--moon)"/><text x="${W / 2 + 16}" y="36" class="ax strong">Ay LED'i (kol r=${g.armRadius} cm, θ)</text>
    <line x1="${W / 2}" y1="50" x2="${W / 2}" y2="${base}" stroke="var(--moon)" stroke-dasharray="4 4"/>
    <rect x="${sx(g.artX) - 6}" y="${base - 34}" width="6" height="34" fill="var(--mute)"/><circle cx="${sx(g.artX) - 6}" cy="${base - 34}" r="7" fill="var(--art)"/>
    <text x="${sx(g.artX) - 14}" y="${base - 46}" text-anchor="end" class="ax strong">Yapay LED (h=${g.artH} cm)</text>
    ${[[g.sensorSea, 'S₁ deniz'], [g.sensorLand, 'S₂ kara']].map(([x, n]) => `<rect x="${sx(x) - 9}" y="${base - 8}" width="18" height="8" rx="2" fill="var(--ink)"/><text x="${sx(x)}" y="${base - 14}" text-anchor="middle" class="ax">${n} (${x} cm)</text>`).join('')}
    <text x="30" y="${H - 6}" class="ax">−${g.platformLength / 2} cm</text><text x="${W - 30}" y="${H - 6}" text-anchor="end" class="ax">+${g.platformLength / 2} cm</text></svg>`;
}

/* ------------------------------ olaylar ------------------------------ */
function bind() {
  window.addEventListener('hashchange', route);
  let rz; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => render(location.hash.replace('#', '') || 'panel'), 150); });

  // simülasyon
  $('sAngle').addEventListener('input', e => { sim.angle = +e.target.value; renderSim(); });
  $('sArt').addEventListener('input', e => { sim.art = sliderToArt(+e.target.value); updateSim(); });
  $('angleChips').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { sim.angle = +b.dataset.a; renderSim(); } });
  $('artChips').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { sim.art = +b.dataset.l; renderSim(); } });
  [['sRhoSea', 'rhoSea'], ['sRhoLand', 'rhoLand'], ['sMoon', 'moonI']].forEach(([id, k]) => $(id).addEventListener('input', e => { state.params.optics[k] = +e.target.value; save(); updateSim(); }));
  $('sExt').addEventListener('change', e => {
    if (e.target.checked) { if (calResult) applyCalibration(); else { toast('Önce Kalibrasyon bölümünde modeli uydurun'); e.target.checked = false; } }
    else undoCalibration();
    updateSim();
  });
  $('resetParams').addEventListener('click', () => { state.params = M.clone(M.DEFAULTS); state.baseParams = null; save(); sim = { angle: P().angles[0], art: P().artLevels[1] }; renderSim(); toast('Varsayılan parametreler yüklendi'); });

  // deney matrisi
  $('v-deney').addEventListener('input', e => {
    const t = e.target, val = parseFloat(t.value); if (!isFinite(val)) return;
    if (t.id.startsWith('ang')) state.params.angles[+t.id.slice(3)] = val;
    else if (t.id.startsWith('lev')) state.params.artLevels[+t.id.slice(3)] = val;
    else if (t.dataset.k) state.params.geometry[t.dataset.k] = val;
    save(); updateMatrix();
  });

  // veri girişi
  const dc = $('dataCards');
  dc.addEventListener('change', e => {
    const t = e.target, card = t.closest('.dc'); if (!card) return;
    const ph = state.physical[card.dataset.code];
    if (t.dataset.cdirect) { const v = parseFloat(t.value); ph.cDirect = isFinite(v) ? v : null; }
    else if (t.dataset.f) { const v = parseFloat(t.value); ph.reps[+t.dataset.i][t.dataset.f] = isFinite(v) ? v : null; clearDemo(); }
    save(); renderData();
  });
  dc.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const ph = state.physical[b.closest('.dc').dataset.code];
    if (b.dataset.add) { ph.reps.push({ eSea: null, eLand: null }); clearDemo(); }
    if (b.dataset.del !== undefined) ph.reps.splice(+b.dataset.del, 1);
    save(); renderData();
  });
  $('csvIn').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    const { out, count } = parseCSV(await f.text());
    if (!count) { toast('CSV içinde D1–D9 satırı bulunamadı'); return; }
    clearDemo(); Object.keys(out).forEach(c => state.physical[c].reps = out[c]);
    save(); renderData(); toast(count + ' ölçüm içe aktarıldı'); e.target.value = '';
  });
  $('csvOut').addEventListener('click', () => download('caretta_olcumler.csv', csvMeasurements()));
  $('csvTpl').addEventListener('click', () => { let s = 'kod,tekrar,E_deniz_lux,E_kara_lux\n'; CODES.forEach(c => { for (let i = 1; i <= 3; i++) s += `${c},${i},,\n`; }); download('caretta_olcum_sablonu.csv', s); });
  $('loadDemo').addEventListener('click', () => { state.physical = freshState(true).physical; state.demo = true; save(); renderData(); toast('Şablon Tablo 1 örnek değerleri yüklendi'); });
  $('clearData').addEventListener('click', () => { state.physical = freshState(false).physical; state.demo = false; save(); renderData(); toast('Ölçümler temizlendi'); });

  // seri port
  const log = m => { const el = $('serialLog'); el.textContent = (el.textContent + m + '\n').split('\n').slice(-40).join('\n'); el.scrollTop = 1e9; };
  SER.onLog = log;
  SER.onSample = s => { $('liveSea').textContent = fmt(s.eSea, 1); $('liveLand').textContent = fmt(s.eLand, 1); $('liveC').textContent = fmt(M.contrast(s.eSea, s.eLand), 3); $('serialRec').disabled = false; };
  $('serialBtn').addEventListener('click', async () => {
    try {
      if (SER.connected) { await SER.disconnect(); log('Bağlantı kesildi.'); }
      else { await SER.connect(9600); log('Bağlandı (9600 baud). Veri bekleniyor…'); }
    } catch (e) { log(e.message); toast(e.message); }
    $('serialBtn').textContent = SER.connected ? 'Bağlantıyı kes' : "Arduino'ya bağlan";
  });
  $('serialRec').addEventListener('click', () => {
    const avg = SER.average(Math.max(1, +$('serialWin').value || 20)); if (!avg) return;
    const c = $('serialCond').value; clearDemo();
    state.physical[c].reps.push({ eSea: +avg.eSea.toFixed(3), eLand: +avg.eLand.toFixed(3) });
    save(); log(`${c}: ${avg.n} örnek ortalaması kaydedildi (${fmt(avg.eSea, 2)} / ${fmt(avg.eLand, 2)} lx)`);
    const keep = c; renderData(); $('serialCond').value = keep;
  });

  // doğrulama
  $('copyT1').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(table1TSV(validation())); $('copyMsg').textContent = 'Kopyalandı. Word’de boş bir satıra yapıştırın; tablo olarak gelir.'; }
    catch (e) { $('copyMsg').textContent = 'Pano erişimi engellendi; Rapor bölümündeki tabloyu seçip kopyalayın.'; }
  });

  // kalibrasyon
  $('runCal').addEventListener('click', () => {
    if (!validation().summary) { toast('Önce ölçüm verisi girin'); return; }
    const base = state.baseParams || state.params;
    calResult = M.calibrate(base, state.physical, { fitRho: $('fRho').checked, fitSpec: $('fSpec').checked, fitBeam: $('fBeam').checked, fitCos: $('fCos').checked });
    toast('Kalibrasyon tamamlandı · RMSE ' + fmt(calResult.rmse, 4));
    renderCal();
  });
  $('applyCal').addEventListener('click', () => { applyCalibration(); renderCal(); toast('Kalibre model tüm bölümlerde kullanılıyor'); });
  $('undoCal').addEventListener('click', () => { undoCalibration(); renderCal(); toast('Temel modele dönüldü'); });

  // rapor
  $('printBtn').addEventListener('click', () => { try { window.print(); } catch (e) { $('exportMsg').textContent = 'Yazdırma bu görünümde engelli; uygulamayı yerel olarak açın.'; } });
  $('jsonOut').addEventListener('click', () => download('caretta_proje.json', JSON.stringify(state, null, 2), 'application/json'));
  $('jsonIn').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const s = JSON.parse(await f.text()); if (!s.params || !s.physical) throw new Error('geçersiz dosya'); state = s; save(); renderReport(); toast('Proje dosyası yüklendi'); }
    catch (err) { toast('Dosya okunamadı: ' + err.message); }
    e.target.value = '';
  });
  $('valCsv').addEventListener('click', () => {
    const v = validation(); let s = 'kod,aci_derece,yapay_isik_duzeyi,C_fiz,C_fiz_sd,tekrar_sayisi,C_sim,mutlak_hata,yuzde_hata\n';
    v.rows.forEach(r => s += [r.code, r.angle, r.li + 1, r.cFiz ?? '', r.cSd ?? '', r.n, r.C.toFixed(4), r.abs ?? '', r.pct ?? ''].join(',') + '\n');
    download('caretta_hata_analizi.csv', s);
  });
}
function applyCalibration() {
  if (!calResult) return;
  if (!state.baseParams) state.baseParams = M.clone(state.params);
  state.params = M.clone(calResult.params); state.useExtended = true; save();
}
function undoCalibration() {
  if (state.baseParams) { state.params = M.clone(state.baseParams); state.baseParams = null; }
  else state.params.extended = { ks: 0, beamM: 0, kc: 0 };
  state.useExtended = false; save();
}

bind();
route();
}
