import { create } from 'zustand';
import { browserLang, setLang, t } from '../i18n';
import type { Lang } from '../i18n';

export type Speed = 'normal' | 'fast' | 'instant';

export interface Settings {
  speed: Speed;
  sound: boolean;
  /** 0 bis 1 */
  volume: number;
  fourColorDeck: boolean;
  animations: boolean;
  autoNextHand: boolean;
  /** Trainingsmodus: Gewinnchance und Pot Odds am eigenen Zug einblenden (nur Solo). */
  trainer: boolean;
  /** Sprüche der Bots am Tisch anzeigen. */
  botChat: boolean;
  language: Lang;
}

const KEY = 'poker.settings';
const VERSION = 1;
const DEFAULTS: Settings = { speed: 'normal', sound: true, volume: 0.4, fourColorDeck: false, animations: true, autoNextHand: false, trainer: false, botChat: true, language: browserLang() };

function load(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (raw && raw.version === VERSION) return { ...DEFAULTS, ...raw.data };
  } catch {
    // Speicher nicht verfügbar oder beschädigt: Standardwerte.
  }
  return DEFAULTS;
}

interface SettingsStore extends Settings {
  update: (patch: Partial<Settings>) => void;
}

const initial = load();
setLang(initial.language);

export const useSettings = create<SettingsStore>((set, get) => ({
  ...initial,
  update: (patch) => {
    if (patch.language) setLang(patch.language);
    set(patch);
    const { update: _omit, ...data } = get();
    try {
      localStorage.setItem(KEY, JSON.stringify({ version: VERSION, data }));
    } catch {
      // Ohne Speicher gelten die Einstellungen nur für diese Sitzung.
    }
  },
}));

export const SPEED_FACTOR: Record<Speed, number> = { normal: 1, fast: 0.45, instant: 0 };
export const speedName = (s: Speed): string => ({ normal: t('Normal', 'Normal'), fast: t('Schnell', 'Fast'), instant: t('Sofort', 'Instant') })[s];
export const SPEEDS: Speed[] = ['normal', 'fast', 'instant'];
