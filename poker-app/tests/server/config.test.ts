import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DUCKDNS_TEMPLATE, IMPRESSUM_TEMPLATE, ensureFile, parseImpressum, readDuckDns, updateDuckDns } from '../../server/config';
import { startServer } from '../../server/main';

describe('Impressum-Datei', () => {
  it('die Vorlage ist unvollständig und nennt die fehlenden Pflichtfelder', () => {
    const imp = parseImpressum(IMPRESSUM_TEMPLATE);
    expect(imp.complete).toBe(false);
    expect(imp.missing).toEqual(['Name', 'Strasse', 'PLZ und Ort', 'E-Mail']);
    expect(imp.country).toBe('Deutschland');
    expect(imp.note).toContain('Spielgeld');
  });

  it('liest ausgefüllte Felder, auch mit Windows-Zeilenenden, Umlauten und Doppelpunkten im Wert', () => {
    const text = '﻿# Hinweis\r\nName: Erika Mustermann\r\nStraße: Musterweg 1\r\nPLZ und Ort: 12345 Musterstadt\r\nE-Mail: erika@example.org\r\nTelefon: +49 30 123456\r\nZusatz: Erreichbar: werktags\r\n';
    const imp = parseImpressum(text);
    expect(imp.complete).toBe(true);
    expect(imp).toMatchObject({ name: 'Erika Mustermann', street: 'Musterweg 1', city: '12345 Musterstadt', email: 'erika@example.org', phone: '+49 30 123456', note: 'Erreichbar: werktags' });
  });

  it('ensureFile legt die Vorlage nur an, wenn die Datei fehlt', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'poker-cfg-')), 'impressum.txt');
    ensureFile(file, IMPRESSUM_TEMPLATE);
    expect(readFileSync(file, 'utf8')).toContain('Name:');
    writeFileSync(file, 'Name: Eigener Inhalt');
    ensureFile(file, IMPRESSUM_TEMPLATE);
    expect(readFileSync(file, 'utf8')).toBe('Name: Eigener Inhalt');
  });
});

describe('Duck DNS', () => {
  const dir = mkdtempSync(join(tmpdir(), 'poker-duck-'));
  const file = join(dir, 'duckdns.txt');

  it('ohne Token ist nichts eingerichtet', () => {
    writeFileSync(file, DUCKDNS_TEMPLATE);
    expect(readDuckDns(file)).toBeNull();
    expect(readDuckDns(join(dir, 'fehlt.txt'))).toBeNull();
  });

  it('liest Domain und Token und meldet die Adresse', async () => {
    writeFileSync(file, 'Domain: potenzen.duckdns.org\nToken: 12345678-abcd-ef01-2345-6789abcdef01\n');
    const config = readDuckDns(file)!;
    expect(config).toEqual({ domain: 'potenzen', token: '12345678-abcd-ef01-2345-6789abcdef01' });
    let called = '';
    const ok = await updateDuckDns(config, (async (url: string) => {
      called = url;
      return new Response('OK');
    }) as unknown as typeof fetch);
    expect(ok).toBe(true);
    expect(called).toBe('https://www.duckdns.org/update?domains=potenzen&token=12345678-abcd-ef01-2345-6789abcdef01&ip=');
    expect(await updateDuckDns(config, (async () => new Response('KO')) as unknown as typeof fetch)).toBe(false);
    expect(await updateDuckDns(config, (async () => { throw new Error('offline'); }) as unknown as typeof fetch)).toBe(false);
  });
});

describe('Impressum über den Server', () => {
  let port = 0;
  let close: () => Promise<void>;
  let file = '';
  beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), 'poker-imp-'));
    mkdirSync(join(dir, 'dist'));
    writeFileSync(join(dir, 'dist', 'index.html'), '<!doctype html>');
    file = join(dir, 'impressum.txt');
    ensureFile(file, IMPRESSUM_TEMPLATE);
    const s = await startServer({ port: 0, staticDir: join(dir, 'dist'), registryFile: null, impressumFile: file });
    port = s.port;
    close = s.close;
  });
  afterAll(() => close());

  it('wird bei jedem Aufruf neu aus der Datei gelesen', async () => {
    const get = async () => (await fetch(`http://localhost:${port}/api/impressum`)).json();
    expect(await get()).toMatchObject({ complete: false });
    writeFileSync(file, 'Name: Erika Mustermann\nStrasse: Musterweg 1\nPLZ und Ort: 12345 Musterstadt\nE-Mail: erika@example.org\n');
    expect(await get()).toMatchObject({ complete: true, name: 'Erika Mustermann', missing: [] });
    writeFileSync(file, 'Name: Neuer Name\n');
    expect(await get()).toMatchObject({ complete: false, name: 'Neuer Name' });
  });

  it('begrenzt die Zahl der Verbindungen pro Adresse', async () => {
    const { default: WebSocket } = await import('ws');
    const open = () =>
      new Promise<boolean>((resolve) => {
        const ws = new WebSocket(`ws://localhost:${port}/ws`);
        ws.once('open', () => resolve(true));
        ws.once('error', () => resolve(false));
        sockets.push(ws);
      });
    const sockets: InstanceType<typeof WebSocket>[] = [];
    const results: boolean[] = [];
    for (let i = 0; i < 12; i++) results.push(await open());
    expect(results.filter(Boolean)).toHaveLength(10);
    expect(results.slice(10)).toEqual([false, false]);
    sockets.forEach((ws) => ws.terminate());
  });
});
