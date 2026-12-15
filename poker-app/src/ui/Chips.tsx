import type React from 'react';
import { chipStacks } from '../state/chipStacks';

/** Ein Betrag als kleine Chip-Stapel (reine Zierde: der Betrag steht als Zahl daneben). */
export function Chips({ amount, className = '', maxStacks, maxHigh }: { amount: number; className?: string; maxStacks?: number; maxHigh?: number }) {
  const stacks = chipStacks(amount, maxStacks, maxHigh);
  if (stacks.length === 0) return null;
  return (
    <span className={`chips ${className}`} aria-hidden="true">
      {stacks.map((s) => (
        <span key={s.value} className="chip-stack">
          {Array.from({ length: s.count }, (_, i) => (
            <span key={i} className="chip-disc" style={{ '--chip': s.color, '--edge': s.edge, '--mark': s.mark } as React.CSSProperties} />
          ))}
        </span>
      ))}
    </span>
  );
}
