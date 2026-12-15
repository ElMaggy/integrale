/// <reference lib="webworker" />
import { createRng } from '../engine/rng';
import { decide } from './strategy';
import type { Decision, DecisionInput } from './strategy';

export interface WorkerRequest {
  id: number;
  seed: number;
  input: DecisionInput;
}
export interface WorkerResponse {
  id: number;
  decision?: Decision;
  error?: string;
}

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const { id, seed, input } = e.data;
  let response: WorkerResponse;
  try {
    response = { id, decision: decide(input, createRng(seed)) };
  } catch (err) {
    response = { id, error: String(err) };
  }
  (self as DedicatedWorkerGlobalScope).postMessage(response);
};
