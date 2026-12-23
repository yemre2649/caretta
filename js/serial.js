/* Caretta Digital Twin — Arduino Web Serial bağlantısı
 * Beklenen satır biçimi (caretta_sensor.ino):  DATA,<E_deniz_lux>,<E_kara_lux>
 * Diğer satırlar (# ile başlayan bilgi satırları vb.) günlüğe yazılır. */
(function (global) {
  'use strict';
  const S = { port: null, reader: null, buffer: [], onSample: null, onLog: null, connected: false };

  S.supported = () => 'serial' in navigator;

  S.connect = async function (baud) {
    if (!S.supported()) throw new Error('Bu tarayıcı Web Serial desteklemiyor. Chrome veya Edge kullanın.');
    S.port = await navigator.serial.requestPort();
    await S.port.open({ baudRate: baud || 9600 });
    S.connected = true;
    const dec = new TextDecoderStream();
    S.port.readable.pipeTo(dec.writable).catch(() => {});
    S.reader = dec.readable.getReader();
    let line = '';
    (async () => {
      try {
        while (true) {
          const { value, done } = await S.reader.read();
          if (done) break;
          line += value;
          let i;
          while ((i = line.indexOf('\n')) >= 0) {
            const l = line.slice(0, i).trim(); line = line.slice(i + 1);
            if (l) handle(l);
          }
        }
      } catch (e) { S.onLog && S.onLog('Hata: ' + e.message); }
      S.connected = false;
    })();
  };

  function handle(l) {
    const p = l.split(',');
    if (p[0] === 'DATA' && p.length >= 3) {
      const s = { eSea: parseFloat(p[1]), eLand: parseFloat(p[2]), t: Date.now() };
      if (isFinite(s.eSea) && isFinite(s.eLand)) {
        S.buffer.push(s); if (S.buffer.length > 1000) S.buffer.shift();
        S.onSample && S.onSample(s);
      }
    } else S.onLog && S.onLog(l);
  }

  S.average = function (n) {
    const arr = S.buffer.slice(-n);
    if (!arr.length) return null;
    return { eSea: arr.reduce((a, s) => a + s.eSea, 0) / arr.length, eLand: arr.reduce((a, s) => a + s.eLand, 0) / arr.length, n: arr.length };
  };

  S.disconnect = async function () {
    try { if (S.reader) await S.reader.cancel(); } catch (e) {}
    try { if (S.port) await S.port.close(); } catch (e) {}
    S.connected = false; S.port = null;
  };

  // Test ve demo amaçlı: dışarıdan satır beslemek için
  S._feed = handle;
  global.CarettaSerial = S;
})(window);
