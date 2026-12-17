// Sudoku: erzeugt Rätsel im Hintergrund, damit die Seite flüssig bleibt.
import { erzeugen, setzeZufall } from './sudoku-logic.js?v=mxrj9wv8';
import { randomInt } from './rng.js?v=mxrj9wv8';

setzeZufall(randomInt);

self.onmessage = (e) => {
  const { id, v, s } = e.data;
  try {
    self.postMessage({ id, p: erzeugen(v, s) });
  } catch (err) {
    self.postMessage({ id, fehler: String(err && err.message ? err.message : err) });
  }
};
