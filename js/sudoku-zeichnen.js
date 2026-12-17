// Sudoku: Spielfeld als SVG (Regionen, Käfige, Punkte, Zeichen, Ziffern, Notizen).
import { variante, rasterMasse, hyperFenster, diagonalen, zeichen } from './sudoku-logic.js?v=mxrj9wv8';

export const S = 100; // Zellgröße im SVG
const RAND = 5;

const FARBEN = ['#ffcfc9', '#ffe0ad', '#fff2a1', '#d2efbd', '#c2ebe4', '#cddfff', '#e0d2ff', '#ffd0ea', '#e8dcc6'];
const GRUND = '#fffaf0';

const pos = (i, cols) => [Math.floor(i / cols), i % cols];

/**
 * p: Rätsel (v, regionen, kaefige, rel, par, vorgaben; optional rows/cols für Beispiele)
 * z: { werte, notizen, auswahl, falsch:Set, konflikt:Set, hinweis, texte:{i:{t,f}} }
 */
export function zeichneBrett(p, z = {}) {
  const v = variante(p.v);
  const { rows, cols } = p.rows ? p : rasterMasse(v);
  const n = p.n || v.n;
  const reg = p.regionen;
  const aktiv = (r, c) => r >= 0 && c >= 0 && r < rows && c < cols && reg[r * cols + c] >= 0;
  const werte = z.werte || p.vorgaben || [];
  const teile = [];
  const W = cols * S, H = rows * S;
  teile.push(`<svg class="su-svg" viewBox="${-RAND} ${-RAND} ${W + 2 * RAND} ${H + 2 * RAND}" xmlns="http://www.w3.org/2000/svg">`);

  // --- Zellhintergründe ---
  const fuellung = new Array(rows * cols).fill(GRUND);
  if (v.chaos || p.bunt) {
    const ids = [...new Set(reg.filter((g) => g >= 0))].sort((a, b) => a - b);
    reg.forEach((g, i) => { if (g >= 0) fuellung[i] = FARBEN[ids.indexOf(g) % FARBEN.length]; });
  }
  if (v.fenster && !p.rows) for (const f of hyperFenster()) for (const i of f) fuellung[i] = '#cfe1ff';
  if (v.diagonalen && !p.rows) for (const d of diagonalen()) for (const i of d) fuellung[i] = '#ffe6bd';
  if (p.faerben) for (const [i, f] of Object.entries(p.faerben)) fuellung[i] = f;

  const auswahl = z.auswahl ?? -1;
  const selWert = auswahl >= 0 ? werte[auswahl] : 0;
  const nahe = new Set(z.nahe || []);
  let bg = '';
  for (let i = 0; i < rows * cols; i++) {
    if (reg[i] < 0) continue;
    const [r, c] = pos(i, cols);
    bg += `<rect x="${c * S}" y="${r * S}" width="${S}" height="${S}" fill="${fuellung[i]}"/>`;
    let hl = null;
    if (i === auswahl) hl = '#f5c542c0';
    else if (z.falsch && z.falsch.has(i)) hl = '#ff4d5e55';
    else if (z.hinweis === i) hl = '#5dd38a88';
    else if (selWert && werte[i] === selWert) hl = '#f5c54270';
    else if (nahe.has(i)) hl = '#c9a24a30';
    if (hl) bg += `<rect x="${c * S}" y="${r * S}" width="${S}" height="${S}" fill="${hl}"/>`;
  }
  teile.push(`<g>${bg}</g>`);

  // --- Gerade/Ungerade-Markierungen ---
  if (p.par) {
    let m = '';
    p.par.forEach((q, i) => {
      if (!q || reg[i] < 0) return;
      const [r, c] = pos(i, cols);
      if (q === 1) m += `<rect x="${c * S + 13}" y="${r * S + 13}" width="${S - 26}" height="${S - 26}" rx="8" class="su-gerade"/>`;
      else m += `<circle cx="${c * S + S / 2}" cy="${r * S + S / 2}" r="${S * 0.38}" class="su-ungerade"/>`;
    });
    teile.push(`<g>${m}</g>`);
  }

  // --- Diagonalen beim X-Sudoku ---
  if (v.diagonalen && !p.rows) {
    teile.push(`<path d="M0 0L${W} ${H}M${W} 0L0 ${H}" class="su-diag"/>`);
  }

  // --- Gitterlinien ---
  let duenn = '', dick = '';
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!aktiv(r, c)) continue;
      const i = r * cols + c;
      const x = c * S, y = r * S;
      // rechts
      if (!aktiv(r, c + 1) || reg[i + 1] !== reg[i]) dick += `M${x + S} ${y}v${S}`;
      else duenn += `M${x + S} ${y}v${S}`;
      // unten
      if (!aktiv(r + 1, c) || reg[i + cols] !== reg[i]) dick += `M${x} ${y + S}h${S}`;
      else duenn += `M${x} ${y + S}h${S}`;
      if (!aktiv(r, c - 1)) dick += `M${x} ${y}v${S}`;
      if (!aktiv(r - 1, c)) dick += `M${x} ${y}h${S}`;
    }
  }
  teile.push(`<path d="${duenn}" class="su-duenn"/><path d="${dick}" class="su-dick"/>`);

  // --- Killer-Käfige ---
  if (p.kaefige) {
    const d = 9;
    let pfad = '', summen = '';
    for (const k of p.kaefige) {
      const inK = new Set(k.z);
      const drin = (r, c) => r >= 0 && c >= 0 && r < rows && c < cols && inK.has(r * cols + c);
      for (const i of k.z) {
        const [r, c] = pos(i, cols);
        const x = c * S, y = r * S;
        // Ende einer Kante: Nachbar im Käfig → bis zur Grenze (und bei Innenecke darüber hinaus), sonst eingerückt
        const ende = (nb, diag) => (nb ? (diag ? -d : 0) : d);
        if (!drin(r - 1, c)) pfad += `M${x + ende(drin(r, c - 1), drin(r - 1, c - 1))} ${y + d}H${x + S - ende(drin(r, c + 1), drin(r - 1, c + 1))}`;
        if (!drin(r + 1, c)) pfad += `M${x + ende(drin(r, c - 1), drin(r + 1, c - 1))} ${y + S - d}H${x + S - ende(drin(r, c + 1), drin(r + 1, c + 1))}`;
        if (!drin(r, c - 1)) pfad += `M${x + d} ${y + ende(drin(r - 1, c), drin(r - 1, c - 1))}V${y + S - ende(drin(r + 1, c), drin(r + 1, c - 1))}`;
        if (!drin(r, c + 1)) pfad += `M${x + S - d} ${y + ende(drin(r - 1, c), drin(r - 1, c + 1))}V${y + S - ende(drin(r + 1, c), drin(r + 1, c + 1))}`;
      }
      const erste = Math.min(...k.z);
      const [r, c] = pos(erste, cols);
      summen += `<text x="${c * S + 5}" y="${r * S + 25}" class="su-summe">${k.s}</text>`;
    }
    teile.push(`<path d="${pfad}" class="su-kaefig"/>${summen}`);
  }

  // --- Ziffern und Notizen ---
  const gross = n >= 16 ? 54 : 64;
  let txt = '';
  for (let i = 0; i < rows * cols; i++) {
    if (reg[i] < 0) continue;
    const [r, c] = pos(i, cols);
    const cx = c * S + S / 2, cy = r * S + S / 2;
    const eigen = z.texte && z.texte[i];
    if (eigen) {
      txt += `<text x="${cx}" y="${cy + gross * 0.35}" font-size="${gross}" class="su-ziffer ${eigen.f || 'beispiel'}">${eigen.t}</text>`;
      continue;
    }
    const w = werte[i];
    if (w) {
      const vorgabe = p.vorgaben && p.vorgaben[i];
      let k = vorgabe ? 'vorgabe' : 'eingabe';
      if (!vorgabe && z.konflikt && z.konflikt.has(i)) k += ' konflikt';
      if (!vorgabe && z.falsch && z.falsch.has(i)) k += ' konflikt';
      if (!vorgabe && z.hinweis === i) k += ' tipp';
      else if (!vorgabe && z.partner && z.partner.has(i)) k += ' partner';
      txt += `<text x="${cx}" y="${cy + gross * 0.35}" font-size="${gross}" class="su-ziffer ${k}">${zeichen(w)}</text>`;
    } else if (z.notizen && z.notizen[i]) {
      const spalten = n === 4 ? 2 : n === 6 ? 3 : n === 16 ? 4 : 3;
      const zeilen = Math.ceil(n / spalten);
      const fs = n >= 16 ? 19 : 25;
      const oben = p.kaefige ? 14 : 4;
      const hoehe = (S - oben - 6) / zeilen, breite = (S - 12) / spalten;
      for (let w2 = 1; w2 <= n; w2++) {
        if (!(z.notizen[i] & (1 << w2))) continue;
        const zr = Math.floor((w2 - 1) / spalten), zc = (w2 - 1) % spalten;
        const nx = c * S + 6 + breite * (zc + 0.5);
        const ny = r * S + oben + hoehe * (zr + 0.5) + fs * 0.36;
        const gleich = selWert === w2 ? ' gleich' : '';
        txt += `<text x="${nx}" y="${ny}" font-size="${fs}" class="su-notiz${gleich}">${zeichen(w2)}</text>`;
      }
    }
  }
  teile.push(txt);

  // --- Beziehungen zwischen Nachbarn (über den Linien) ---
  if (p.rel) {
    let r2 = '';
    for (const [a, b, t] of p.rel) {
      if (t === 'o') continue;
      const [ra, ca] = pos(a, cols), [rb, cb] = pos(b, cols);
      const waag = ra === rb;
      const mx = waag ? Math.max(ca, cb) * S : ca * S + S / 2;
      const my = waag ? ra * S + S / 2 : Math.max(ra, rb) * S;
      if (t === 'w' || t === 's') {
        r2 += `<circle cx="${mx}" cy="${my}" r="10" class="su-punkt ${t === 's' ? 'schwarz' : 'weiss'}"/>`;
      } else if (t === '<') {
        // Spitze zeigt zur kleineren Zahl (a)
        const k = 9, l = 12;
        let d;
        if (waag) { const s = ca < cb ? 1 : -1; d = `M${mx + s * k} ${my - l}L${mx - s * k} ${my}L${mx + s * k} ${my + l}`; }
        else { const s = ra < rb ? 1 : -1; d = `M${mx - l} ${my + s * k}L${mx} ${my - s * k}L${mx + l} ${my + s * k}`; }
        r2 += `<path d="${d}" class="su-zeichen-halo"/><path d="${d}" class="su-zeichen"/>`;
      }
    }
    teile.push(r2);
  }

  teile.push('</svg>');
  return teile.join('');
}
