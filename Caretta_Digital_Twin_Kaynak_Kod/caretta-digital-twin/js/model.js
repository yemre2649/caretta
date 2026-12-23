/* =========================================================================
 * Caretta Digital Twin — Fiziksel Işık Modeli
 * -------------------------------------------------------------------------
 * Tüm uzunluklar cm, ışık şiddetleri göreli kandela (cd*), aydınlanma
 * değerleri lüks-eşdeğeri (lx*) birimindedir. Model, fiziksel deney
 * düzeneğiyle birebir ölçeklendirilmiş geometriyi kullanır.
 *
 *  Temel model (Lambert):
 *     E_gelen(P) = Σ I_k · cos(θ_k) / d_k²          (ters kare + kosinüs yasası)
 *     E_ölçülen  = ρ_yüzey · E_gelen + E_ortam       (sabit albedo, ideal difüz)
 *     C          = (E_deniz − E_kara) / (E_deniz + E_kara)
 *
 *  Genişletilmiş model (kalibrasyon için, isteğe bağlı):
 *     + Deniz yüzeyi için Schlick–Fresnel speküler bileşen (k_s)
 *     + LED ışınım açısı (beam) için cos^m yönlülük
 *     + Sensör kosinüs-yanıt hatası (k_c)
 * ========================================================================= */
(function (global) {
  'use strict';

  const DEG = Math.PI / 180;

  /** Varsayılan düzenek ve model parametreleri */
  const DEFAULTS = {
    geometry: {
      platformLength: 80,     // cm (x: −40 … +40) ; x<0 deniz, x>0 kara
      platformWidth: 40,      // cm
      armRadius: 60,          // cm — ay LED'i taşıyıcı kol yarıçapı
      sensorSea: -15,         // cm — deniz sensörü x konumu
      sensorLand: 20,         // cm — kara sensörü x konumu
      artX: 40,               // cm — yapay ışık kaynağının x konumu (kara sınırı)
      artH: 12                // cm — yapay ışık kaynağının yüksekliği
    },
    optics: {
      rhoSea: 0.74,           // deniz yüzeyi (parlak koyu mavi) efektif yansıtıcılık
      rhoLand: 0.085,         // kara yüzeyi (mat koyu zemin) efektif yansıtıcılık
      moonI: 50000,           // ay LED'i göreli ışık şiddeti (cd*)
      ambient: 0.0            // ortam (gökyüzü parıltısı) taban aydınlanması lx*
    },
    // Üç kademeli yapay kıyı aydınlatması (cd*)
    artLevels: [10750, 59500, 805000],
    // Üç ay ışığı geliş açısı (yüzey normaline göre, °). Açı büyüdükçe ışık yataylaşır.
    angles: [20, 40, 60],
    // Genişletilmiş model katsayıları (0 = temel Lambert modeli)
    extended: { ks: 0, beamM: 0, kc: 0 }
  };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /**
   * Ay ışığı kaynağının 3B konumu. θ yüzey normaliyle (düşeyle) yapılan açıdır.
   * Taşıyıcı kol kıyı çizgisine paralel düzlemde (y ekseni) döner; böylece deniz ve
   * kara sensörleri ay kaynağına eşit uzaklıkta kalır ve açının etkisi yalnızca
   * kosinüs yasası üzerinden yansır (kontrollü değişken tasarımı).
   */
  function moonPosition(theta, g) {
    const t = theta * DEG;
    return { x: 0, y: -g.armRadius * Math.sin(t), z: g.armRadius * Math.cos(t) };
  }

  /** Noktasal kaynağın (sx,sy,sz) yatay yüzeydeki P(x,y) noktasına verdiği aydınlanma */
  function pointIlluminance(I, sx, sy, sz, x, y) {
    const dx = sx - x, dy = sy - y, dz = sz;
    const d2 = dx * dx + dy * dy + dz * dz;
    const d = Math.sqrt(d2);
    const cos = dz / d;                       // Lambert kosinüs çarpanı
    return { E: cos > 0 ? (I * cos) / d2 : 0, cos, d };
  }

  /** Schlick yaklaşımıyla Fresnel yansıtma (su n≈1.33 → R0≈0.02) */
  function schlick(cosI, n) {
    const r0 = Math.pow((n - 1) / (n + 1), 2);
    return r0 + (1 - r0) * Math.pow(1 - Math.max(0, cosI), 5);
  }

  /**
   * Yüzeydeki bir noktada sensörün ölçeceği yansıyan aydınlanma.
   * surface: 'sea' | 'land'
   */
  function surfaceReading(x, y, surface, theta, artI, p) {
    const g = p.geometry, o = p.optics, ex = p.extended || {};
    const m = moonPosition(theta, g);
    const moon = pointIlluminance(o.moonI, m.x, m.y, m.z, x, y);
    const art = pointIlluminance(artI, g.artX, 0, g.artH, x, y);

    // LED ışınım açısı (yönlülük): yatay yönlenmiş yapay LED, cos^m ile zayıflar
    let artE = art.E;
    if (ex.beamM > 0) {
      const horiz = Math.abs(g.artX - x) / art.d;          // ışın ile yatay eksen arası kosinüs
      artE *= Math.pow(Math.max(horiz, 1e-6), ex.beamM);
    }

    // Sensör kosinüs yanıt hatası: eğik gelen ışına fazla/eksik tepki
    let moonE = moon.E;
    if (ex.kc) moonE *= 1 + ex.kc * (1 - moon.cos);

    const rho = surface === 'sea' ? o.rhoSea : o.rhoLand;
    let reading = rho * (moonE + artE) + o.ambient;

    // Speküler (Fresnel) bileşen — yalnızca su yüzeyi, eğik açılarda artar
    if (surface === 'sea' && ex.ks) {
      reading += ex.ks * schlick(moon.cos, 1.33) * moonE;
      reading += ex.ks * schlick(art.cos, 1.33) * artE;
    }
    return { reading, moonE, artE, moonCos: moon.cos, artCos: art.cos };
  }

  function contrast(eSea, eLand) {
    const s = eSea + eLand;
    return s === 0 ? 0 : (eSea - eLand) / s;
  }

  /** Tek bir koşul için simülasyon çıktısı */
  function simulate(theta, artI, params) {
    const p = params || DEFAULTS;
    const g = p.geometry;
    const sea = surfaceReading(g.sensorSea, 0, 'sea', theta, artI, p);
    const land = surfaceReading(g.sensorLand, 0, 'land', theta, artI, p);
    return {
      eSea: sea.reading, eLand: land.reading,
      C: contrast(sea.reading, land.reading),
      detail: { sea, land }
    };
  }

  /** Platform üzerinde ızgara aydınlanma haritası (ısı haritası için) */
  function illuminanceGrid(theta, artI, params, nx, ny) {
    const p = params || DEFAULTS, g = p.geometry;
    const L = g.platformLength, W = g.platformWidth;
    const out = []; let max = 0;
    for (let j = 0; j < ny; j++) {
      const row = [];
      const y = -W / 2 + (j + 0.5) * W / ny;
      for (let i = 0; i < nx; i++) {
        const x = -L / 2 + (i + 0.5) * L / nx;
        const r = surfaceReading(x, y, x < 0 ? 'sea' : 'land', theta, artI, p).reading;
        row.push(r); if (r > max) max = r;
      }
      out.push(row);
    }
    return { grid: out, max };
  }

  /** 3×3 deney matrisi (D1–D9) */
  function experimentMatrix(params) {
    const p = params || DEFAULTS;
    const list = []; let k = 1;
    p.angles.forEach((a, ai) => {
      p.artLevels.forEach((L, li) => {
        const s = simulate(a, L, p);
        list.push({ code: 'D' + k++, ai, li, angle: a, level: L, ...s });
      });
    });
    return list;
  }

  /* ----------------------------- İstatistik ----------------------------- */
  const stats = {
    mean: a => a.reduce((s, v) => s + v, 0) / (a.length || 1),
    sd(a) {
      if (a.length < 2) return 0;
      const m = stats.mean(a);
      return Math.sqrt(a.reduce((s, v) => s + (v - m) * (v - m), 0) / (a.length - 1));
    },
    pearson(x, y) {
      const mx = stats.mean(x), my = stats.mean(y);
      let n = 0, dx = 0, dy = 0;
      for (let i = 0; i < x.length; i++) {
        n += (x[i] - mx) * (y[i] - my); dx += (x[i] - mx) ** 2; dy += (y[i] - my) ** 2;
      }
      return dx && dy ? n / Math.sqrt(dx * dy) : 0;
    },
    /** Modelin belirleme katsayısı (y = gözlenen, f = tahmin) */
    r2(y, f) {
      const my = stats.mean(y);
      let ssr = 0, sst = 0;
      for (let i = 0; i < y.length; i++) { ssr += (y[i] - f[i]) ** 2; sst += (y[i] - my) ** 2; }
      return sst ? 1 - ssr / sst : 0;
    },
    /** Basit doğrusal regresyon y = a + b·x ve eğim için p-değeri (t-testi) */
    linreg(x, y) {
      const n = x.length, mx = stats.mean(x), my = stats.mean(y);
      let sxy = 0, sxx = 0;
      for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; }
      const b = sxx ? sxy / sxx : 0, a = my - b * mx;
      let sse = 0;
      for (let i = 0; i < n; i++) sse += (y[i] - a - b * x[i]) ** 2;
      const se = n > 2 && sxx ? Math.sqrt(sse / (n - 2) / sxx) : NaN;
      const t = se ? b / se : NaN;
      return { a, b, t, p: tTwoSided(t, n - 2) };
    }
  };

  /** Student-t iki yönlü p-değeri (düzenlenmiş beta fonksiyonu ile) */
  function tTwoSided(t, df) {
    if (!isFinite(t) || df <= 0) return NaN;
    const x = df / (df + t * t);
    return betaInc(x, df / 2, 0.5);
  }
  function lgamma(z) {
    const c = [76.18009172947146, -86.50532032941677, 24.01409824083091,
      -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    let x = z, y = z, tmp = x + 5.5; tmp -= (x + 0.5) * Math.log(tmp);
    let ser = 1.000000000190015;
    for (let j = 0; j < 6; j++) ser += c[j] / ++y;
    return -tmp + Math.log(2.5066282746310005 * ser / x);
  }
  function betaInc(x, a, b) {
    if (x <= 0) return 0; if (x >= 1) return 1;
    const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? bt * betacf(x, a, b) / a : 1 - bt * betacf(1 - x, b, a) / b;
  }
  function betacf(x, a, b) {
    let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap;
    if (Math.abs(d) < 1e-30) d = 1e-30; d = 1 / d; let h = d;
    for (let m = 1; m <= 200; m++) {
      const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
      d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30; c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30;
      d = 1 / d; h *= d * c;
      aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
      d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30; c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30;
      d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < 3e-7) break;
    }
    return h;
  }

  /**
   * Doğrulama: simülasyon ↔ fiziksel ölçüm eşleştirmesi ve hata metrikleri
   * physical: { D1: { reps:[{eSea,eLand},...], cDirect:number|null }, ... }
   */
  function validate(params, physical) {
    const sims = experimentMatrix(params);
    const rows = sims.map(s => {
      const ph = physical[s.code] || {};
      const reps = (ph.reps || []).filter(r => isFinite(r.eSea) && isFinite(r.eLand) && (r.eSea + r.eLand) > 0);
      let cFiz = null, cSd = null, eSea = null, eLand = null, n = 0;
      if (reps.length) {
        const cs = reps.map(r => contrast(r.eSea, r.eLand));
        cFiz = stats.mean(cs); cSd = stats.sd(cs); n = reps.length;
        eSea = stats.mean(reps.map(r => r.eSea)); eLand = stats.mean(reps.map(r => r.eLand));
      } else if (ph.cDirect !== null && ph.cDirect !== undefined && isFinite(ph.cDirect)) {
        cFiz = +ph.cDirect; n = 0;
      }
      const abs = cFiz === null ? null : Math.abs(s.C - cFiz);
      const pct = cFiz === null || Math.abs(cFiz) < 1e-3 ? null : abs / Math.abs(cFiz) * 100;
      return { ...s, cFiz, cSd, n, eSeaFiz: eSea, eLandFiz: eLand, abs, pct, source: reps.length ? 'sensor' : (cFiz !== null ? 'manual' : 'none') };
    });
    const ok = rows.filter(r => r.cFiz !== null);
    const y = ok.map(r => r.cFiz), f = ok.map(r => r.C);
    const summary = ok.length ? {
      n: ok.length,
      mae: stats.mean(ok.map(r => r.abs)),
      rmse: Math.sqrt(stats.mean(ok.map(r => r.abs * r.abs))),
      mape: stats.mean(ok.filter(r => r.pct !== null).map(r => r.pct)),
      bias: stats.mean(ok.map(r => r.C - r.cFiz)),
      // Kontrast büyüklüğü sapması: <0 ise model kontrastın şiddetini olduğundan küçük tahmin ediyor
      magBias: stats.mean(ok.map(r => Math.abs(r.C) - Math.abs(r.cFiz))),
      r: stats.pearson(f, y),
      r2: stats.r2(y, f),
      worst: ok.reduce((a, b) => (b.abs > a.abs ? b : a)),
      best: ok.reduce((a, b) => (b.abs < a.abs ? b : a)),
      // Araştırma Sorusu 4: hata ~ açı ve hata ~ yapay ışık ilişkisi
      angleReg: stats.linreg(ok.map(r => r.angle), ok.map(r => r.abs)),
      levelReg: stats.linreg(ok.map(r => r.li + 1), ok.map(r => r.abs))
    } : null;
    return { rows, summary };
  }

  /* ----------------------- Kalibrasyon (Nelder–Mead) ----------------------- */
  function nelderMead(f, x0, step, iters) {
    const n = x0.length;
    let simplex = [x0.slice()];
    for (let i = 0; i < n; i++) { const x = x0.slice(); x[i] += step[i]; simplex.push(x); }
    let vals = simplex.map(f);
    for (let it = 0; it < (iters || 400); it++) {
      const idx = vals.map((v, i) => i).sort((a, b) => vals[a] - vals[b]);
      simplex = idx.map(i => simplex[i]); vals = idx.map(i => vals[i]);
      const c = new Array(n).fill(0);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) c[j] += simplex[i][j] / n;
      const w = simplex[n];
      const xr = c.map((v, j) => v + (v - w[j])); const fr = f(xr);
      if (fr < vals[0]) {
        const xe = c.map((v, j) => v + 2 * (v - w[j])); const fe = f(xe);
        if (fe < fr) { simplex[n] = xe; vals[n] = fe; } else { simplex[n] = xr; vals[n] = fr; }
      } else if (fr < vals[n - 1]) { simplex[n] = xr; vals[n] = fr; }
      else {
        const xc = c.map((v, j) => v + 0.5 * (w[j] - v)); const fc = f(xc);
        if (fc < vals[n]) { simplex[n] = xc; vals[n] = fc; }
        else {
          for (let i = 1; i <= n; i++) { simplex[i] = simplex[i].map((v, j) => simplex[0][j] + 0.5 * (v - simplex[0][j])); vals[i] = f(simplex[i]); }
        }
      }
    }
    const best = vals.indexOf(Math.min(...vals));
    return { x: simplex[best], fx: vals[best] };
  }

  /**
   * Genişletilmiş modelin katsayılarını (ρ_deniz, ρ_kara, k_s, m, k_c)
   * fiziksel ölçümlere en küçük kareler yöntemiyle uydurur.
   */
  function calibrate(params, physical, opts) {
    const o = Object.assign({ fitRho: true, fitSpec: true, fitBeam: true, fitCos: true }, opts);
    const base = clone(params);
    const keys = [];
    if (o.fitRho) keys.push(['optics', 'rhoSea', 0.05, 0.01, 1], ['optics', 'rhoLand', 0.01, 0.005, 1]);
    if (o.fitSpec) keys.push(['extended', 'ks', 0.3, 0, 5]);
    if (o.fitBeam) keys.push(['extended', 'beamM', 0.5, 0, 6]);
    if (o.fitCos) keys.push(['extended', 'kc', 0.1, -0.9, 2]);
    const apply = (x) => {
      const p = clone(base);
      keys.forEach((k, i) => { p[k[0]][k[1]] = Math.min(k[4], Math.max(k[3], x[i])); });
      return p;
    };
    const loss = (x) => {
      const v = validate(apply(x), physical);
      return v.summary ? v.summary.rmse : 1e9;
    };
    const x0 = keys.map(k => base[k[0]][k[1]] || k[2] / 2);
    let r = nelderMead(loss, x0, keys.map(k => k[2]), 600);
    r = nelderMead(loss, r.x, keys.map(k => k[2] / 4), 600);   // yeniden başlatma
    return { params: apply(r.x), rmse: r.fx, keys: keys.map(k => k[1]) };
  }

  global.CarettaModel = {
    DEFAULTS, clone, moonPosition, simulate, illuminanceGrid, experimentMatrix,
    contrast, validate, calibrate, stats, schlick, nelderMead
  };
  if (typeof module !== 'undefined') module.exports = global.CarettaModel;
})(typeof window !== 'undefined' ? window : globalThis);
