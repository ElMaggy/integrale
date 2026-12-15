import { afterEach, describe, expect, it } from 'vitest';
import { parseCards } from '../../src/engine/cards';
import { setLang } from '../../src/i18n';
import { chapters } from '../../src/school';
import { defaultSchool, finishLesson, lessonList, nextLesson, unlockedLessons } from '../../src/school/progress';
import type { SchoolData } from '../../src/school/progress';
import { buildSpot, positions } from '../../src/school/spot';
import type { Pos, Verdict } from '../../src/school/types';

afterEach(() => setLang('de'));

describe('Pokerschule: Inhalte', () => {
  it('6 Kapitel mit je 3 Lektionen zu 4 Szenarien, Kennungen passend', () => {
    const all = chapters();
    expect(all.map((c) => c.id)).toEqual([1, 2, 3, 4, 5, 6]);
    for (const c of all) {
      expect(c.lessons.map((l) => l.id)).toEqual([`${c.id}.1`, `${c.id}.2`, `${c.id}.3`]);
      for (const l of c.lessons) expect(l.scenarios).toHaveLength(4);
    }
  });

  it('jedes Szenario: gültiger Tisch, genau eine beste Antwort, stimmige Chips', () => {
    for (const { lesson } of lessonList(chapters())) {
      lesson.scenarios.forEach((s, i) => {
        const where = `${lesson.id} Szenario ${i + 1}`;
        const spot = s.spot;
        const order = positions(spot.seats ?? 6);
        // Karten: gültig und keine doppelt.
        const cards = [...parseCards(spot.hero), ...parseCards(spot.board ?? ''), ...Object.values(spot.shown ?? {}).flatMap((x) => parseCards(x))];
        expect(parseCards(spot.hero), where).toHaveLength(2);
        expect([0, 3, 4, 5], where).toContain(parseCards(spot.board ?? '').length);
        expect(new Set(cards).size, `${where}: doppelte Karte`).toBe(cards.length);
        // Positionen gibt es am Tisch, der Lernende steht nicht in der Gegnerliste.
        const used: Pos[] = [spot.pos, ...(spot.in ?? []), ...(Object.keys({ ...spot.bets, ...spot.stacks, ...spot.labels, ...spot.actions, ...spot.shown }) as Pos[])];
        for (const p of used) expect(order, `${where}: Position ${p}`).toContain(p);
        expect(spot.in ?? [], where).not.toContain(spot.pos);
        expect((spot.in ?? []).length, `${where}: mindestens ein Gegner`).toBeGreaterThan(0);
        // Der Pot enthält die Einsätze der laufenden Runde.
        const bets = Object.values(spot.bets ?? {}).reduce((a, b) => a + b, 0);
        expect(spot.pot, `${where}: Pot kleiner als die Einsätze`).toBeGreaterThanOrEqual(bets);
        // Antworten.
        expect(s.options.length, where).toBeGreaterThanOrEqual(2);
        expect(s.options.length, where).toBeLessThanOrEqual(4);
        expect(s.options.filter((o) => o.verdict === 'best'), `${where}: beste Antwort`).toHaveLength(1);
        expect(new Set(s.options.map((o) => o.label)).size, where).toBe(s.options.length);
        // Der Tisch lässt sich bauen.
        const table = buildSpot(spot, i + 1);
        expect(table.view.seats).toHaveLength(order.length);
        expect(table.view.seats[0].holeCards).toHaveLength(2);
        expect(table.seatLabels[0]).toBe(spot.pos);
      });
    }
  });

  it('die beste Antwort steht nicht immer an derselben Stelle', () => {
    const places = lessonList(chapters()).flatMap((x) => x.lesson.scenarios.map((s) => s.options.findIndex((o) => o.verdict === 'best')));
    for (const index of [0, 1, 2]) expect(places.filter((p) => p === index).length / places.length).toBeLessThan(0.5);
  });

  it('alle Texte gibt es auf Deutsch und Englisch', () => {
    const texts = () =>
      chapters().flatMap((c) => [c.title, c.summary, ...c.lessons.flatMap((l) => [l.title, l.goal, ...l.scenarios.flatMap((s) => [s.intro, s.question, s.tip, ...s.options.flatMap((o) => [o.label, o.note])])])]);
    const de = texts();
    setLang('en');
    const en = texts();
    expect(en).toHaveLength(de.length);
    for (const text of [...de, ...en]) expect(text.trim().length).toBeGreaterThan(0);
    // Erklärtexte müssen sich unterscheiden (Antwort-Labels wie "Fold" dürfen gleich sein).
    const same = de.filter((text, i) => text === en[i] && text.length > 25);
    expect(same).toEqual([]);
  });

  it('Sitz des Buttons und Reihenfolge der Positionen', () => {
    const t6 = buildSpot({ pos: 'CO', hero: 'As Kd', pot: 150, in: ['BB'] }, 1);
    expect(t6.seatPos).toEqual(['CO', 'BTN', 'SB', 'BB', 'UTG', 'MP']);
    expect(t6.view.button).toBe(1);
    expect(t6.view.seats.map((s) => s.status)).toEqual(['active', 'folded', 'folded', 'active', 'folded', 'folded']);
    expect(() => buildSpot({ seats: 3, pos: 'CO', hero: 'As Kd', pot: 150, in: ['BB'] }, 1)).toThrow();
  });
});

describe('Pokerschule: Fortschritt', () => {
  const all = chapters();
  const pass: Verdict[] = ['best', 'best', 'best', 'best'];
  const withKnowledge = (knowledge: SchoolData['knowledge']): SchoolData => ({ ...defaultSchool(), knowledge });

  it('Wertung: höchstens ein Fehler besteht, Sterne nach Güte', () => {
    const d = withKnowledge(0);
    expect(finishLesson(d, '1.1', 1, pass)).toMatchObject({ passed: true, stars: 3, firstPass: true, suggestBack: false });
    expect(finishLesson(d, '1.1', 1, ['best', 'ok', 'best', 'best'])).toMatchObject({ passed: true, stars: 2 });
    expect(finishLesson(d, '1.1', 1, ['best', 'bad', 'best', 'ok'])).toMatchObject({ passed: true, stars: 1, mistakes: 1 });
    expect(finishLesson(d, '1.1', 1, ['bad', 'bad', 'best', 'ok'])).toMatchObject({ passed: false, stars: 0, firstPass: false });
  });

  it('ein späteres schlechteres Ergebnis nimmt nichts weg, die Belohnung gibt es einmal', () => {
    const first = finishLesson(withKnowledge(0), '1.1', 1, pass);
    const second = finishLesson(first.data, '1.1', 1, ['bad', 'bad', 'bad', 'bad']);
    expect(second.data.results['1.1']).toEqual({ passed: true, stars: 3 });
    expect(finishLesson(second.data, '1.1', 1, pass).firstPass).toBe(false);
  });

  it('Rückschritt-Vorschlag: bei drei Fehlern sofort, bei zwei Fehlern beim zweiten Scheitern in Folge', () => {
    const d = withKnowledge(1);
    expect(finishLesson(d, '2.1', 2, ['bad', 'bad', 'bad', 'best']).suggestBack).toBe(true);
    const once = finishLesson(d, '2.1', 2, ['bad', 'bad', 'best', 'best']);
    expect(once.suggestBack).toBe(false);
    const twice = finishLesson(once.data, '2.2', 2, ['bad', 'bad', 'best', 'best']);
    expect(twice.suggestBack).toBe(true);
    // Bestehen setzt den Zähler zurück; ein anderes Kapitel zählt getrennt.
    const reset = finishLesson(once.data, '2.1', 2, pass);
    expect(finishLesson(reset.data, '2.2', 2, ['bad', 'bad', 'best', 'best']).suggestBack).toBe(false);
    expect(finishLesson(once.data, '3.1', 3, ['bad', 'bad', 'best', 'best']).suggestBack).toBe(false);
  });

  it('Freischaltung nach Vorwissen und Reihenfolge', () => {
    expect([...unlockedLessons(withKnowledge(0), all)]).toEqual(['1.1']);
    expect(nextLesson(withKnowledge(0), all)).toBe('1.1');
    // "Ich spiele gelegentlich": Kapitel 1 und 2 frei, Einstieg bei 3.1.
    const k2 = withKnowledge(2);
    expect([...unlockedLessons(k2, all)]).toEqual(['1.1', '1.2', '1.3', '2.1', '2.2', '2.3', '3.1']);
    expect(nextLesson(k2, all)).toBe('3.1');
    const after = finishLesson(k2, '3.1', 3, pass).data;
    expect(unlockedLessons(after, all).has('3.2')).toBe(true);
    expect(unlockedLessons(after, all).has('3.3')).toBe(false);
    expect(nextLesson(after, all)).toBe('3.2');
  });

  it('alles bestanden: alles frei, nichts mehr offen', () => {
    let d = withKnowledge(0);
    for (const { chapter, lesson } of lessonList(all)) d = finishLesson(d, lesson.id, chapter, pass).data;
    expect(unlockedLessons(d, all).size).toBe(18);
    expect(nextLesson(d, all)).toBeNull();
  });
});
