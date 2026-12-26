import os from 'node:os';
/** One heavy generation at a time. Consumer machines have one GPU; two diffusion runs at once is slower than two in a row. */
type Item = { prio: number; run: () => void; label: string };
const q: Item[] = []; let busy: string | null = null;
export function heavy<T>(label: string, prio: number, fn: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  return new Promise((ok, no) => {
    const item: Item = { prio, label, run: () => { if (signal?.aborted) { no(signal.reason ?? new Error('Cancelled')); return next(); } busy = label; fn().then(ok, no).finally(() => { busy = null; next(); }); } };
    q.push(item); q.sort((a, b) => a.prio - b.prio); if (!busy) next();
  });
}
const next = () => { if (busy) return; const i = q.shift(); if (i) i.run(); };
export const computeState = () => ({ busy, queued: q.map(x => x.label) });
export const ramGb = () => Math.round(os.totalmem() / 2 ** 30);
