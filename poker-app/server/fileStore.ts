import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { RegistryData, RegistryStore } from './registry';

/** Namensverzeichnis als JSON-Datei (Server auf dem eigenen Rechner). Jede Änderung schreibt die ganze Datei neu. */
export function fileStore(file: string): RegistryStore {
  return {
    load: () => (existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as RegistryData) : null),
    save: (_counter, _changed, all) => {
      mkdirSync(dirname(file), { recursive: true });
      const tmp = `${file}.tmp`;
      writeFileSync(tmp, JSON.stringify(all()));
      renameSync(tmp, file);
    },
  };
}
