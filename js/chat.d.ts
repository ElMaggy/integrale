// Typen für js/chat.js (wird auch von der Poker-App importiert).
export interface ChatEintrag {
  id: string;
  von: string;
  text: string;
  eigen: boolean;
  zeit?: number;
}
export const MAX_LAENGE: number;
export function quickMessagesLesen(): string[];
export class Chat {
  constructor(an: { senden(text: string): void; loeschen(id: string): void }, optionen?: { titel?: string });
  einhaengen(ziel?: HTMLElement): this;
  entfernen(): void;
  oeffnen(offen: boolean): void;
  setzen(liste: ChatEintrag[]): void;
  hinzufuegen(n: ChatEintrag, still?: boolean): void;
  weg(id: string): void;
  leeren(): void;
  hinweis(text: string): void;
}
