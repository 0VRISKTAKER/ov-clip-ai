import { DatabaseSync, type SQLInputValue } from 'node:sqlite'; import crypto from 'node:crypto';
import { cfg, ensureDirs } from './config.ts';

const migrations: string[] = [`
CREATE TABLE users(id TEXT PRIMARY KEY, handle TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL, bio TEXT NOT NULL DEFAULT '',
  avatar_asset TEXT, pw TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'user', adult INTEGER NOT NULL, settings TEXT NOT NULL DEFAULT '{}',
  suspended INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE TABLE sessions(token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, device TEXT, created_at INTEGER, expires_at INTEGER);
CREATE TABLE assets(id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, mime TEXT NOT NULL,
  file TEXT NOT NULL, bytes INTEGER NOT NULL, width INTEGER, height INTEGER, duration REAL, visibility TEXT NOT NULL DEFAULT 'private',
  source TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', meta TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL);
CREATE INDEX assets_owner ON assets(owner_id, created_at DESC);
CREATE TABLE universes(id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, logline TEXT NOT NULL DEFAULT '',
  bible TEXT NOT NULL DEFAULT '{}', visibility TEXT NOT NULL DEFAULT 'private', created_at INTEGER NOT NULL);
CREATE TABLE canon(id TEXT PRIMARY KEY, universe_id TEXT NOT NULL REFERENCES universes(id) ON DELETE CASCADE, fact TEXT NOT NULL, production_id TEXT, created_at INTEGER NOT NULL);
CREATE TABLE characters(id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, tagline TEXT NOT NULL DEFAULT '',
  visibility TEXT NOT NULL DEFAULT 'private', data TEXT NOT NULL, voice TEXT NOT NULL, speed REAL NOT NULL DEFAULT 1, portrait_asset TEXT,
  universe_id TEXT REFERENCES universes(id) ON DELETE SET NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE INDEX characters_owner ON characters(owner_id, updated_at DESC);
CREATE TABLE relationships(id TEXT PRIMARY KEY, a TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE, b TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE, kind TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', UNIQUE(a,b));
CREATE TABLE memories(id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, character_id TEXT REFERENCES characters(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, content TEXT NOT NULL, embedding BLOB, importance REAL NOT NULL DEFAULT .5, created_at INTEGER NOT NULL, used_at INTEGER);
CREATE INDEX memories_scope ON memories(owner_id, character_id);
CREATE TABLE conversations(id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, title TEXT NOT NULL, characters TEXT NOT NULL,
  remembered_upto INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE messages(id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE, seq INTEGER NOT NULL, role TEXT NOT NULL,
  character_id TEXT, content TEXT NOT NULL, audio_asset TEXT, created_at INTEGER NOT NULL, UNIQUE(conversation_id, seq));
CREATE TABLE shows(id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, universe_id TEXT REFERENCES universes(id) ON DELETE SET NULL,
  title TEXT NOT NULL, kind TEXT NOT NULL, logline TEXT NOT NULL DEFAULT '', cover_asset TEXT, visibility TEXT NOT NULL DEFAULT 'private', created_at INTEGER NOT NULL);
CREATE TABLE productions(id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, title TEXT NOT NULL, status TEXT NOT NULL, brief TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT '{}', universe_id TEXT REFERENCES universes(id) ON DELETE SET NULL, show_id TEXT REFERENCES shows(id) ON DELETE SET NULL,
  final_asset TEXT, poster_asset TEXT, project_id TEXT, error TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE episodes(id TEXT PRIMARY KEY, show_id TEXT NOT NULL REFERENCES shows(id) ON DELETE CASCADE, season INTEGER NOT NULL DEFAULT 1, number INTEGER NOT NULL,
  title TEXT NOT NULL, production_id TEXT REFERENCES productions(id) ON DELETE SET NULL, video_asset TEXT, created_at INTEGER NOT NULL, UNIQUE(show_id, season, number));
CREATE TABLE tasks(id TEXT PRIMARY KEY, production_id TEXT NOT NULL REFERENCES productions(id) ON DELETE CASCADE, key TEXT NOT NULL, agent TEXT NOT NULL, title TEXT NOT NULL,
  deps TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL DEFAULT 'waiting', attempts INTEGER NOT NULL DEFAULT 0, input TEXT NOT NULL DEFAULT '{}', output TEXT,
  error TEXT, not_before INTEGER NOT NULL DEFAULT 0, ord INTEGER NOT NULL, started_at INTEGER, finished_at INTEGER, UNIQUE(production_id, key));
CREATE TABLE events(id INTEGER PRIMARY KEY AUTOINCREMENT, production_id TEXT NOT NULL REFERENCES productions(id) ON DELETE CASCADE, at INTEGER NOT NULL, agent TEXT NOT NULL, level TEXT NOT NULL, message TEXT NOT NULL);
CREATE TABLE jobs(id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, input TEXT NOT NULL, status TEXT NOT NULL,
  progress REAL NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', output TEXT, error TEXT, created_at INTEGER NOT NULL, finished_at INTEGER);
CREATE TABLE projects(id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, title TEXT NOT NULL, timeline TEXT NOT NULL, production_id TEXT,
  rev INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE project_revisions(project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, rev INTEGER NOT NULL, timeline TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(project_id, rev));
CREATE TABLE posts(id TEXT PRIMARY KEY, author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '[]', asset_id TEXT, poster_asset TEXT, character_id TEXT, show_id TEXT, visibility TEXT NOT NULL DEFAULT 'public', state TEXT NOT NULL DEFAULT 'live',
  ai_generated INTEGER NOT NULL DEFAULT 1, views INTEGER NOT NULL DEFAULT 0, shares INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE INDEX posts_live ON posts(state, visibility, created_at DESC);
CREATE TABLE likes(user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE, created_at INTEGER NOT NULL, PRIMARY KEY(user_id, post_id));
CREATE TABLE views(user_id TEXT NOT NULL, post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE, day INTEGER NOT NULL, PRIMARY KEY(user_id, post_id, day));
CREATE TABLE comments(id TEXT PRIMARY KEY, post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE, author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, character_id TEXT, body TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'live', created_at INTEGER NOT NULL);
CREATE TABLE follows(follower TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, followee TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at INTEGER NOT NULL, PRIMARY KEY(follower, followee));
CREATE TABLE blocks(blocker TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, blocked TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at INTEGER NOT NULL, PRIMARY KEY(blocker, blocked));
CREATE TABLE reports(id TEXT PRIMARY KEY, reporter_id TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL, reason TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'open', resolution TEXT, created_at INTEGER NOT NULL);
CREATE TABLE notifications(id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, text TEXT NOT NULL, link TEXT NOT NULL DEFAULT '', read INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE INDEX notif_user ON notifications(user_id, created_at DESC);
CREATE TABLE collections(id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, title TEXT NOT NULL, visibility TEXT NOT NULL DEFAULT 'private', created_at INTEGER NOT NULL);
CREATE TABLE collection_items(collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE, post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE, created_at INTEGER NOT NULL, PRIMARY KEY(collection_id, post_id));
CREATE TABLE dms(id TEXT PRIMARY KEY, a TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, b TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, from_id TEXT NOT NULL, body TEXT NOT NULL, post_id TEXT, read INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE INDEX dms_pair ON dms(a, b, created_at);
CREATE TABLE rooms(id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, topic TEXT NOT NULL DEFAULT '', mode TEXT NOT NULL DEFAULT 'hangout',
  visibility TEXT NOT NULL DEFAULT 'public', invite TEXT NOT NULL, characters TEXT NOT NULL DEFAULT '[]', starts_at INTEGER, created_at INTEGER NOT NULL);
CREATE TABLE room_members(room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, banned INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(room_id, user_id));
CREATE TABLE room_messages(id TEXT PRIMARY KEY, room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, user_id TEXT, character_id TEXT, name TEXT NOT NULL, body TEXT NOT NULL, audio_asset TEXT, created_at INTEGER NOT NULL);
CREATE TABLE voices(id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, sample_asset TEXT NOT NULL, consent_phrase TEXT NOT NULL, heard TEXT NOT NULL, match REAL NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE trend_runs(id TEXT PRIMARY KEY, geo TEXT NOT NULL, result TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE http_cache(url TEXT PRIMARY KEY, body TEXT NOT NULL, status INTEGER NOT NULL, fetched_at INTEGER NOT NULL);
CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE VIRTUAL TABLE search USING fts5(kind UNINDEXED, ref UNINDEXED, title, body, tokenize='porter unicode61');
`];

let _db: DatabaseSync | undefined;
export function open(file?: string) {
  ensureDirs();
  const d = new DatabaseSync(file ?? cfg.db);
  d.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA synchronous=NORMAL;');
  const v = (d.prepare('PRAGMA user_version').get() as any).user_version as number;
  for (let i = v; i < migrations.length; i++) { d.exec('BEGIN'); try { d.exec(migrations[i]); d.exec(`PRAGMA user_version=${i + 1}`); d.exec('COMMIT'); } catch (e) { d.exec('ROLLBACK'); throw e; } }
  return (_db = d);
}
const db = () => _db ?? open();
export const closeDb = () => { _db?.close(); _db = undefined; };
type P = SQLInputValue[];
export const one = <T = any>(sql: string, ...p: P) => db().prepare(sql).get(...p) as T | undefined;
export const all = <T = any>(sql: string, ...p: P) => db().prepare(sql).all(...p) as T[];
export const run = (sql: string, ...p: P) => db().prepare(sql).run(...p);
export function tx<T>(fn: () => T): T { db().exec('BEGIN IMMEDIATE'); try { const r = fn(); db().exec('COMMIT'); return r; } catch (e) { db().exec('ROLLBACK'); throw e; } }
/** Insert a plain object. Column names always come from code, never from request input. */
export function insert(table: string, row: Record<string, any>) {
  const k = Object.keys(row);
  run(`INSERT INTO ${table}(${k.join(',')}) VALUES(${k.map(() => '?').join(',')})`, ...k.map(x => val(row[x])));
}
export function update(table: string, id: string, row: Record<string, any>) {
  const k = Object.keys(row); if (!k.length) return;
  run(`UPDATE ${table} SET ${k.map(x => x + '=?').join(',')} WHERE id=?`, ...k.map(x => val(row[x])), id);
}
const val = (v: any): SQLInputValue => v === undefined ? null : typeof v === 'boolean' ? +v : v !== null && typeof v === 'object' && !(v instanceof Uint8Array) ? JSON.stringify(v) : v;
export const uid = () => crypto.randomBytes(9).toString('base64url');
export const now = () => Date.now();
export const J = <T = any>(s: any, d?: T): T => { try { return s == null ? d as T : JSON.parse(s); } catch { return d as T; } };
export const getSetting = <T = any>(k: string, d?: T): T => J(one('SELECT value FROM settings WHERE key=?', k)?.value, d);
export const setSetting = (k: string, v: any) => run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, JSON.stringify(v));
export function index(kind: string, ref: string, title: string, body: string) { unindex(kind, ref); run('INSERT INTO search(kind,ref,title,body) VALUES(?,?,?,?)', kind, ref, title, body); }
export const unindex = (kind: string, ref: string) => { run('DELETE FROM search WHERE kind=? AND ref=?', kind, ref); };
