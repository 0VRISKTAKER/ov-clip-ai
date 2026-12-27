/** Production orchestrator: a persistent dependency graph. Survives restarts, retries with backoff, and re-runs only what a change touches. */
import { EventEmitter } from 'node:events'; import { one, all, run, insert, update, uid, now, J } from '../db.ts';
export interface Task { id: string; production_id: string; key: string; agent: string; title: string; deps: string[]; status: 'waiting' | 'running' | 'done' | 'failed' | 'skipped'; attempts: number; input: any; output: any; error: string | null; ord: number; started_at: number | null; finished_at: number | null }
export interface Ctx { prod: any; task: Task; state: any; patch: (fn: (s: any) => void) => void; log: (m: string, level?: 'info' | 'note' | 'warn') => void; add: (t: NewTask[]) => void; progress: (p: number, note: string) => void; signal: AbortSignal; out: (key: string) => any }
export interface NewTask { key: string; agent: string; title: string; deps?: string[]; input?: any }
export type Handler = (c: Ctx) => Promise<any>;
export const bus = new EventEmitter(); bus.setMaxListeners(0);
const handlers = new Map<string, { run: Handler; attempts: number; optional: boolean }>();
/** Handlers match on the first segment of the key: "frame.3" runs "frame". */
export const handle = (kind: string, run: Handler, o: { attempts?: number; optional?: boolean } = {}) => handlers.set(kind, { run, attempts: o.attempts ?? 3, optional: !!o.optional });
const live = new Map<string, AbortController>(), running = new Set<string>(), prog = new Map<string, { p: number; note: string }>(); const LIMIT = 3; let stopped = false, timer: NodeJS.Timeout | undefined;
export const progressOf = (task: string) => prog.get(task);
export const tasksOf = (p: string): Task[] => all('SELECT * FROM tasks WHERE production_id=? ORDER BY ord', p).map(t => ({ ...t, deps: J(t.deps, []), input: J(t.input, {}), output: J(t.output, null) }));
export const stateOf = (p: string) => J(one('SELECT state FROM productions WHERE id=?', p)?.state, {} as any);
const tell = (p: string) => bus.emit('change', p);
export function log(p: string, agent: string, message: string, level = 'info') { insert('events', { production_id: p, at: now(), agent, level, message: message.slice(0, 600) }); tell(p); }
export function patch(p: string, fn: (s: any) => void) { const s = stateOf(p); fn(s); update('productions', p, { state: s, updated_at: now() }); tell(p); }
export function addTasks(p: string, ts: NewTask[]) { let ord = (one('SELECT max(ord) m FROM tasks WHERE production_id=?', p)?.m ?? 0) as number; const known = new Set([...tasksOf(p).map(t => t.key), ...ts.map(t => t.key)]); for (const t of ts) for (const d of t.deps ?? []) if (!known.has(d)) throw new Error(`“${t.title}” waits for “${d}”, which doesn’t exist.`); // better to stop than to wait for ever
  for (const t of ts) if (!one('SELECT 1 FROM tasks WHERE production_id=? AND key=?', p, t.key)) insert('tasks', { id: uid(), production_id: p, key: t.key, agent: t.agent, title: t.title, deps: t.deps ?? [], input: t.input ?? {}, ord: ++ord }); tell(p); }
/** Reset tasks and everything downstream of them. Finished work elsewhere is left alone. */
export function invalidate(p: string, keys: string[], keep: (key: string) => boolean = () => false) {
  const ts = tasksOf(p), hit = new Set(keys); let grew = true; while (grew) { grew = false; for (const t of ts) if (!hit.has(t.key) && !keep(t.key) && t.deps.some(d => hit.has(d))) { hit.add(t.key); grew = true; } }
  for (const t of ts) if (hit.has(t.key)) { live.get(t.id)?.abort(new Error('Restarted')); run("UPDATE tasks SET status='waiting',attempts=0,error=NULL,output=NULL,not_before=0,started_at=NULL,finished_at=NULL WHERE id=?", t.id); }
  run("UPDATE productions SET status='running',error=NULL WHERE id=?", p); tell(p); kick(); return [...hit];
}
export function pause(p: string) { run("UPDATE productions SET status='paused',updated_at=? WHERE id=? AND status IN ('running','review')", now(), p); stopTasks(p); tell(p); }
export function resume(p: string) { run("UPDATE tasks SET status='waiting',attempts=0,error=NULL,not_before=0 WHERE production_id=? AND status='failed'", p); run("UPDATE productions SET status='running',error=NULL,updated_at=? WHERE id=?", now(), p); tell(p); kick(); }
export function cancel(p: string) { run("UPDATE productions SET status='cancelled',updated_at=? WHERE id=?", now(), p); stopTasks(p); tell(p); }
function stopTasks(p: string) { for (const t of all("SELECT id FROM tasks WHERE production_id=? AND status='running'", p)) { live.get(t.id)?.abort(new Error('Stopped')); run("UPDATE tasks SET status='waiting' WHERE id=?", t.id); } }
export function start() { stopped = false; run("UPDATE tasks SET status='waiting' WHERE status='running'"); timer ??= setInterval(kick, 1000); timer.unref(); kick(); }
export async function stop() { stopped = true; clearInterval(timer); timer = undefined; for (const a of live.values()) a.abort(new Error('Shutting down')); while (running.size) await new Promise(r => setTimeout(r, 10)); }
export function kick() {
  if (stopped) return;
  for (const p of all("SELECT id FROM productions WHERE status='running' ORDER BY created_at")) {
    const ts = tasksOf(p.id), done = new Set(ts.filter(t => t.status === 'done' || t.status === 'skipped').map(t => t.key));
    if (ts.length && done.size === ts.length) { finish(p.id); continue; }
    const bad = ts.find(t => t.status === 'failed'); if (bad && !ts.some(t => t.status === 'running')) { run("UPDATE productions SET status='failed',error=?,updated_at=? WHERE id=?", `${bad.title}: ${bad.error}`, now(), p.id); log(p.id, bad.agent, `Stopped at “${bad.title}”. ${bad.error}`, 'warn'); bus.emit('failed', p.id); continue; } if (bad) continue;
    for (const t of ts) { if (running.size >= LIMIT) return; if (t.status === 'waiting' && !running.has(t.id) && t.deps.every(d => done.has(d)) && one('SELECT not_before n FROM tasks WHERE id=?', t.id)!.n <= now()) void exec(t); }
  }
}
function finish(p: string) { run("UPDATE productions SET status='done',updated_at=? WHERE id=?", now(), p); log(p, 'Creative Director', 'That’s a wrap.', 'note'); bus.emit('done', p); }
async function exec(t: Task) {
  const h = handlers.get(t.key.split('.')[0]), ac = new AbortController(); running.add(t.id); live.set(t.id, ac); run("UPDATE tasks SET status='running',attempts=attempts+1,started_at=? WHERE id=?", now(), t.id); tell(t.production_id);
  const p = t.production_id; try {
    if (!h) throw new Error('No one on the crew knows how to do this.');
    const prod = one('SELECT * FROM productions WHERE id=?', p); prod.brief = J(prod.brief, {});
    const out = await h.run({ prod, task: t, get state() { return stateOf(p); }, patch: f => { if (!ac.signal.aborted) patch(p, f); }, log: (m, l) => log(p, t.agent, m, l), add: x => addTasks(p, x), progress: (v, note) => { prog.set(t.id, { p: v, note }); tell(p); }, signal: ac.signal, out: k => J(one('SELECT output FROM tasks WHERE production_id=? AND key=?', p, k)?.output, null) });
    if (!ac.signal.aborted) run("UPDATE tasks SET status='done',output=?,error=NULL,finished_at=? WHERE id=?", JSON.stringify(out ?? {}), now(), t.id);
  } catch (e: any) {
    if (ac.signal.aborted) return;
    if (e.hold) { run("UPDATE tasks SET status='waiting',attempts=0 WHERE id=?", t.id); return; }         // waiting on the owner
    if (e.requeue) { run("UPDATE tasks SET status='waiting',attempts=0 WHERE id=?", t.id); return; }      // sent a dependency back; this step runs again after it
    const n = t.attempts + 1, max = h?.attempts ?? 1, msg = String(e.message ?? e).slice(0, 400);
    if (n < max && !/isn’t installed|allowed|can’t be made/.test(msg)) { run("UPDATE tasks SET status='waiting',error=?,not_before=? WHERE id=?", msg, now() + 800 * 3 ** n, t.id); log(p, t.agent, `${msg} Trying again.`, 'warn'); }
    else if (h?.optional) { run("UPDATE tasks SET status='skipped',error=?,finished_at=? WHERE id=?", msg, now(), t.id); log(p, t.agent, `Went without “${t.title}”. ${msg}`, 'warn'); }
    else run("UPDATE tasks SET status='failed',error=?,finished_at=? WHERE id=?", msg, now(), t.id);
  } finally { running.delete(t.id); live.delete(t.id); prog.delete(t.id); if (one('SELECT 1 FROM productions WHERE id=?', p)) tell(p); setImmediate(kick); }
}
