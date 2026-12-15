import { afterEach, describe, expect, it } from 'vitest';
import { describeScore, evaluate } from '../../src/engine';
import { parseCards } from '../../src/engine/cards';
import { dn, fromServer, handName, setLang, t } from '../../src/i18n';
import { REACTIONS, REACTIONS_EN } from '../../src/online/protocol';

afterEach(() => setLang('de'));

describe('Sprachen', () => {
  it('Deutsch bleibt unverändert', () => {
    expect(t('Hallo', 'Hello')).toBe('Hallo');
    expect(dn('Du')).toBe('Du');
    expect(handName('Ein Paar Asse')).toBe('Ein Paar Asse');
    expect(fromServer('Der Tisch ist voll.')).toBe('Der Tisch ist voll.');
  });

  it('Englisch: Texte, Name des Spielers und Server-Meldungen', () => {
    setLang('en');
    expect(t('Hallo', 'Hello')).toBe('Hello');
    expect(dn('Du')).toBe('You');
    expect(dn('Anna')).toBe('Anna');
    expect(fromServer('Der Tisch ist voll.')).toBe('The table is full.');
    expect(fromServer('Bot · Hai · auf Tilt')).toBe('Bot · Shark · on tilt');
    expect(fromServer('Bot · Fels')).toBe('Bot · Rock');
    expect(fromServer('Einladung an Max#005 gesendet.')).toBe('Invitation sent to Max#005.');
    expect(fromServer('etwas Unbekanntes')).toBe('etwas Unbekanntes');
  });

  it('Englisch: jede Handkategorie wird übersetzt', () => {
    setLang('en');
    const hands: [string, string][] = [
      ['As Ks Qs Js Ts', 'Royal Flush'],
      ['9h 8h 7h 6h 5h', 'Straight Flush, Nine high'],
      ['Qc Qd Qh Qs 4d', 'Four of a Kind, Queens'],
      ['Kc Kd Kh 7s 7d', 'Full House, Kings over Sevens'],
      ['Ad Jd 9d 6d 3d', 'Flush, Ace high'],
      ['Tc 9d 8h 7s 6c', 'Straight, Ten high'],
      ['8c 8d 8h Ks 4d', 'Three of a Kind, Eights'],
      ['Ac Ad 9h 9s 5d', 'Two Pair, Aces and Nines'],
      ['Jc Jd Ah 8s 3d', 'Pair of Jacks'],
      ['Ac Jd 8h 6s 3d', 'High Card Ace'],
    ];
    for (const [cards, en] of hands) expect(handName(describeScore(evaluate(parseCards(cards))))).toBe(en);
  });

  it('Kurzreaktionen gibt es in beiden Sprachen in gleicher Zahl', () => {
    expect(REACTIONS_EN).toHaveLength(REACTIONS.length);
  });
});
