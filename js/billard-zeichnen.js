// Zeichnet Tisch, Kugeln, Queue und Hilfslinien auf ein Canvas.
// Auf schmalen Hochkant-Bildschirmen wird der Tisch um 90° gedreht dargestellt.
import { W, H, R, TASCHEN, BANDEN } from './billard-physik.js?v=mxq4d75h';

const RAND = 15; // Holzrahmen in cm
const X0 = -RAND;
const Y0 = -RAND;
const X1 = W + RAND;
const Y1 = H + RAND;

export const FARBEN = {
  1: '#f2c200', 2: '#1747c9', 3: '#d4211c', 4: '#5c2a8a', 5: '#ef7310', 6: '#178a3a', 7: '#7d1c1c', 8: '#111111',
};
export const farbeVon = (n) => FARBEN[n > 8 ? n - 8 : n] ?? '#fff';

export class Zeichner {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.gedreht = false;
    this.s = 1;
    this.dpr = 1;
    this.tischBild = null;
  }

  /** Größe an den verfügbaren Platz anpassen. */
  anpassen(breite, maxHoehe, gedreht) {
    this.gedreht = gedreht;
    const vw = gedreht ? Y1 - Y0 : X1 - X0;
    const vh = gedreht ? X1 - X0 : Y1 - Y0;
    this.s = Math.min(breite / vw, maxHoehe / vh);
    this.dpr = Math.min(3, window.devicePixelRatio || 1);
    const cssW = Math.floor(vw * this.s);
    const cssH = Math.floor(vh * this.s);
    this.canvas.style.width = `${cssW}px`;
    this.canvas.style.height = `${cssH}px`;
    this.canvas.width = Math.floor(cssW * this.dpr);
    this.canvas.height = Math.floor(cssH * this.dpr);
    this.tischBild = null;
  }

  /** Transformation Welt (cm) → Canvas-Pixel. */
  welt(ctx = this.ctx) {
    const k = this.s * this.dpr;
    if (this.gedreht) ctx.setTransform(0, -k, k, 0, -Y0 * k, X1 * k);
    else ctx.setTransform(k, 0, 0, k, -X0 * k, -Y0 * k);
  }

  /** Bildschirmpunkt (relativ zum Canvas, CSS-Pixel) → Welt. */
  inWelt(px, py) {
    if (this.gedreht) return { x: X1 - py / this.s, y: px / this.s + Y0 };
    return { x: px / this.s + X0, y: py / this.s + Y0 };
  }

  tischVorzeichnen() {
    const c = document.createElement('canvas');
    c.width = this.canvas.width;
    c.height = this.canvas.height;
    const ctx = c.getContext('2d');
    this.welt(ctx);

    // Holzrahmen
    const holz = ctx.createLinearGradient(0, Y0, 0, Y1);
    holz.addColorStop(0, '#6b3414');
    holz.addColorStop(0.5, '#4a200b');
    holz.addColorStop(1, '#2e1305');
    ctx.fillStyle = holz;
    rundRechteck(ctx, X0, Y0, X1 - X0, Y1 - Y0, 7);
    ctx.fill();
    ctx.strokeStyle = '#f5c542';
    ctx.lineWidth = 0.7;
    rundRechteck(ctx, X0 + 1.4, Y0 + 1.4, X1 - X0 - 2.8, Y1 - Y0 - 2.8, 6);
    ctx.stroke();

    // Bandenbereich und Tuch
    ctx.fillStyle = '#08502a';
    ctx.fillRect(-4.5, -4.5, W + 9, H + 9);
    const tuch = ctx.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, W * 0.62);
    tuch.addColorStop(0, '#1d9a55');
    tuch.addColorStop(1, '#0b6233');
    ctx.fillStyle = tuch;
    ctx.fillRect(0, 0, W, H);

    // Kopflinie und Fußpunkt
    ctx.strokeStyle = '#ffffff22';
    ctx.lineWidth = 0.3;
    ctx.beginPath();
    ctx.moveTo(W / 4, 0);
    ctx.lineTo(W / 4, H);
    ctx.stroke();
    ctx.fillStyle = '#ffffff44';
    for (const x of [W / 4, (W * 3) / 4]) {
      ctx.beginPath();
      ctx.arc(x, H / 2, 0.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Taschen
    for (const t of TASCHEN) {
      const r = t.r + 0.4;
      ctx.fillStyle = '#c9a032';
      ctx.beginPath();
      ctx.arc(t.x, t.y, r + 1.1, 0, Math.PI * 2);
      ctx.fill();
      const loch = ctx.createRadialGradient(t.x, t.y, 0, t.x, t.y, r);
      loch.addColorStop(0, '#000');
      loch.addColorStop(1, '#1a1a1a');
      ctx.fillStyle = loch;
      ctx.beginPath();
      ctx.arc(t.x, t.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Banden
    for (const p of BANDEN) {
      ctx.fillStyle = '#0d7a3e';
      ctx.beginPath();
      ctx.moveTo(p[0].x, p[0].y);
      for (const q of p.slice(1)) ctx.lineTo(q.x, q.y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#2fc46f88';
      ctx.lineWidth = 0.35;
      ctx.beginPath();
      ctx.moveTo(p[1].x, p[1].y);
      ctx.lineTo(p[2].x, p[2].y);
      ctx.stroke();
    }

    // Diamanten
    ctx.fillStyle = '#ffe9a3';
    const raute = (x, y) => {
      ctx.beginPath();
      ctx.moveTo(x, y - 1.1);
      ctx.lineTo(x + 0.8, y);
      ctx.lineTo(x, y + 1.1);
      ctx.lineTo(x - 0.8, y);
      ctx.closePath();
      ctx.fill();
    };
    for (let i = 1; i < 8; i++) {
      if (i === 4) continue;
      raute((W * i) / 8, -9.5);
      raute((W * i) / 8, H + 9.5);
    }
    for (let i = 1; i < 4; i++) {
      raute(-9.5, (H * i) / 4);
      raute(W + 9.5, (H * i) / 4);
    }
    this.tischBild = c;
  }

  /**
   * Zeichnet alles.
   * ansicht = { kugeln, zielen: { winkel, kraft, hilfe, falsch } | null, weisseUngueltig, markiert: Set }
   */
  zeichnen(ansicht) {
    const ctx = this.ctx;
    if (!this.tischBild) this.tischVorzeichnen();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.drawImage(this.tischBild, 0, 0);
    this.welt();

    const kugeln = ansicht.kugeln.filter((k) => k.drin);
    // Schatten
    ctx.fillStyle = '#00000055';
    for (const k of kugeln) {
      ctx.beginPath();
      ctx.ellipse(k.x + 0.7, k.y + 0.9, R * 1.02, R * 0.95, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const z = ansicht.zielen;
    if (z && z.hilfe) this.hilfslinie(ansicht.kugeln, z);
    if (ansicht.markiert) {
      ctx.strokeStyle = '#ffe9a3aa';
      ctx.lineWidth = 0.45;
      for (const k of kugeln) {
        if (!ansicht.markiert.has(k.n)) continue;
        ctx.beginPath();
        ctx.arc(k.x, k.y, R + 0.9, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    for (const k of kugeln) this.kugel(k.x, k.y, k.n);

    const w = ansicht.kugeln.find((k) => k.n === 0);
    if (ansicht.inDerHand && w?.drin) {
      ctx.strokeStyle = ansicht.weisseUngueltig ? '#ff6b6b' : '#ffe9a3';
      ctx.lineWidth = 0.5;
      ctx.setLineDash([1.2, 1]);
      ctx.beginPath();
      ctx.arc(w.x, w.y, R + 2.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (z && w?.drin) this.queue(w, z);
  }

  hilfslinie(kugeln, z) {
    const ctx = this.ctx;
    const w = kugeln.find((k) => k.n === 0);
    const ziel = z.treffer;
    if (!ziel) return;
    ctx.strokeStyle = '#ffffffdd';
    ctx.lineWidth = 0.5;
    ctx.setLineDash([1.6, 1.1]);
    ctx.beginPath();
    ctx.moveTo(w.x, w.y);
    ctx.lineTo(ziel.x, ziel.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = z.falsch ? '#ff6b6b' : '#ffffffcc';
    ctx.beginPath();
    ctx.arc(ziel.x, ziel.y, R, 0, Math.PI * 2);
    ctx.stroke();
    if (ziel.art === 'kugel') {
      const k = ziel.kugel;
      // Laufrichtung der getroffenen Kugel
      ctx.strokeStyle = z.falsch ? '#ff6b6baa' : '#ffe9a3cc';
      ctx.lineWidth = 0.45;
      ctx.beginPath();
      ctx.moveTo(k.x, k.y);
      ctx.lineTo(k.x + ziel.nx * 22, k.y + ziel.ny * 22);
      ctx.stroke();
      // Weiße läuft ungefähr senkrecht dazu weiter
      const dx = Math.cos(z.winkel);
      const dy = Math.sin(z.winkel);
      const dot = dx * ziel.nx + dy * ziel.ny;
      const tx = dx - dot * ziel.nx;
      const ty = dy - dot * ziel.ny;
      const tl = Math.hypot(tx, ty);
      if (tl > 0.05) {
        ctx.strokeStyle = '#ffffff55';
        ctx.lineWidth = 0.3;
        ctx.beginPath();
        ctx.moveTo(ziel.x, ziel.y);
        ctx.lineTo(ziel.x + (tx / tl) * 12 * tl, ziel.y + (ty / tl) * 12 * tl);
        ctx.stroke();
      }
    }
  }

  queue(w, z) {
    const ctx = this.ctx;
    const dx = Math.cos(z.winkel);
    const dy = Math.sin(z.winkel);
    const abstand = R + 1.2 + (z.zurueck ?? z.kraft * 18);
    const laenge = 145;
    const ax = w.x - dx * abstand;
    const ay = w.y - dy * abstand;
    const bx = w.x - dx * (abstand + laenge);
    const by = w.y - dy * (abstand + laenge);
    const nx = -dy;
    const ny = dx;
    const teil = (t0, t1, b0, b1, farbe) => {
      const p0x = ax + (bx - ax) * t0;
      const p0y = ay + (by - ay) * t0;
      const p1x = ax + (bx - ax) * t1;
      const p1y = ay + (by - ay) * t1;
      ctx.fillStyle = farbe;
      ctx.beginPath();
      ctx.moveTo(p0x + nx * b0, p0y + ny * b0);
      ctx.lineTo(p1x + nx * b1, p1y + ny * b1);
      ctx.lineTo(p1x - nx * b1, p1y - ny * b1);
      ctx.lineTo(p0x - nx * b0, p0y - ny * b0);
      ctx.closePath();
      ctx.fill();
    };
    ctx.save();
    ctx.shadowColor = '#000a';
    ctx.shadowBlur = 4 * this.s * this.dpr;
    teil(0, 0.012, 0.55, 0.56, '#3d7bd6'); // Kreide an der Spitze
    teil(0.012, 0.03, 0.56, 0.58, '#f4efe2'); // Zwinge
    teil(0.03, 0.62, 0.58, 0.95, '#e0b56f'); // Ahorn
    teil(0.62, 0.66, 0.95, 0.98, '#f5c542'); // Goldring
    teil(0.66, 1, 0.98, 1.25, '#3a1406'); // Griff
    ctx.restore();
  }

  kugel(x, y, n) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    if (this.gedreht) ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    if (n === 0) {
      ctx.fillStyle = '#f8f5ea';
      ctx.fill();
    } else if (n > 8) {
      ctx.fillStyle = '#f8f5ea';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = farbeVon(n);
      ctx.fillRect(-R, -R * 0.55, 2 * R, R * 1.1);
      ctx.restore();
    } else {
      ctx.fillStyle = farbeVon(n);
      ctx.fill();
    }
    if (n !== 0) {
      ctx.fillStyle = '#fffdf6';
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111';
      ctx.font = `bold ${R * 0.62}px Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(n), 0, R * 0.04);
    }
    // Glanz und Schattierung
    const g = ctx.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.05, 0, 0, R);
    g.addColorStop(0, '#ffffffcc');
    g.addColorStop(0.25, '#ffffff22');
    g.addColorStop(0.75, '#00000000');
    g.addColorStop(1, '#00000066');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function rundRechteck(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Kleine Kugel als HTML (für die Anzeige der restlichen Kugeln). */
export function miniKugel(n, weg = false) {
  const f = farbeVon(n);
  const bg = n > 8 ? `linear-gradient(180deg, #f8f5ea 0 22%, ${f} 22% 78%, #f8f5ea 78%)` : f;
  return `<span class="bil-mini${weg ? ' weg' : ''}" style="background:${bg}"><b>${n}</b></span>`;
}
