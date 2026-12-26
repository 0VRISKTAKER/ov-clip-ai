import { EventEmitter } from 'node:events'; import { insert, update, one, uid, now, J, run } from './db.ts'; import { url, getAsset, view } from './assets.ts';
/** Single generations and exports started by hand. */
export const jobBus = new EventEmitter(); jobBus.setMaxListeners(0); const live = new Map<string, AbortController>();
export function startJob(owner: string, kind: string, input: any, fn: (on: (p: number, note: string) => void, signal: AbortSignal) => Promise<any>) {
  const id = uid(), ac = new AbortController(); insert('jobs', { id, owner_id: owner, kind, input, status: 'running', created_at: now() }); live.set(id, ac); let last = 0;
  const on = (p: number, note: string) => { if (now() - last < 250 && p < 1) return; last = now(); run('UPDATE jobs SET progress=?,note=? WHERE id=?', p, note, id); jobBus.emit('job', owner, id); };
  fn(on, ac.signal).then(o => update('jobs', id, { status: 'done', progress: 1, output: o ?? {}, finished_at: now() }), e => update('jobs', id, { status: ac.signal.aborted ? 'cancelled' : 'failed', error: String(e.message ?? e).slice(0, 400), finished_at: now() })).catch(() => { }).finally(() => { live.delete(id); jobBus.emit('job', owner, id); }); return id;
}
export const cancelJob = (id: string) => live.get(id)?.abort(new Error('Cancelled'));
export const stopJobs = () => { for (const a of live.values()) a.abort(new Error('Shutting down')); };
export const recoverJobs = () => run("UPDATE jobs SET status='failed',error='Wunderlark closed before this finished.' WHERE status='running'");
export const viewJob = (id: string, owner: string) => { const j = one('SELECT * FROM jobs WHERE id=? AND owner_id=?', id, owner); if (!j) return; const o = J(j.output, null as any); return { id: j.id, kind: j.kind, status: j.status, progress: j.progress, note: j.note, error: j.error, created_at: j.created_at, input: J(j.input, {}), output: o, assets: (o?.assets ?? []).map((a: string) => view(getAsset(a))).filter(Boolean) }; };
