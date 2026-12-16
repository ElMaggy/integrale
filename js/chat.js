// Chatfenster für die Online-Spiele (Poker und Billard).
// Das Fenster kennt keinen Server: Es meldet nur, was gesendet oder gelöscht werden soll,
// und zeigt an, was das Spiel ihm gibt.
// Tippt man auf eine eigene Nachricht, kommt ein Menü: löschen oder als Quick Message speichern.
// Die Quick Messages liegen im Browser (localStorage) und gelten für alle Spiele.
// Der kleine Pfeil unten links im Fenster öffnet die Liste; ein Tipp darauf sendet sie sofort.

const SPEICHER = 'integrale.quickmessages';
export const MAX_LAENGE = 200;
const MAX_QUICK = 30;

export function quickMessagesLesen() {
  try {
    const liste = JSON.parse(localStorage.getItem(SPEICHER) ?? '[]');
    return Array.isArray(liste) ? liste.filter((x) => typeof x === 'string' && x.trim()).slice(0, MAX_QUICK) : [];
  } catch {
    return [];
  }
}

function quickMessagesSchreiben(liste) {
  try {
    localStorage.setItem(SPEICHER, JSON.stringify(liste.slice(0, MAX_QUICK)));
  } catch {
    // ohne Speicher gelten sie nur bis zum Neuladen
  }
}

function knoten(tag, klasse, text) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (text !== undefined) e.textContent = text;
  return e;
}

function uhrzeit(ms) {
  if (!ms) return '';
  return new Date(ms).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
}

export class Chat {
  /**
   * an.senden(text): eigene Nachricht abschicken
   * an.loeschen(id): eigene Nachricht für alle löschen
   * optionen.titel: Überschrift (Standard "Chat")
   */
  constructor(an, optionen = {}) {
    this.an = an;
    this.nachrichten = [];
    this.offen = false;
    this.ungelesen = 0;
    this.quick = quickMessagesLesen();
    this.bauen(optionen.titel ?? 'Chat');
  }

  bauen(titel) {
    const wurzel = knoten('div', 'ichat');
    this.wurzel = wurzel;

    this.knopf = knoten('button', 'ichat-knopf');
    this.knopf.type = 'button';
    this.knopf.setAttribute('aria-label', 'Chat öffnen');
    this.knopf.append(knoten('span', 'ichat-knopf-symbol', '💬'), knoten('span', 'ichat-knopf-text', 'Chat'));
    this.zaehler = knoten('span', 'ichat-zaehler');
    this.zaehler.hidden = true;
    this.knopf.append(this.zaehler);
    this.knopf.addEventListener('click', () => this.oeffnen(!this.offen));

    const fenster = knoten('section', 'ichat-fenster');
    fenster.hidden = true;
    fenster.setAttribute('aria-label', titel);
    this.fenster = fenster;

    const kopf = knoten('div', 'ichat-kopf');
    const zu = knoten('button', 'ichat-zu', '×');
    zu.type = 'button';
    zu.setAttribute('aria-label', 'Chat schließen');
    zu.addEventListener('click', () => this.oeffnen(false));
    kopf.append(knoten('span', 'ichat-titel', titel), zu);

    this.liste = knoten('div', 'ichat-liste');
    this.liste.setAttribute('role', 'log');
    this.leer = knoten('p', 'ichat-leer', 'Noch keine Nachrichten. Schreib etwas!');
    this.liste.append(this.leer);

    // Menü für eigene Nachrichten
    this.menue = knoten('div', 'ichat-menue');
    this.menue.hidden = true;
    this.menueSpeichern = knoten('button', '', 'Als Quick Message speichern');
    this.menueSpeichern.type = 'button';
    this.menueLoeschen = knoten('button', 'gefahr', 'Nachricht löschen');
    this.menueLoeschen.type = 'button';
    this.menue.append(this.menueSpeichern, this.menueLoeschen);
    this.menueSpeichern.addEventListener('click', () => {
      const n = this.menueFuer;
      this.menueZu();
      if (n) this.quickSpeichern(n.text);
    });
    this.menueLoeschen.addEventListener('click', () => {
      const n = this.menueFuer;
      this.menueZu();
      if (n) this.an.loeschen(n.id);
    });

    // Quick Messages
    this.quickFeld = knoten('div', 'ichat-quick');
    this.quickFeld.hidden = true;

    const form = knoten('form', 'ichat-form');
    this.pfeil = knoten('button', 'ichat-pfeil', '▲');
    this.pfeil.type = 'button';
    this.pfeil.title = 'Quick Messages';
    this.pfeil.setAttribute('aria-label', 'Quick Messages zeigen');
    this.pfeil.setAttribute('aria-expanded', 'false');
    this.pfeil.addEventListener('click', () => this.quickZeigen(this.quickFeld.hidden));
    this.eingabe = knoten('input', 'ichat-eingabe');
    this.eingabe.maxLength = MAX_LAENGE;
    this.eingabe.placeholder = 'Nachricht …';
    this.eingabe.setAttribute('aria-label', 'Nachricht');
    this.eingabe.autocomplete = 'off';
    const senden = knoten('button', 'ichat-senden', 'Senden');
    senden.type = 'submit';
    form.append(this.pfeil, this.eingabe, senden);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.eingabe.value.trim().slice(0, MAX_LAENGE);
      if (!text) return;
      this.an.senden(text);
      this.eingabe.value = '';
    });

    fenster.append(kopf, this.liste, this.menue, this.quickFeld, form);
    wurzel.append(fenster, this.knopf);

    // Menü und Quick-Liste schließen, wenn man woanders hintippt.
    this.aussen = (e) => {
      if (!this.menue.hidden && !this.menue.contains(e.target) && !e.target.closest?.('.ichat-msg.eigen')) this.menueZu();
      if (!this.quickFeld.hidden && !this.quickFeld.contains(e.target) && e.target !== this.pfeil) this.quickZeigen(false);
    };
    document.addEventListener('pointerdown', this.aussen);
    this.liste.addEventListener('scroll', () => this.menueZu());
    this.quickNeuZeichnen();
  }

  /** Hängt das Chatfenster in die Seite (Standard: body). */
  einhaengen(ziel = document.body) {
    ziel.append(this.wurzel);
    document.body.classList.add('mit-chat');
    return this;
  }

  entfernen() {
    document.removeEventListener('pointerdown', this.aussen);
    this.wurzel.remove();
    if (!document.querySelector('.ichat')) document.body.classList.remove('mit-chat');
  }

  oeffnen(offen) {
    this.offen = offen;
    this.fenster.hidden = !offen;
    this.wurzel.classList.toggle('offen', offen);
    this.knopf.setAttribute('aria-label', offen ? 'Chat schließen' : 'Chat öffnen');
    if (offen) {
      this.ungelesen = 0;
      this.zaehlerZeigen();
      this.nachUnten();
      if (window.matchMedia('(pointer: fine)').matches) this.eingabe.focus();
    } else {
      this.menueZu();
      this.quickZeigen(false);
    }
  }

  // ---------- Nachrichten ----------

  /** Ersetzt alle Nachrichten (z. B. nach dem (Wieder-)Verbinden). n: { id, von, text, eigen, zeit } */
  setzen(liste) {
    this.nachrichten = [];
    for (const el of this.liste.querySelectorAll('.ichat-msg')) el.remove();
    for (const n of liste) this.hinzufuegen(n, true);
    this.leerZeigen();
    this.nachUnten();
  }

  hinzufuegen(n, still = false) {
    if (this.nachrichten.some((x) => x.id === n.id)) return;
    this.nachrichten.push(n);
    const zeile = knoten('div', `ichat-msg${n.eigen ? ' eigen' : ''}`);
    zeile.dataset.id = n.id;
    if (!n.eigen) zeile.append(knoten('span', 'ichat-von', n.von));
    const blase = knoten('span', 'ichat-blase', n.text);
    zeile.append(blase);
    if (n.zeit) zeile.append(knoten('span', 'ichat-zeit', uhrzeit(n.zeit)));
    if (n.eigen) {
      blase.tabIndex = 0;
      blase.setAttribute('role', 'button');
      blase.title = 'Tippen für Optionen';
      blase.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.menueFuer?.id === n.id && !this.menue.hidden) this.menueZu();
        else this.menueAuf(n, blase);
      });
      blase.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this.menueAuf(n, blase);
        }
      });
    }
    const unten = this.liste.scrollHeight - this.liste.scrollTop - this.liste.clientHeight < 40;
    this.liste.append(zeile);
    this.leerZeigen();
    if (still) return;
    if (unten || n.eigen) this.nachUnten();
    if (!this.offen && !n.eigen) {
      this.ungelesen++;
      this.zaehlerZeigen();
    }
  }

  /** Nachricht aus der Liste nehmen (vom Server gelöscht). */
  weg(id) {
    this.nachrichten = this.nachrichten.filter((x) => x.id !== id);
    this.liste.querySelector(`.ichat-msg[data-id="${CSS.escape(String(id))}"]`)?.remove();
    if (this.menueFuer?.id === id) this.menueZu();
    this.leerZeigen();
  }

  leeren() {
    this.setzen([]);
    this.ungelesen = 0;
    this.zaehlerZeigen();
  }

  leerZeigen() {
    this.leer.hidden = this.nachrichten.length > 0;
  }

  zaehlerZeigen() {
    this.zaehler.hidden = this.ungelesen === 0;
    this.zaehler.textContent = this.ungelesen > 9 ? '9+' : String(this.ungelesen);
  }

  nachUnten() {
    this.liste.scrollTop = this.liste.scrollHeight;
  }

  // ---------- Menü ----------

  menueAuf(n, blase) {
    this.quickZeigen(false);
    this.menueFuer = n;
    const gespeichert = this.quick.includes(n.text);
    this.menueSpeichern.textContent = gespeichert ? 'Schon als Quick Message gespeichert' : 'Als Quick Message speichern';
    this.menueSpeichern.disabled = gespeichert;
    this.menue.hidden = false;
    for (const b of this.liste.querySelectorAll('.ichat-blase.gewaehlt')) b.classList.remove('gewaehlt');
    blase.classList.add('gewaehlt');
    // Unter die Nachricht setzen, oder darüber, wenn unten kein Platz ist.
    const f = this.fenster.getBoundingClientRect();
    const b = blase.getBoundingClientRect();
    const h = this.menue.offsetHeight;
    let top = b.bottom - f.top + 4;
    if (top + h > this.liste.offsetTop + this.liste.clientHeight) top = b.top - f.top - h - 4;
    this.menue.style.top = `${Math.max(4, top)}px`;
  }

  menueZu() {
    this.menue.hidden = true;
    this.menueFuer = null;
    for (const b of this.liste.querySelectorAll('.ichat-blase.gewaehlt')) b.classList.remove('gewaehlt');
  }

  // ---------- Quick Messages ----------

  quickZeigen(an) {
    if (an) this.menueZu();
    this.quick = quickMessagesLesen(); // könnte in einem anderen Spiel geändert worden sein
    this.quickNeuZeichnen();
    this.quickFeld.hidden = !an;
    this.pfeil.classList.toggle('auf', an);
    this.pfeil.setAttribute('aria-expanded', String(an));
  }

  quickSpeichern(text) {
    this.quick = quickMessagesLesen();
    if (this.quick.includes(text)) return;
    this.quick = [text, ...this.quick].slice(0, MAX_QUICK);
    quickMessagesSchreiben(this.quick);
    this.quickNeuZeichnen();
    this.hinweis('Als Quick Message gespeichert. Du findest sie unter dem Pfeil ▲.');
  }

  quickLoeschen(text) {
    this.quick = quickMessagesLesen().filter((x) => x !== text);
    quickMessagesSchreiben(this.quick);
    this.quickNeuZeichnen();
  }

  quickNeuZeichnen() {
    this.quickFeld.replaceChildren();
    this.quickFeld.append(knoten('div', 'ichat-quick-titel', 'Quick Messages'));
    if (this.quick.length === 0) {
      this.quickFeld.append(knoten('p', 'ichat-quick-leer', 'Noch keine gespeichert. Tippe auf eine deiner Nachrichten und wähle „Als Quick Message speichern“.'));
      return;
    }
    for (const text of this.quick) {
      const zeile = knoten('div', 'ichat-quick-zeile');
      const senden = knoten('button', 'ichat-quick-text', text);
      senden.type = 'button';
      senden.title = 'Senden';
      senden.addEventListener('click', () => {
        this.an.senden(text);
        this.quickZeigen(false);
      });
      const weg = knoten('button', 'ichat-quick-weg', '×');
      weg.type = 'button';
      weg.title = 'Quick Message entfernen';
      weg.setAttribute('aria-label', `Quick Message „${text}“ entfernen`);
      weg.addEventListener('click', (e) => {
        e.stopPropagation();
        this.quickLoeschen(text);
      });
      zeile.append(senden, weg);
      this.quickFeld.append(zeile);
    }
  }

  /** Kurzer Hinweis im Chatfenster (z. B. Fehler vom Server). */
  hinweis(text) {
    clearTimeout(this.hinweisTimer);
    this.hinweisEl?.remove();
    this.hinweisEl = knoten('div', 'ichat-hinweis', text);
    this.fenster.append(this.hinweisEl);
    this.hinweisTimer = setTimeout(() => this.hinweisEl?.remove(), 3500);
  }
}
