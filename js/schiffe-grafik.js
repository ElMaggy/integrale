// Schiffe versenken: Draufsicht der Schiffe als SVG, für jeden Typ eigen.
// Gezeichnet waagerecht mit dem Bug nach rechts, 100 Einheiten je Feld. Hochkant wird gedreht (Bug nach unten).
import { FLOTTE } from './schiffe-regeln.js?v=mxrcyb8y';

/** Rumpf von oben: hinten stumpf, vorne spitz. b = halbe Breite (Mitte bei y = 50). */
function rumpf(W, b, spitze = 70) {
  const o = 50 - b;
  const u = 50 + b;
  return `M12 ${o + 8} Q12 ${o} 24 ${o} L${W - spitze} ${o} Q${W - 22} ${o + 2} ${W - 6} 50 Q${W - 22} ${u - 2} ${W - spitze} ${u} L24 ${u} Q12 ${u} 12 ${u - 8} Z`;
}

/** Geschützturm bei x, Rohre zeigen nach vorne (rechts) oder hinten. */
function turm(x, vorne = true, rohre = 2) {
  const r = vorne ? 1 : -1;
  const laenge = 30;
  let s = '';
  const abst = rohre === 3 ? [-6, 0, 6] : rohre === 2 ? [-4, 4] : [0];
  for (const d of abst) s += `<rect class="rohr" x="${vorne ? x : x - laenge}" y="${50 + d - 1.6}" width="${laenge}" height="3.2" rx="1.2"/>`;
  return `${s}<circle class="turm" cx="${x}" cy="50" r="11"/><circle class="turm-licht" cx="${x - 3 * r}" cy="47" r="4"/>`;
}

function schornstein(x, y = 50) {
  return `<ellipse class="schlot" cx="${x}" cy="${y}" rx="8" ry="6.5"/><ellipse class="schlot-loch" cx="${x}" cy="${y}" rx="4.5" ry="3.4"/>`;
}

function flugzeug(x, y) {
  return `<path class="flieger" d="M${x + 12} ${y} L${x - 4} ${y - 2} L${x - 2} ${y - 12} L${x - 7} ${y - 12} L${x - 10} ${y - 2} L${x - 14} ${y - 2} L${x - 16} ${y - 6} L${x - 18} ${y - 6} L${x - 17} ${y} L${x - 18} ${y + 6} L${x - 16} ${y + 6} L${x - 14} ${y + 2} L${x - 10} ${y + 2} L${x - 7} ${y + 12} L${x - 2} ${y + 12} L${x - 4} ${y + 2} Z"/>`;
}

const ZEICHNEN = {
  // Flugzeugträger: breites, flaches Flugdeck mit Mittellinie, Insel an der Seite, Flugzeuge
  0(W) {
    const deck = `M16 22 L${W - 90} 20 Q${W - 30} 22 ${W - 10} 50 Q${W - 30} 78 ${W - 90} 80 L16 78 Q8 78 8 70 L8 30 Q8 22 16 22 Z`;
    let s = `<path class="rumpf" d="${deck}"/><path class="flugdeck" d="M22 28 L${W - 92} 27 Q${W - 40} 30 ${W - 24} 50 Q${W - 40} 70 ${W - 92} 73 L22 72 Z"/>`;
    s += `<line class="markierung" x1="34" y1="50" x2="${W - 50}" y2="50" stroke-dasharray="16 12"/>`;
    s += `<line class="markierung" x1="40" y1="64" x2="${W * 0.55}" y2="36"/>`;
    s += `<rect class="aufbau" x="${W * 0.6}" y="13" width="60" height="16" rx="3"/>${schornstein(W * 0.6 + 44, 21)}`;
    s += flugzeug(W * 0.25, 58) + flugzeug(W * 0.42, 40) + flugzeug(W * 0.8, 58);
    return s;
  },
  // Schlachtschiff: drei Türme, großer Aufbau mit Schornstein
  1(W) {
    let s = `<path class="rumpf" d="${rumpf(W, 30, 90)}"/><path class="deck" d="${rumpf(W, 24, 96)}"/>`;
    s += turm(W - 120, true, 3) + turm(W - 175, true, 3) + turm(70, false, 3);
    s += `<rect class="aufbau" x="${W * 0.36}" y="34" width="${W * 0.2}" height="32" rx="6"/><rect class="aufbau-hell" x="${W * 0.38}" y="40" width="${W * 0.08}" height="20" rx="3"/>`;
    s += schornstein(W * 0.31);
    return s;
  },
  // Kreuzer: zwei Türme, Aufbau, zwei Schornsteine
  2(W) {
    let s = `<path class="rumpf" d="${rumpf(W, 26, 80)}"/><path class="deck" d="${rumpf(W, 20, 86)}"/>`;
    s += turm(W - 95, true, 2) + turm(60, false, 2);
    s += `<rect class="aufbau" x="${W * 0.38}" y="37" width="${W * 0.2}" height="26" rx="5"/>`;
    s += schornstein(W * 0.33) + schornstein(W * 0.64);
    return s;
  },
  // U-Boot: Zigarrenform, Turm mit Sehrohr, Ruder am Heck
  3(W) {
    let s = `<path class="ruder" d="M8 36 L28 44 L28 56 L8 64 Z"/>`;
    s += `<path class="uboot" d="M22 50 Q22 30 60 29 L${W - 70} 29 Q${W - 8} 32 ${W - 8} 50 Q${W - 8} 68 ${W - 70} 71 L60 71 Q22 70 22 50 Z"/>`;
    s += `<path class="uboot-licht" d="M50 40 L${W - 80} 38 Q${W - 30} 41 ${W - 26} 48 L50 46 Z"/>`;
    s += `<rect class="uboot-turm" x="${W * 0.46}" y="40" width="54" height="20" rx="10"/><circle class="sehrohr" cx="${W * 0.46 + 40}" cy="50" r="3.5"/>`;
    return s;
  },
  // Zerstörer: schlank, ein Turm vorne, kleiner Aufbau, Schornstein
  4(W) {
    let s = `<path class="rumpf" d="${rumpf(W, 22, 70)}"/><path class="deck" d="${rumpf(W, 16, 76)}"/>`;
    s += turm(W - 70, true, 1);
    s += `<rect class="aufbau" x="${W * 0.36}" y="39" width="44" height="22" rx="5"/>`;
    s += schornstein(W * 0.3);
    s += `<rect class="rohr" x="34" y="44" width="22" height="12" rx="2"/>`;
    return s;
  },
};

/** SVG eines Schiffs. typ: Index in FLOTTE, quer: waagerecht. */
export function schiffSvg(typ, quer = true) {
  const L = FLOTTE[typ]?.laenge ?? 3;
  const W = L * 100;
  const inhalt = (ZEICHNEN[typ] ?? ZEICHNEN[2])(W);
  if (quer) return `<svg class="sv-svg" viewBox="0 0 ${W} 100" preserveAspectRatio="none" aria-hidden="true">${inhalt}</svg>`;
  return `<svg class="sv-svg" viewBox="0 0 100 ${W}" preserveAspectRatio="none" aria-hidden="true"><g transform="translate(100 0) rotate(90)">${inhalt}</g></svg>`;
}

/** Welcher Flottentyp passt zu dieser Länge? (für Schiffe ohne bekannten Index) */
export function typFuerLaenge(laenge, belegt = new Set()) {
  const i = FLOTTE.findIndex((t, j) => t.laenge === laenge && !belegt.has(j));
  return i < 0 ? FLOTTE.findIndex((t) => t.laenge === laenge) : i;
}
