import { describe, expect, it } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileStore } from '../../server/fileStore';
import { Registry } from '../../server/registry';

describe('Namensverzeichnis', () => {
  it('zählt die Nummern global von 000 hoch', () => {
    const r = new Registry(null);
    expect(r.register('Anna').identity.tag).toBe(0);
    expect(r.register('Ben').identity.tag).toBe(1);
    expect(r.register('Anna').identity.tag).toBe(2);
  });

  it('beginnt nach 999 wieder bei 000 und überspringt belegte Kombinationen', () => {
    const r = new Registry(null);
    expect(r.register('Max').identity.tag).toBe(0);
    for (let i = 1; i < 1000; i++) r.register(`Spieler ${i % 10}`);
    // Zähler steht wieder auf 000: Max#000 ist belegt, also Max#001.
    expect(r.register('max').identity.tag).toBe(1);
    // Ein anderer Name bekommt die nächste Nummer nach dem Zählerstand.
    expect(r.register('Lena').identity.tag).toBe(2);
  });

  it('meldet, wenn alle 1.000 Nummern eines Namens vergeben sind', () => {
    const r = new Registry(null);
    for (let i = 0; i < 1000; i++) r.register('Voll');
    expect(() => r.register('VOLL')).toThrow(/alle 1.000 Nummern/);
    expect(r.register('Frei').identity.tag).toBe(0);
  });

  it('prüft den geheimen Schlüssel', () => {
    const r = new Registry(null);
    const { identity, token } = r.register('Anna');
    expect(r.authenticate(identity.id, token)).toEqual(identity);
    expect(r.authenticate(identity.id, 'falsch')).toBeNull();
    expect(r.authenticate('unbekannt', token)).toBeNull();
  });

  it('lehnt unzulässige Namen ab', () => {
    const r = new Registry(null);
    for (const bad of ['ab', 'x'.repeat(15), 'Max#005', '<script>', 'Arschloch', '   ', 42]) expect(() => r.register(bad)).toThrow();
    expect(r.register('  Jörg   Müller ').identity.name).toBe('Jörg Müller');
  });

  it('findet Spieler über Name#Nummer ohne Rücksicht auf Groß- und Kleinschreibung', () => {
    const r = new Registry(null);
    const { identity } = r.register('Jörg');
    expect(r.find('jörg#000')).toEqual(identity);
    expect(r.find('JÖRG#0')).toEqual(identity);
    expect(r.find('Jörg#001')).toBeNull();
    expect(r.find('Jörg')).toBeNull();
  });

  it('Umbenennen vergibt eine neue Nummer, gibt die alte frei und ist begrenzt', () => {
    let now = 1_000_000;
    const r = new Registry(null, () => now);
    const { identity, token } = r.register('Anna');
    const renamed = r.rename(identity.id, 'Annika');
    expect(renamed.tag).toBe(1);
    expect(r.find('Anna#000')).toBeNull();
    expect(r.authenticate(identity.id, token)?.name).toBe('Annika');
    for (let i = 0; i < 4; i++) r.rename(identity.id, `Name ${i}`);
    expect(() => r.rename(identity.id, 'Nochmal')).toThrow(/fünfmal/);
    now += 25 * 60 * 60 * 1000;
    expect(r.rename(identity.id, 'Morgen').name).toBe('Morgen');
  });

  it('übersteht einen Neustart und gibt nach 180 Tagen ungenutzte Namen frei', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'poker-')), 'data', 'registry.json');
    let now = 0;
    const a = new Registry(fileStore(file), () => now);
    const anna = a.register('Anna');
    a.register('Ben');
    const b = new Registry(fileStore(file), () => now);
    expect(b.authenticate(anna.identity.id, anna.token)).toEqual(anna.identity);
    expect(b.register('Carla').identity.tag).toBe(2);
    now = 181 * 24 * 60 * 60 * 1000;
    const c = new Registry(fileStore(file), () => now);
    expect(c.size).toBe(0);
    expect(c.find('Anna#000')).toBeNull();
  });
});
