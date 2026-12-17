// Baut die komplette Seite für Cloudflare nach dist-site/:
// alle statischen Dateien von integrale plus Poker mit eingeschalteten Online-Tischen.
// Aufruf (im Wurzelordner): node tools/build-site.mjs
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.join(root, 'dist-site');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);

// Statische Dateien der Hauptseite
const files = fs.readdirSync(root).filter((f) => /\.(html|svg|png|webmanifest)$/.test(f));
for (const f of files) fs.copyFileSync(path.join(root, f), path.join(out, f));
for (const dir of ['css', 'js', 'daten']) fs.cpSync(path.join(root, dir), path.join(out, dir), { recursive: true });

// Poker mit Online-Tischen
const env = { ...process.env, VITE_INTEGRALE: '1', VITE_ONLINE: '1', VITE_BUILD_ID: Date.now().toString(36) };
const poker = path.join(root, 'poker-app');
if (!fs.existsSync(path.join(poker, 'node_modules'))) execSync('npm ci', { cwd: poker, stdio: 'inherit' });
execSync(`npx vite build --outDir ${JSON.stringify(path.join(out, 'poker'))} --emptyOutDir`, { cwd: poker, stdio: 'inherit', env });
for (const f of ['sw.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable.png']) {
  fs.rmSync(path.join(out, 'poker', f), { force: true });
}
console.log('Seite gebaut nach dist-site/');
