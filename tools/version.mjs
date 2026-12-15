// Hängt an alle CSS-/JS-Verweise eine Versionsnummer (?v=...), damit Browser nach
// einer Änderung nicht mit alten, zwischengespeicherten Dateien weiterarbeiten.
// Vor jedem Commit ausführen: node tools/version.mjs
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const v = Date.now().toString(36);
const files = [
  ...fs.readdirSync(root).filter((f) => f.endsWith('.html')),
  ...fs.readdirSync(path.join(root, 'js')).filter((f) => f.endsWith('.js')).map((f) => `js/${f}`),
];
let changed = 0;
for (const f of files) {
  const p = path.join(root, f);
  const src = fs.readFileSync(p, 'utf8');
  const out = src
    // HTML: href="css/x.css", src="js/x.js"
    .replace(/((?:href|src)="(?:\.\/)?(?:css|js)\/[\w-]+\.(?:css|js))(?:\?v=\w+)?"/g, `$1?v=${v}"`)
    // JS: import ... from './x.js' bzw. './js/x.js'
    .replace(/(from\s+'\.\/(?:js\/)?[\w-]+\.js)(?:\?v=\w+)?'/g, `$1?v=${v}'`);
  if (out !== src) {
    fs.writeFileSync(p, out);
    changed++;
  }
}
console.log(`Version ${v} in ${changed} Dateien gesetzt.`);
