// Sudoku: kurze Anleitungen mit gezeichnetem Beispiel für jede Variante.
import { zeichneBrett } from './sudoku-zeichnen.js?v=mxrcd7nx';
import { standardRegionen, variante } from './sudoku-logic.js?v=mxrcd7nx';

// Ein Streifen aus Zellen als Beispiel: werte = Array aus Zahlen/Strings ('' leer, '?' gesucht)
function streifen(v, werte, extra = {}, rows = 1) {
  const cols = werte.length / rows;
  const texte = {};
  werte.forEach((w, i) => {
    if (w === '' || w === null) return;
    const s = String(w);
    texte[i] = { t: s.replace(/^!/, ''), f: s === '?' ? 'frage' : s.startsWith('!') ? 'beispiel' : 'vorgabe' };
  });
  const p = { v, rows, cols, n: 9, regionen: extra.regionen || new Array(cols * rows).fill(0), ...extra };
  return zeichneBrett(p, { texte });
}

const GRUND = (n, block) =>
  `Trage in jedes leere Feld ${n === 16 ? 'eine Zahl von 1 bis 9 oder einen Buchstaben von A bis G' : `eine Zahl von 1 bis ${n}`} ein. ` +
  `In jeder Zeile, jeder Spalte und jedem dick umrandeten ${block} darf jedes Zeichen nur genau einmal vorkommen.`;

const CHAOS_BEISPIEL = [
  '000011222',
  '000111225',
  '033312225',
  '034311255',
  '334415555',
  '336444445',
  '666774888',
  '666777778',
  '667788888',
].join('').split('').map(Number);

function brettBeispiel(vid, texte, extra = {}) {
  const p = { v: vid, regionen: extra.regionen || standardRegionen(variante(vid)), ...extra };
  const t = {};
  for (const [i, s] of Object.entries(texte)) t[i] = { t: s.replace(/^!/, ''), f: s === '?' ? 'frage' : s.startsWith('!') ? 'beispiel' : 'vorgabe' };
  return zeichneBrett(p, { texte: t });
}

export const ANLEITUNG = {
  klassisch: {
    grund: GRUND(9, 'Block (3×3)'),
    sonder: 'Keine Sonderregel: Das ist das Original. Suche Zeilen, Spalten oder Blöcke, in denen nur noch wenige Zahlen fehlen.',
    beispiel: () => streifen('klassisch', [5, 3, 8, '?', 1, 9, 6, 2, 7], { regionen: [0, 0, 0, 1, 1, 1, 2, 2, 2] }),
    text: 'In dieser Zeile fehlt nur noch die 4, also gehört sie in das freie Feld.',
  },
  mini4: {
    grund: GRUND(4, 'Block (2×2)'),
    sonder: 'Wie ein normales Sudoku, nur mit den Zahlen 1 bis 4 auf einem 4×4-Feld. Ideal zum Einsteigen.',
    beispiel: () => streifen('mini4', [3, '?', 4, 1], { regionen: [0, 0, 1, 1], n: 4 }),
    text: 'In dieser Zeile stehen schon 3, 4 und 1. Es fehlt nur noch die 2.',
  },
  mini6: {
    grund: GRUND(6, 'Block (2×3)'),
    sonder: 'Die Zahlen 1 bis 6, die Blöcke sind 2 Zeilen hoch und 3 Spalten breit.',
    beispiel: () => streifen('mini6', [2, 6, 4, 1, '?', 3], { regionen: [0, 0, 0, 1, 1, 1], n: 6 }),
    text: 'In der Zeile fehlt nur noch die 5.',
  },
  mega: {
    grund: GRUND(16, 'Block (4×4)'),
    sonder: 'Das große 16×16-Feld nutzt 16 Zeichen: die Zahlen 1 bis 9 und die Buchstaben A bis G. Jedes Zeichen steht in jeder Zeile, Spalte und jedem 4×4-Block genau einmal.',
    beispiel: null,
    text: '',
  },
  samurai: {
    grund: GRUND(9, 'Block (3×3)'),
    sonder: 'Fünf 9×9-Sudokus überlappen sich: Das mittlere Gitter teilt sich mit jedem Eck-Gitter einen Block. Jedes der fünf Gitter folgt für sich den normalen Regeln. Die Zahlen in den gemeinsamen Blöcken gelten für beide Gitter gleichzeitig.',
    beispiel: () => samuraiSkizze(),
    text: 'Eine 7 im gemeinsamen Eckblock (gold) zählt für das Eck-Gitter und für das mittlere Gitter. Sie darf also in keiner der beiden Zeilen und Spalten noch einmal vorkommen.',
  },
  x: {
    grund: GRUND(9, 'Block (3×3)'),
    sonder: 'Zusätzlich müssen auch die beiden langen Diagonalen (orange hinterlegt) jede Zahl von 1 bis 9 genau einmal enthalten.',
    beispiel: () => brettBeispiel('x', { 0: '3', 10: '8', 20: '1', 30: '6', 40: '?', 50: '9', 60: '2', 70: '4', 80: '7' }),
    text: 'Auf der Diagonale von links oben nach rechts unten fehlt nur noch die 5, also steht sie in der Mitte.',
  },
  chaos: {
    grund: 'Trage in jedes leere Feld eine Zahl von 1 bis 9 ein. In jeder Zeile, jeder Spalte und jeder farbigen Region darf jede Zahl nur genau einmal vorkommen.',
    sonder: 'Die Blöcke sind keine Quadrate, sondern unregelmäßige, bunte Regionen aus je 9 Feldern. Jede Region enthält trotzdem jede Zahl von 1 bis 9 genau einmal.',
    beispiel: () => brettBeispiel('chaos', { 4: '6', 5: '2', 12: '9', 13: '1', 14: '3', 22: '8', 31: '7', 32: '5', 40: '?' }, { regionen: CHAOS_BEISPIEL }),
    text: 'Die orange Region oben in der Mitte hat schon 6, 2, 9, 1, 3, 8, 7 und 5. Es fehlt nur noch die 4.',
  },
  hyper: {
    grund: GRUND(9, 'Block (3×3)'),
    sonder: 'Es gibt vier zusätzliche Fenster (blau hinterlegt). Auch jedes dieser Fenster muss jede Zahl von 1 bis 9 genau einmal enthalten.',
    beispiel: () => brettBeispiel('hyper', { 10: '2', 11: '7', 12: '5', 19: '9', 20: '?', 21: '1', 28: '4', 29: '8', 30: '6' }),
    text: 'Im blauen Fenster links oben fehlt nur noch die 3. Achtung: Das Fenster liegt quer über vier normalen Blöcken.',
  },
  killer: {
    grund: GRUND(9, 'Block (3×3)'),
    sonder: 'Gestrichelte Käfige fassen Felder zusammen. Die kleine Zahl in der Ecke ist die Summe aller Zahlen im Käfig. Innerhalb eines Käfigs darf sich keine Zahl wiederholen.',
    beispiel: () => streifen('killer', ['?', '?', '', '!8', '!9'], { regionen: [0, 0, 0, 0, 0], kaefige: [{ z: [0, 1], s: 3 }, { z: [2], s: 4 }, { z: [3, 4], s: 17 }] }),
    text: 'Zwei Felder mit Summe 3 können nur 1 und 2 sein. Summe 17 in zwei Feldern geht nur mit 8 und 9. Ein Käfig mit nur einem Feld (hier 4) verrät die Zahl direkt. Die Reihenfolge von 1 und 2 verraten Zeile, Spalte und Block.',
  },
  groesser: {
    grund: GRUND(9, 'Block (3×3)'),
    sonder: 'Zwischen benachbarten Feldern im selben Block stehen Größer- und Kleiner-Zeichen. Die Spitze zeigt immer auf die kleinere Zahl.',
    beispiel: () => streifen('groesser', ['3', '?', '1'], { regionen: [0, 0, 0], rel: [[1, 0, '<'], [2, 1, '<']] }),
    text: 'Das mittlere Feld ist kleiner als 3 und größer als 1, also muss dort die 2 stehen.',
  },
  kropki: {
    grund: GRUND(9, 'Block (3×3)'),
    sonder: 'Ein weißer Punkt zwischen zwei Feldern heißt: Die Zahlen folgen direkt aufeinander (z. B. 4 und 5). Ein schwarzer Punkt heißt: Eine Zahl ist das Doppelte der anderen (z. B. 3 und 6; bei 1 und 2 steht immer der schwarze). Ohne Punkt gilt keins von beidem.',
    beispiel: () => streifen('kropki', ['4', '?', '', '3', '?'], { regionen: [0, 0, 0, 0, 0], rel: [[0, 1, 'w'], [3, 4, 's']] }),
    text: 'Neben der 4 mit weißem Punkt passt nur 3 oder 5. Neben der 3 mit schwarzem Punkt passt nur die 6.',
  },
  geradeungerade: {
    grund: GRUND(9, 'Block (3×3)'),
    sonder: 'Manche Felder sind markiert: In ein graues Quadrat gehört eine gerade Zahl (2, 4, 6, 8), in einen grauen Kreis eine ungerade Zahl (1, 3, 5, 7, 9).',
    beispiel: () => streifen('geradeungerade', ['!6', '', '!3', ''], { regionen: [0, 0, 0, 0], par: [1, 1, 2, 2] }),
    text: 'Links stehen Quadrate, also gerade Zahlen wie 6. Rechts stehen Kreise, also ungerade Zahlen wie 3.',
  },
};

// Mega: zwei Zeilen aus vier Blöcken wären zu breit, daher ein Block 4×4
ANLEITUNG.mega.beispiel = () => {
  const w = ['A', '7', '3', 'F', '1', 'C', '9', 'G', '5', '2', 'B', '8', 'D', '?', '4', '6'];
  return streifen('mega', w, { regionen: new Array(16).fill(0), n: 16 }, 4);
};
ANLEITUNG.mega.text = 'In diesem 4×4-Block stehen schon 15 der 16 Zeichen. Es fehlt nur das E.';

function samuraiSkizze() {
  const q = (x, y, extra = '') => `<rect x="${x}" y="${y}" width="90" height="90" class="sk-gitter" ${extra}/>`;
  return `<svg class="su-svg" viewBox="-4 -4 218 218" xmlns="http://www.w3.org/2000/svg">
    ${q(0, 0)}${q(120, 0)}${q(0, 120)}${q(120, 120)}${q(60, 60, 'style="fill:#fff4d6"')}
    <rect x="60" y="60" width="30" height="30" class="sk-teil"/><rect x="120" y="60" width="30" height="30" class="sk-teil"/>
    <rect x="60" y="120" width="30" height="30" class="sk-teil"/><rect x="120" y="120" width="30" height="30" class="sk-teil"/>
    <text x="75" y="83" class="sk-zahl">7</text>
  </svg>`;
}
