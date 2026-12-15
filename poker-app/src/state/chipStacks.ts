/** Ein Chip-Wert mit seinen Farben: Fläche, Rand (Dicke des Chips) und Randmarkierung. */
export interface ChipKind {
  value: number;
  color: string;
  edge: string;
  mark: string;
}

/** Chip-Werte von groß nach klein, in den üblichen Casino-Farben. */
export const CHIP_KINDS: ChipKind[] = [
  { value: 25000, color: '#5cc3d6', edge: '#2f8697', mark: '#ffffff' },
  { value: 5000, color: '#e8843a', edge: '#a95516', mark: '#ffffff' },
  { value: 1000, color: '#f2c14e', edge: '#b0872a', mark: '#ffffff' },
  { value: 500, color: '#7d50c7', edge: '#4f2f8a', mark: '#ffffff' },
  { value: 100, color: '#2a2f34', edge: '#0d1012', mark: '#e6eaed' },
  { value: 25, color: '#2f9e62', edge: '#1c6a40', mark: '#ffffff' },
  { value: 5, color: '#d8443c', edge: '#972a24', mark: '#ffffff' },
  { value: 1, color: '#f1f3f4', edge: '#aab4ba', mark: '#3b82c4' },
];

export interface ChipStack extends ChipKind {
  /** Gezeichnete Chips in diesem Stapel. */
  count: number;
}

/**
 * Zerlegt einen Betrag in Chip-Stapel: möglichst wenige Chips, große Werte zuerst.
 * Für die Darstellung begrenzt: höchstens `maxStacks` Stapel (die wertvollsten) mit je höchstens `maxHigh` Chips.
 * Der genaue Betrag steht immer als Zahl daneben.
 */
export function chipStacks(amount: number, maxStacks = 4, maxHigh = 5): ChipStack[] {
  let rest = Math.max(0, Math.floor(amount));
  const stacks: ChipStack[] = [];
  for (const kind of CHIP_KINDS) {
    const count = Math.floor(rest / kind.value);
    if (count === 0) continue;
    rest -= count * kind.value;
    stacks.push({ ...kind, count: Math.min(count, maxHigh) });
  }
  return stacks.slice(0, maxStacks);
}
