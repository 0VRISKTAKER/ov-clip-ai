import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
export class ApiError extends Error { status: number; code: string; constructor(m: string, s: number, c: string) { super(m); this.status = s; this.code = c; } }
export async function api<T = any>(path: string, o: { method?: string; body?: any; signal?: AbortSignal } = {}): Promise<T> {
  const form = o.body instanceof FormData; let r: Response;
  try { r = await fetch('/api' + path, { method: o.method ?? (o.body !== undefined ? 'POST' : 'GET'), signal: o.signal, headers: o.body !== undefined && !form ? { 'content-type': 'application/json' } : {}, body: o.body === undefined ? undefined : form ? o.body : JSON.stringify(o.body) }); } catch (e: any) { if (e.name === 'AbortError') throw e; throw new ApiError('Wunderlark isn’t answering. Check that it’s still running.', 0, 'offline'); }
  const j = await r.json().catch(() => ({})); if (!r.ok) { if (r.status === 401 && path !== '/me') session.set(null); throw new ApiError(j.error ?? 'Something went wrong. Try again.', r.status, j.code ?? 'error'); } return j;
}
export const post = <T = any>(p: string, body: any = {}) => api<T>(p, { method: 'POST', body }); export const put = <T = any>(p: string, body: any = {}) => api<T>(p, { method: 'PUT', body }); export const patch = <T = any>(p: string, body: any = {}) => api<T>(p, { method: 'PATCH', body }); export const del = <T = any>(p: string, body: any = {}) => api<T>(p, { method: 'DELETE', body });
export const upload = (f: File | Blob, name = 'recording.webm') => { const d = new FormData(); d.append('file', f, (f as File).name ?? name); return api('/assets', { method: 'POST', body: d }); };

function store<T>(v: T) { const s = new Set<() => void>(); return { get: () => v, set: (n: T | ((o: T) => T)) => { v = typeof n === 'function' ? (n as any)(v) : n; s.forEach(f => f()); }, sub: (f: () => void) => { s.add(f); return () => { s.delete(f); }; } }; }
export function useStore<T>(s: { get: () => T; sub: (f: () => void) => () => void }) { return useSyncExternalStore(s.sub, s.get); }
export interface Me { id: string; handle: string; name: string; bio: string; avatar: string | null; role: string; settings: Record<string, any>; unread: number; followers: number; following: number }
export const session = store<Me | null | undefined>(undefined);
export const toasts = store<{ id: number; text: string; bad?: boolean }[]>([]); let tid = 0;
export const toast = (text: string, bad = false) => { const id = ++tid; toasts.set(l => [...l.slice(-2), { id, text, bad }]); setTimeout(() => toasts.set(l => l.filter(x => x.id !== id)), bad ? 6000 : 3200); };
export const oops = (e: any) => { if (e?.name !== 'AbortError') toast(e?.message ?? 'Something went wrong.', true); };

/* Routing */
const loc = store(location.pathname + location.search); addEventListener('popstate', () => loc.set(location.pathname + location.search));
/** An open editor registers here to finish saving before the page changes. */
export const go = (to: string, replace = false) => { history[replace ? 'replaceState' : 'pushState'](null, '', to); loc.set(to); document.querySelector('main')?.scrollTo(0, 0); };
export const useLoc = () => useStore(loc);

/* Live channel */
const L = new Set<(m: any) => void>(); let sock: WebSocket | null = null, retry = 0, wanted = false;
export function live(on: boolean) { wanted = on; if (!on) { sock?.close(); sock = null; return; } if (sock && sock.readyState < 2) return; const s = sock = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/live`); s.onopen = () => { if (retry) L.forEach(f => f({ t: 'reconnected' })); retry = 0; }; s.onmessage = e => { const m = JSON.parse(e.data); L.forEach(f => f(m)); }; s.onclose = () => { if (wanted && sock === s) setTimeout(() => wanted && live(true), Math.min(15000, 800 * 2 ** retry++)); }; }
export function useLive(f: (m: any) => void) { const r = useRef(f); r.current = f; useEffect(() => { const g = (m: any) => r.current(m); L.add(g); return () => { L.delete(g); }; }, []); }

export function useData<T = any>(path: string | null) {
  const [s, set] = useState<{ data?: T; error?: ApiError; path: string | null }>({ path }); const n = useRef(0);
  const load = useCallback(() => { if (!path) return Promise.resolve(); const k = ++n.current; return api<T>(path).then(data => { if (k === n.current) set({ data, path }); }, error => { if (k === n.current) set(o => ({ data: o.path === path ? o.data : undefined, error, path })); }); }, [path]);
  useEffect(() => { load(); return () => { n.current++; }; }, [load]); const cur = s.path === path; const setData = useCallback((f: (d: T) => T) => set(o => o.data === undefined ? o : { ...o, data: f(o.data) }), []);
  return { data: cur ? s.data : undefined, error: cur ? s.error : undefined, reload: load, setData };
}
/** Follow one background job until it settles. */
export function useJob(done: (j: any) => void) { const [job, set] = useState<any>(null); const id = useRef<string | null>(null), cb = useRef(done); cb.current = done; const take = (j: any) => { if (!j || j.id !== id.current) return; set(j); if (j.status !== 'running') { id.current = null; if (j.status === 'done') cb.current(j); else if (j.status === 'failed') toast(j.error, true); } }; useLive(m => { if (m.t === 'job') take(m.job); if (m.t === 'reconnected' && id.current) api('/jobs/' + id.current).then(take, () => { }); }); const start = async (p: Promise<{ job: string }>) => { try { const r = await p; id.current = r.job; set({ id: r.job, status: 'running', progress: 0, note: 'Starting' }); take(await api('/jobs/' + r.job)); } catch (e) { oops(e); } }; return { job, busy: job?.status === 'running', start, cancel: () => id.current && post(`/jobs/${id.current}/cancel`).catch(oops) }; }

export const ago = (t: number) => { const s = (Date.now() - t) / 1000; if (s < 60) return 'now'; if (s < 3600) return `${Math.floor(s / 60)}m`; if (s < 86400) return `${Math.floor(s / 3600)}h`; if (s < 604800) return `${Math.floor(s / 86400)}d`; return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); };
export const clock = (s = 0) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; export const count = (n: number) => n < 1000 ? String(n) : n < 1e6 ? `${(n / 1000).toFixed(n < 1e4 ? 1 : 0)}K` : `${(n / 1e6).toFixed(1)}M`;
export const size = (b: number) => b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b > 1e6 ? `${Math.round(b / 1e6)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`; export const plural = (n: number, w: string) => `${count(n)} ${w}${n === 1 ? '' : 's'}`;
