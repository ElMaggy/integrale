import { createRng, randomSeed } from '../engine/rng';
import { decide } from './strategy';
import type { Decision, DecisionInput } from './strategy';
import type { WorkerRequest, WorkerResponse } from './worker';

let worker: Worker | null = null;
let workerBroken = false;
let nextId = 1;
const pending = new Map<number, { resolve: (d: Decision) => void; reject: (e: Error) => void }>();

function getWorker(): Worker | null {
  if (workerBroken || typeof Worker === 'undefined') return null;
  if (!worker) {
    try {
      worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
        const entry = pending.get(e.data.id);
        if (!entry) return;
        pending.delete(e.data.id);
        if (e.data.decision) entry.resolve(e.data.decision);
        else entry.reject(new Error(e.data.error ?? 'Unbekannter Fehler im Bot-Worker'));
      };
      worker.onerror = () => {
        workerBroken = true;
        for (const entry of pending.values()) entry.reject(new Error('Bot-Worker ausgefallen'));
        pending.clear();
      };
    } catch {
      workerBroken = true;
      return null;
    }
  }
  return worker;
}

/** Fragt die Bot-Entscheidung im Web Worker an; fällt bei Problemen auf den Hauptthread zurück. */
export function requestDecision(input: DecisionInput): Promise<Decision> {
  const seed = randomSeed();
  const w = getWorker();
  if (!w) return Promise.resolve(decide(input, createRng(seed)));
  return new Promise<Decision>((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    w.postMessage({ id, seed, input } satisfies WorkerRequest);
  }).catch(() => decide(input, createRng(seed)));
}
