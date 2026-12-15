import { create } from 'zustand';
import { defaultSchool } from './progress';
import type { Knowledge, SchoolData } from './progress';

const KEY = 'poker.school';

function load(): SchoolData {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { version?: number; data?: Partial<SchoolData> } | null;
    if (raw?.version === 1 && raw.data) return { ...defaultSchool(), ...raw.data };
  } catch {
    // unlesbar: neu beginnen
  }
  return defaultSchool();
}

function save(data: SchoolData) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ version: 1, data }));
  } catch {
    // Speicher voll oder gesperrt: Fortschritt gilt dann nur für diese Sitzung
  }
}

interface SchoolStore {
  data: SchoolData;
  setData: (data: SchoolData) => void;
  /** Vorwissen angeben; Anfänger bekommen Tipps sofort, Erfahrene erst auf Knopfdruck. */
  setKnowledge: (knowledge: Knowledge) => void;
  setAutoTips: (autoTips: boolean) => void;
}

export const useSchool = create<SchoolStore>((set, get) => ({
  data: load(),
  setData: (data) => {
    save(data);
    set({ data });
  },
  setKnowledge: (knowledge) => get().setData({ ...get().data, knowledge, autoTips: knowledge <= 1 }),
  setAutoTips: (autoTips) => get().setData({ ...get().data, autoTips }),
}));
