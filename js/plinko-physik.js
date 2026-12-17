// Physik für Plinko: Schwerkraft, Abpraller an runden Nägeln, Seitenwände und Fächer.
// Längen in Nagelabständen (Abstand zweier Nägel einer Reihe = 1), Zeit in Sekunden.
// Feste Schrittweite, damit Browser und Tests (tools/plinko-test.mjs) genau gleich rechnen.
// Der Zufall steckt nur in winzigen Unebenheiten: Startpunkt und Abprallwinkel streuen ein wenig,
// den Rest erledigt die Physik.

export const PHYSIK = {
  zeile: 0.86, // senkrechter Abstand der Reihen
  nagelR: 0.09,
  kugelR: 0.22,
  schwerkraft: 32,
  abprall: 0.45, // Stoßzahl am Nagel
  reibung: 0.6, // Reibungszahl beim Stoß (Coulomb: Tangentialimpuls höchstens reibung × Normalimpuls)
  streuung: 0.16, // maximale zufällige Drehung der Stoßnormale (Bogenmaß)
  luft: 0.8, // Luftwiderstand pro Sekunde
  startHoehe: 0.9, // Start über der ersten Reihe
  startStreuung: 0.08,
  dt: 1 / 480,
};

/** Zufallszahl in [0, 1) aus dem Kryptogenerator. */
const buf = new Uint32Array(64);
let pos = buf.length;
export function kryptoZufall() {
  if (pos >= buf.length) {
    globalThis.crypto.getRandomValues(buf);
    pos = 0;
  }
  return buf[pos++] / 0x100000000;
}

export const nagelX = (r, j) => j - (r + 2) / 2;
export const nagelY = (r) => r * PHYSIK.zeile;
/** Oberkante der Fächer: knapp unter der letzten Reihe. */
export const fachOben = (reihen) => nagelY(reihen - 1) + 0.55;
export const fachMitte = (reihen, k) => k - reihen / 2;

export function neueKugel(zufall = kryptoZufall) {
  return {
    x: (zufall() * 2 - 1) * PHYSIK.startStreuung,
    y: -PHYSIK.startHoehe,
    vx: 0,
    vy: 0,
    fach: null,
  };
}

/**
 * Ein Zeitschritt. Ruft beiTreffer(r, j, staerke) für jeden Nagelkontakt auf.
 * Gibt das Fach zurück, sobald die Kugel unten angekommen ist, sonst null.
 */
export function schritt(k, reihen, zufall = kryptoZufall, beiTreffer = null) {
  const { dt, schwerkraft, nagelR, kugelR, abprall, reibung, streuung, luft, zeile } = PHYSIK;
  k.vy += schwerkraft * dt;
  const daempf = 1 - luft * dt;
  k.vx *= daempf;
  k.vy *= daempf;
  k.x += k.vx * dt;
  k.y += k.vy * dt;

  // Nägel in der Nähe (nur die Reihe direkt über und unter der Kugel)
  const rMitte = Math.round(k.y / zeile);
  const minAbst = nagelR + kugelR;
  for (let r = Math.max(0, rMitte - 1); r <= Math.min(reihen - 1, rMitte + 1); r++) {
    const ny = nagelY(r);
    if (Math.abs(k.y - ny) > minAbst) continue;
    const jMitte = Math.round(k.x + (r + 2) / 2);
    for (let j = Math.max(0, jMitte - 1); j <= Math.min(r + 2, jMitte + 1); j++) {
      const dx = k.x - nagelX(r, j);
      const dy = k.y - ny;
      const d2 = dx * dx + dy * dy;
      if (d2 >= minAbst * minAbst) continue;
      const d = Math.sqrt(d2) || 1e-6;
      // Stoßnormale mit leichter zufälliger Unebenheit
      const w = (zufall() * 2 - 1) * streuung;
      const c = Math.cos(w);
      const s = Math.sin(w);
      let nx = (dx / d) * c - (dy / d) * s;
      let ny2 = (dx / d) * s + (dy / d) * c;
      // Kugel aus dem Nagel schieben (entlang der echten Normale)
      k.x = nagelX(r, j) + (dx / d) * minAbst;
      k.y = ny + (dy / d) * minAbst;
      const vn = k.vx * nx + k.vy * ny2;
      if (vn < 0) {
        const tx = -ny2;
        const ty = nx;
        const vt = k.vx * tx + k.vy * ty;
        const vnNeu = -vn * abprall;
        // Reibung nur bei echten Stößen; eine rollende Kugel bleibt nie oben auf einem Nagel liegen.
        const maxReib = -vn > 0.6 ? reibung * (1 + abprall) * -vn : 0;
        const vtNeu = Math.abs(vt) <= maxReib ? 0 : vt - Math.sign(vt) * maxReib;
        k.vx = nx * vnNeu + tx * vtNeu;
        k.vy = ny2 * vnNeu + ty * vtNeu;
        if (beiTreffer) beiTreffer(r, j, -vn);
      }
    }
  }

  // Seitenwände entlang der äußeren Nägel
  const reihe = Math.max(0, Math.min(reihen - 1, k.y / zeile));
  const rand = (reihe + 2) / 2 + 0.5 - kugelR;
  if (k.x < -rand) {
    k.x = -rand;
    if (k.vx < 0) k.vx = -k.vx * abprall;
  } else if (k.x > rand) {
    k.x = rand;
    if (k.vx > 0) k.vx = -k.vx * abprall;
  }

  if (k.y >= fachOben(reihen)) {
    k.fach = Math.max(0, Math.min(reihen, Math.round(k.x + reihen / 2)));
    return k.fach;
  }
  return null;
}

/** Simuliert eine Kugel komplett und gibt das Fach zurück. */
export function simuliere(reihen, zufall = kryptoZufall) {
  const k = neueKugel(zufall);
  for (let i = 0; i < 200000; i++) {
    const f = schritt(k, reihen, zufall);
    if (f !== null) return f;
  }
  return Math.max(0, Math.min(reihen, Math.round(k.x + reihen / 2)));
}
