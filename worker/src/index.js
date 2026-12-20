const MAX_UPLOAD_BYTES = 150 * 1024 * 1024 * 1024;
const MAX_DAILY_GUEST_UPLOAD_BYTES = 300 * 1024 * 1024 * 1024;
const MAX_DAILY_GUEST_UPLOADS = 5;
const MAX_SINGLE_UPLOAD_BYTES = 100 * 1024 * 1024;
const MAX_MULTIPART_PARTS = 10000;
const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const UPLOAD_KEY_RE = /^uploads\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers }
  });
}
function cors(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = (env.APP_ORIGINS || "").split(",").map(x => x.trim()).filter(Boolean);
  const headers = { "Vary": "Origin" };
  if (allowed.includes(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "GET,POST,PUT,OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Authorization,Content-Type";
    headers["Access-Control-Max-Age"] = "86400";
  }
  return headers;
}
function constantTimeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return mismatch === 0;
}
async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}
async function authorize(request, env) {
  const actual = request.headers.get("Authorization") || "";
  if (env.API_TOKEN && constantTimeEqual(actual, `Bearer ${env.API_TOKEN}`)) return { admin: true };
  if (!env.DB || !actual.startsWith("Bearer ")) return null;
  const tokenHash = await sha256Hex(actual.slice(7));
  const row = await env.DB.prepare("SELECT token_hash FROM guest_sessions WHERE token_hash = ? AND expires_at > datetime('now')").bind(tokenHash).first();
  return row ? { admin: false, sessionHash: tokenHash } : null;
}
async function ownsUpload(env, auth, objectId, uploadId = null) {
  if (auth.admin) return true;
  if (!auth.sessionHash) return false;
  const row = uploadId
    ? await env.DB.prepare("SELECT object_id FROM upload_sessions WHERE object_id = ? AND session_hash = ? AND upload_id = ?").bind(objectId, auth.sessionHash, uploadId).first()
    : await env.DB.prepare("SELECT object_id FROM upload_sessions WHERE object_id = ? AND session_hash = ? AND completed = 1").bind(objectId, auth.sessionHash).first();
  return !!row;
}
async function ownsJob(env, auth, jobId) {
  if (auth.admin) return true;
  if (!auth.sessionHash) return false;
  const row = await env.DB.prepare("SELECT job_id FROM job_sessions WHERE job_id = ? AND session_hash = ?").bind(jobId, auth.sessionHash).first();
  return !!row;
}
async function withinUploadQuota(env, auth, incomingBytes) {
  if (auth.admin) return true;
  const usage = await env.DB.prepare("SELECT COUNT(*) AS count, COALESCE(SUM(size), 0) AS bytes FROM upload_sessions WHERE session_hash = ? AND created_at > datetime('now', '-1 day')").bind(auth.sessionHash).first();
  return Number(usage?.count || 0) < MAX_DAILY_GUEST_UPLOADS &&
    Number(usage?.bytes || 0) + Number(incomingBytes || 0) <= MAX_DAILY_GUEST_UPLOAD_BYTES;
}
function id() { return crypto.randomUUID(); }
function safeId(value) { return ID_RE.test(value || ""); }
function allowedImportUrl(raw, env) {
  let url;
  try { url = new URL(raw); } catch { throw new Error("Enter a valid URL."); }
  if (url.protocol !== "https:" || url.username || url.password || url.port || url.hostname.startsWith("[") || /^\d{1,3}(\.\d{1,3}){3}$/.test(url.hostname)) {
    throw new Error("Only public HTTPS media URLs are accepted.");
  }
  if (url.hostname === "localhost" || url.hostname.endsWith(".localhost") || url.hostname.endsWith(".local") || url.hostname.endsWith(".internal")) {
    throw new Error("Local and private network hosts cannot be imported.");
  }
  const hosts = (env.IMPORT_HOSTS || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean);
  const hostname = url.hostname.toLowerCase();
  const allowed = hosts.some(host => host.startsWith("*.") ? hostname.endsWith(host.slice(1)) && hostname !== host.slice(2) : hostname === host);
  if (!allowed) throw new Error("This host is not enabled for direct media import.");
  return url;
}
async function fetchAllowedMedia(initialUrl, env) {
  let current = initialUrl;
  for (let hop = 0; hop <= 5; hop++) {
    // Revalidate every redirect destination against the HTTPS host allowlist.
    current = allowedImportUrl(current.href, env);
    let response;
    try {
      response = await fetch(current.href, {
        redirect: "manual",
        headers: { "User-Agent": "OV-CLIP-AI/0.1 media importer" }
      });
    } catch {
      throw new Error("The source could not be reached.");
    }
    if (![301, 302, 303, 307, 308].includes(response.status)) return { response, url: current };
    const location = response.headers.get("Location");
    if (!location || hop === 5) throw new Error("The source redirected too many times or returned an invalid redirect.");
    let next;
    try { next = new URL(location, current); } catch { throw new Error("The source returned an invalid redirect URL."); }
    if (next.protocol !== "https:") throw new Error("Redirects must remain on HTTPS.");
    current = next;
  }
  throw new Error("The source redirected too many times.");
}

async function handle(request, env) {
  const headers = cors(request, env);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  const url = new URL(request.url);
  if (url.pathname === "/api/health" && request.method === "GET") {
    const missingBindings = ["DB", "MEDIA", "JOBS"].filter(key => !env[key]);
    const missingConfiguration = ["API_TOKEN", "PROCESSOR_URL", "PROCESSOR_TOKEN", "PROCESSOR_CALLBACK_TOKEN"].filter(key => !env[key]);
    let processorHealth = null;
    if (url.searchParams.get("deep") === "1") {
      processorHealth = { reachable: false, configured: false };
      if (env.PROCESSOR_URL) {
        try {
          const response = await fetch(env.PROCESSOR_URL.replace(/\\/$/, "") + "/health", {
            signal: AbortSignal.timeout(4000)
          });
          let details = {};
          try { details = await response.json(); } catch {}
          processorHealth = {
            reachable: response.ok,
            httpStatus: response.status,
            configured: details.configured === true,
            missingConfiguration: Array.isArray(details.missingConfiguration) ? details.missingConfiguration : []
          };
        } catch {
          processorHealth = { reachable: false, configured: false };
        }
      }
    }
    return json({
      ok: true,
      service: "OV CLIP AI API",
      version: "0.1.0",
      configured: missingBindings.length === 0 && missingConfiguration.length === 0,
      missingBindings,
      missingConfiguration,
      mediaProcessorConfigured: !!env.PROCESSOR_URL,
      ...(processorHealth ? { processor: processorHealth } : {})
    }, 200, headers);
  }
  if (url.pathname === "/api/session" && request.method === "POST") {
    if (!env.DB || !env.API_TOKEN) return json({ error: "Guest sessions are not configured on the server." }, 503, headers);
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS guest_sessions (token_hash TEXT PRIMARY KEY, ip_hash TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL)").run();
    await env.DB.prepare("CREATE INDEX IF NOT EXISTS guest_sessions_ip_created ON guest_sessions(ip_hash, created_at)").run();
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS upload_sessions (object_id TEXT PRIMARY KEY, session_hash TEXT NOT NULL, upload_id TEXT NOT NULL, size INTEGER NOT NULL DEFAULT 0, completed INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL)").run();
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS job_sessions (job_id TEXT PRIMARY KEY, session_hash TEXT NOT NULL, created_at TEXT NOT NULL)").run();
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const ipHash = await sha256Hex(env.API_TOKEN + ":" + ip);
    const recent = await env.DB.prepare("SELECT COUNT(*) AS count FROM guest_sessions WHERE ip_hash = ? AND created_at > datetime('now', '-1 day')").bind(ipHash).first();
    if (Number(recent?.count || 0) >= 30) return json({ error: "Too many guest sessions from this network. Try again later." }, 429, headers);
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    const sessionToken = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
    const tokenHash = await sha256Hex(sessionToken);
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    const expiresAtSql = expiresAt.slice(0, 19).replace("T", " ");
    await env.DB.prepare("INSERT INTO guest_sessions (token_hash, ip_hash, created_at, expires_at) VALUES (?, ?, datetime('now'), ?)").bind(tokenHash, ipHash, expiresAtSql).run();
    return json({ sessionToken, expiresAt, mode: "guest" }, 201, headers);
  }
  const callbackMatch = url.pathname.match(/^\/internal\/jobs\/([0-9a-f-]{36})\/complete$/i);
  if (callbackMatch && request.method === "POST") {
    if (!env.PROCESSOR_CALLBACK_TOKEN || !constantTimeEqual(request.headers.get("Authorization") || "", "Bearer " + env.PROCESSOR_CALLBACK_TOKEN)) return json({ error: "Unauthorized processor callback." }, 401, headers);
    if (!env.DB) return json({ error: "Database is not configured." }, 503, headers);
    let body;
    try { body = await request.json(); } catch { return json({ error: "Expected JSON body." }, 400, headers); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "Expected a JSON object." }, 400, headers);
    const status = ["processing", "complete", "failed"].includes(body.status) ? body.status : null;
    if (!status) return json({ error: "Invalid job status." }, 422, headers);
    const result = status === "complete" && body.result && Array.isArray(body.result.clips) ? JSON.stringify(body.result) : null;
    if (status === "complete" && !result) return json({ error: "Completed jobs must include clip results." }, 422, headers);
    const progress = status === "complete" ? 100 : status === "failed" ? 0 : Math.max(0, Math.min(99, Number(body.progress) || 0));
    const changed = await env.DB.prepare("UPDATE jobs SET status=?, progress=?, stage=?, result_json=COALESCE(?, result_json), error=?, updated_at=CURRENT_TIMESTAMP WHERE id=? AND status NOT IN ('complete','failed','cancelled','blocked')").bind(status, progress, String(body.stage || status).slice(0, 80), result, status === "failed" ? String(body.error || "Processing failed").slice(0, 1000) : null, callbackMatch[1]).run();
    if (!changed.meta?.changes) return json({ error: "Job not found." }, 404, headers);
    return json({ ok: true }, 200, headers);
  }
  const auth = await authorize(request, env);
  if (!auth) return json({ error: "Guest session expired. Reopen the app to reconnect." }, 401, headers);
  if (url.pathname === "/api/uploads" && request.method === "POST") {
    if (!env.MEDIA) return json({ error: "Media storage is not configured." }, 503, headers);
    const type = request.headers.get("Content-Type") || "";
    const length = Number(request.headers.get("Content-Length") || 0);
    if (!type.toLowerCase().startsWith("video/")) return json({ error: "Upload must be a video file." }, 415, headers);
    if (!length || length > MAX_SINGLE_UPLOAD_BYTES) return json({ error: "Use multipart upload for videos over 100 MB." }, 413, headers);
    if (!await withinUploadQuota(env, auth, length)) return json({ error: "Guest upload limit reached: up to 5 uploads and 300 GiB per 24 hours." }, 429, headers);
    const objectId = id();
    const objectKey = `uploads/${objectId}`;
    await env.MEDIA.put(objectKey, request.body, { httpMetadata: { contentType: type } });
    if (!auth.admin) await env.DB.prepare("INSERT INTO upload_sessions (object_id, session_hash, upload_id, size, completed, created_at) VALUES (?, ?, ?, ?, 1, datetime('now'))").bind(objectId, auth.sessionHash, objectId, length).run();
    return json({ uploadId: objectId, objectKey, bytes: length }, 201, headers);
  }

  // Each part is sent as a separate small request, avoiding the Worker body-size ceiling.
  if (url.pathname === "/api/uploads/multipart" && request.method === "POST") {
    if (!env.MEDIA) return json({ error: "Media storage is not configured." }, 503, headers);
    let body;
    try { body = await request.json(); } catch { return json({ error: "Expected upload metadata." }, 400, headers); }
    const size = Number(body.size), type = String(body.contentType || "");
    if (!type.toLowerCase().startsWith("video/")) return json({ error: "Upload must be a video file." }, 415, headers);
    if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_UPLOAD_BYTES) return json({ error: "Video exceeds the 150 GiB upload limit." }, 413, headers);
    if (!await withinUploadQuota(env, auth, size)) return json({ error: "Guest upload limit reached: up to 5 uploads and 300 GiB per 24 hours." }, 429, headers);
    const objectId = id(), objectKey = `uploads/${objectId}`;
    const upload = await env.MEDIA.createMultipartUpload(objectKey, { httpMetadata: { contentType: type } });
    if (!auth.admin) await env.DB.prepare("INSERT INTO upload_sessions (object_id, session_hash, upload_id, size, completed, created_at) VALUES (?, ?, ?, ?, 0, datetime('now'))").bind(objectId, auth.sessionHash, upload.uploadId, size).run();
    return json({ objectId, objectKey, uploadId: upload.uploadId, size }, 201, headers);
  }
  const partMatch = url.pathname.match(/^\/api\/uploads\/([0-9a-f-]{36})\/parts\/(\d+)$/i);
  if (partMatch && request.method === "PUT") {
    if (!env.MEDIA) return json({ error: "Media storage is not configured." }, 503, headers);
    const partNumber = Number(partMatch[2]), uploadId = url.searchParams.get("uploadId") || "";
    const objectKey = `uploads/${partMatch[1]}`;
    if (!uploadId || !Number.isInteger(partNumber) || partNumber < 1 || partNumber > MAX_MULTIPART_PARTS) return json({ error: "Invalid multipart upload part." }, 400, headers);
    if (!await ownsUpload(env, auth, partMatch[1], uploadId)) return json({ error: "Upload session not found." }, 404, headers);
    const part = await env.MEDIA.resumeMultipartUpload(objectKey, uploadId).uploadPart(partNumber).upload(request.body);
    return json({ partNumber: part.partNumber, etag: part.etag }, 200, headers);
  }
  const completeMatch = url.pathname.match(/^\/api\/uploads\/([0-9a-f-]{36})\/complete$/i);
  if (completeMatch && request.method === "POST") {
    if (!env.MEDIA) return json({ error: "Media storage is not configured." }, 503, headers);
    let body;
    try { body = await request.json(); } catch { return json({ error: "Expected multipart completion details." }, 400, headers); }
    if (!body.uploadId || !Array.isArray(body.parts) || !body.parts.length || body.parts.length > MAX_MULTIPART_PARTS) return json({ error: "Invalid multipart completion details." }, 400, headers);
    const parts = body.parts.map((part, index) => ({ partNumber: Number(part.partNumber), etag: String(part.etag || "") }));
    if (parts.some((part, index) => !Number.isInteger(part.partNumber) || part.partNumber !== index + 1 || !part.etag)) return json({ error: "Upload parts are incomplete or out of order." }, 400, headers);
    const objectKey = `uploads/${completeMatch[1]}`;
    if (!await ownsUpload(env, auth, completeMatch[1], body.uploadId)) return json({ error: "Upload session not found." }, 404, headers);
    const completed = await env.MEDIA.resumeMultipartUpload(objectKey, body.uploadId).complete(parts);
    if (!auth.admin) await env.DB.prepare("UPDATE upload_sessions SET completed = 1 WHERE object_id = ? AND session_hash = ?").bind(completeMatch[1], auth.sessionHash).run();
    return json({ objectKey, bytes: completed.size || null, uploaded: true }, 200, headers);
  }

  if (url.pathname === "/api/imports/direct" && request.method === "POST") {
    let body;
    try { body = await request.json(); } catch { return json({ error: "Expected JSON body." }, 400, headers); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "Expected a JSON object." }, 400, headers);
    let source;
    try { source = allowedImportUrl(body.url, env); } catch (e) { return json({ error: e.message }, 422, headers); }
    if (!env.MEDIA) return json({ error: "Media storage is not configured." }, 503, headers);
    let fetched;
    try { fetched = await fetchAllowedMedia(source, env); }
    catch (e) { return json({ error: e.message }, 422, headers); }
    const { response, url: finalSource } = fetched;
    if (!response.ok) return json({ error: `Source returned HTTP ${response.status}.` }, 502, headers);
    const suppliedType = (response.headers.get("Content-Type") || "").split(";")[0].toLowerCase();
    const extension = finalSource.pathname.match(/\.(mp4|mov|webm|m4v)$/i)?.[1]?.toLowerCase() || "";
    const type = suppliedType.startsWith("video/") ? suppliedType : ({ mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm", m4v: "video/x-m4v" }[extension] || "");
    if (!type) return json({ error: "URL did not return a recognized video file." }, 415, headers);
    const declaredSize = Number(response.headers.get("Content-Length") || 0);
    if (!declaredSize) return json({ error: "This direct link does not provide a file size. Use a direct media link with a Content-Length header or upload the video." }, 411, headers);
    if (declaredSize > MAX_UPLOAD_BYTES) return json({ error: "Direct import exceeds the 150 GiB limit." }, 413, headers);
    if (!await withinUploadQuota(env, auth, declaredSize)) return json({ error: "Guest upload limit reached: up to 5 uploads and 300 GiB per 24 hours." }, 429, headers);
    if (!response.body) return json({ error: "The source returned an empty media stream." }, 502, headers);
    const objectId = id(), objectKey = `uploads/${objectId}`;
    const upload = await env.MEDIA.createMultipartUpload(objectKey, { httpMetadata: { contentType: type } });
    const parts = [];
    const partSize = 32 * 1024 * 1024;
    let pending = new Uint8Array(0), total = 0, partNumber = 1;
    try {
      const reader = response.body.getReader();
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > MAX_UPLOAD_BYTES || (declaredSize && total > declaredSize)) throw new Error("The source exceeded its declared or maximum size.");
        let offset = 0;
        while (offset < value.length) {
          const take = Math.min(partSize - pending.length, value.length - offset);
          const next = new Uint8Array(pending.length + take);
          next.set(pending);
          next.set(value.subarray(offset, offset + take), pending.length);
          pending = next;
          offset += take;
          if (pending.length === partSize) {
            if (partNumber > MAX_MULTIPART_PARTS) throw new Error("The source exceeds the multipart part limit.");
            const part = await upload.uploadPart(partNumber).upload(pending);
            parts.push({ partNumber: part.partNumber, etag: part.etag });
            partNumber++;
            pending = new Uint8Array(0);
          }
        }
      }
      if (pending.length) {
        if (partNumber > MAX_MULTIPART_PARTS) throw new Error("The source exceeds the multipart part limit.");
        const part = await upload.uploadPart(partNumber).upload(pending);
        parts.push({ partNumber: part.partNumber, etag: part.etag });
      }
      if (!parts.length || total !== declaredSize) throw new Error("The source stream was empty or incomplete.");
      await upload.complete(parts);
    } catch (e) {
      try { await upload.abort(); } catch {}
      return json({ error: `Video import failed: ${String(e.message || e).slice(0, 300)}` }, 502, headers);
    }
    if (!auth.admin) await env.DB.prepare("INSERT INTO upload_sessions (object_id, session_hash, upload_id, size, completed, created_at) VALUES (?, ?, ?, ?, 1, datetime('now'))").bind(objectId, auth.sessionHash, objectId, total).run();
    return json({ uploadId: objectId, objectKey, bytes: total, sourceHost: finalSource.hostname }, 201, headers);
  }

  if (url.pathname === "/api/jobs" && request.method === "POST") {
    if (!env.DB || !env.MEDIA || !env.JOBS) return json({ error: "Job processing is not fully configured. D1, R2 and Queue bindings are required." }, 503, headers);
    let body;
    try { body = await request.json(); } catch { return json({ error: "Expected JSON body." }, 400, headers); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "Expected a JSON object." }, 400, headers);
    const objectKey = String(body.objectKey || "");
    if (!UPLOAD_KEY_RE.test(objectKey)) return json({ error: "A valid uploaded media object ID is required." }, 422, headers);
    const objectId = objectKey.slice("uploads/".length);
    if (!await ownsUpload(env, auth, objectId)) return json({ error: "This upload does not belong to your guest session." }, 403, headers);
    if (!auth.admin) {
      const usage = await env.DB.prepare("SELECT COUNT(*) AS count FROM job_sessions WHERE session_hash = ? AND created_at > datetime('now', '-1 day')").bind(auth.sessionHash).first();
      if (Number(usage?.count || 0) >= 5) return json({ error: "Your free guest limit is 5 processing jobs per 24 hours." }, 429, headers);
    }
    const object = await env.MEDIA.head(objectKey);
    if (!object) return json({ error: "Uploaded media was not found." }, 404, headers);
    const jobId = id();
    const settings = {
      clipLength: [15, 30, 45, 60, 90].includes(Number(body.settings?.clipLength)) ? Number(body.settings.clipLength) : 60,
      clipCount: [3, 5, 8].includes(Number(body.settings?.clipCount)) ? Number(body.settings.clipCount) : 5,
      aspectRatio: ["9:16", "1:1", "16:9"].includes(body.settings?.aspectRatio) ? body.settings.aspectRatio : "9:16",
      focalX: Number.isFinite(Number(body.settings?.focalX)) ? Math.max(0, Math.min(100, Number(body.settings.focalX))) : 50,
      focalY: Number.isFinite(Number(body.settings?.focalY)) ? Math.max(0, Math.min(100, Number(body.settings.focalY))) : 50,
      language: String(body.settings?.language || "auto").slice(0, 12),
      momentTypes: Array.isArray(body.settings?.momentTypes) ? body.settings.momentTypes.slice(0, 8).map(x => String(x).slice(0, 24)) : ["best-overall"],
      captionStyle: ["bold", "classic", "minimal"].includes(body.settings?.captionStyle) ? body.settings.captionStyle : "bold",
      captionPosition: ["bottom", "center", "top"].includes(body.settings?.captionPosition) ? body.settings.captionPosition : "bottom"
    };
    await env.DB.prepare("INSERT INTO jobs (id, object_key, status, settings_json, created_at, updated_at) VALUES (?, ?, 'queued', ?, datetime('now'), datetime('now'))").bind(jobId, objectKey, JSON.stringify(settings)).run();
    if (!auth.admin) await env.DB.prepare("INSERT INTO job_sessions (job_id, session_hash, created_at) VALUES (?, ?, datetime('now'))").bind(jobId, auth.sessionHash).run();
    await env.JOBS.send({ jobId, objectKey, settings });
    return json({ jobId, status: "queued" }, 202, headers);
  }

  const match = url.pathname.match(/^\/api\/jobs\/([0-9a-f-]{36})$/i);
  if (match && request.method === "GET") {
    if (!env.DB) return json({ error: "Database is not configured." }, 503, headers);
    const jobId = match[1];
    if (!await ownsJob(env, auth, jobId)) return json({ error: "Job not found." }, 404, headers);
    const row = await env.DB.prepare("SELECT id, status, progress, stage, result_json, error, created_at, updated_at FROM jobs WHERE id = ?").bind(jobId).first();
    if (!row) return json({ error: "Job not found." }, 404, headers);
    return json({ ...row, result: row.result_json ? JSON.parse(row.result_json) : null }, 200, headers);
  }
  const renderMatch = url.pathname.match(/^\/api\/jobs\/([0-9a-f-]{36})\/clips\/(\d+)\/render$/i);
  if (renderMatch && request.method === "POST") {
    if (!env.DB || !env.MEDIA || !env.PROCESSOR_URL || !env.PROCESSOR_TOKEN) return json({ error: "Clip rendering is not configured." }, 503, headers);
    const jobId = renderMatch[1], clipIndex = Number(renderMatch[2]);
    if (!await ownsJob(env, auth, jobId)) return json({ error: "Job not found." }, 404, headers);
    const row = await env.DB.prepare("SELECT object_key, settings_json, result_json, status FROM jobs WHERE id = ?").bind(jobId).first();
    if (!row || row.status !== "complete" || !row.result_json) return json({ error: "Clip is not ready." }, 404, headers);
    const result = JSON.parse(row.result_json), clip = result.clips?.[clipIndex];
    if (!clip || !Number.isInteger(clipIndex) || clipIndex < 0 || clipIndex >= 10) return json({ error: "Clip not found." }, 404, headers);
    let body;
    try { body = await request.json(); } catch { return json({ error: "Expected trim settings." }, 400, headers); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "Expected trim settings." }, 400, headers);
    const start = Number(body.start), end = Number(body.end), duration = Number(result.sourceDuration);
    if (!Number.isFinite(start) || !Number.isFinite(end) || !Number.isFinite(duration) || duration <= 0 || start < 0 || end > duration || end - start < 3) return json({ error: "Trim must stay inside the source and be at least 3 seconds." }, 422, headers);
    const processor = await fetch(env.PROCESSOR_URL.replace(/\/$/, "") + "/jobs/" + jobId + "/clips/" + clipIndex + "/render", {
      method: "POST",
      headers: { "content-type": "application/json", "authorization": "Bearer " + env.PROCESSOR_TOKEN },
      body: JSON.stringify({ jobId, objectKey: row.object_key, clipIndex, start, end, settings: JSON.parse(row.settings_json) })
    });
    if (!processor.ok) {
      const detail = await processor.text();
      return json({ error: "The processor could not render this trim: " + detail.slice(0, 400) }, processor.status >= 400 && processor.status < 600 ? processor.status : 502, headers);
    }
    const rendered = await processor.json();
    if (!rendered.objectKey || !rendered.objectKey.startsWith("outputs/" + jobId + "/")) return json({ error: "Processor returned an invalid render location." }, 502, headers);
    const object = await env.MEDIA.get(rendered.objectKey);
    if (!object) return json({ error: "Rendered clip is missing from storage." }, 502, headers);
    return new Response(object.body, { status: 200, headers: { ...headers, "Content-Type": "video/mp4", "Content-Length": String(object.size), "Content-Disposition": `attachment; filename="ov-clip-${clipIndex + 1}-edited.mp4"`, "Cache-Control": "private, no-store" } });
  }
  const clipMatch = url.pathname.match(/^\/api\/jobs\/([0-9a-f-]{36})\/clips\/(\d+)$/i);
  if (clipMatch && request.method === "GET") {
    if (!env.DB || !env.MEDIA) return json({ error: "Clip storage is not configured." }, 503, headers);
    if (!await ownsJob(env, auth, clipMatch[1])) return json({ error: "Job not found." }, 404, headers);
    const row = await env.DB.prepare("SELECT result_json, status FROM jobs WHERE id = ?").bind(clipMatch[1]).first();
    if (!row || row.status !== "complete" || !row.result_json) return json({ error: "Clip is not ready." }, 404, headers);
    const result = JSON.parse(row.result_json);
    const clip = result.clips?.[Number(clipMatch[2])];
    if (!clip?.objectKey || !clip.objectKey.startsWith("outputs/" + clipMatch[1] + "/")) return json({ error: "Clip not found." }, 404, headers);
    const object = await env.MEDIA.get(clip.objectKey);
    if (!object) return json({ error: "Rendered clip is missing from storage." }, 404, headers);
    return new Response(object.body, { status: 200, headers: { ...headers, "Content-Type": "video/mp4", "Content-Length": String(object.size), "Content-Disposition": "attachment; filename=\"ov-clip-" + (Number(clipMatch[2])+1) + ".mp4\"", "Cache-Control": "private, no-store" } });
  }
  return json({ error: "Not found." }, 404, headers);
}

export default {
  fetch: handle,
  async queue(batch, env) {
    for (const message of batch.messages) {
      const job = message.body;
      if (!env.PROCESSOR_URL || !env.PROCESSOR_TOKEN) {
        await env.DB.prepare("UPDATE jobs SET status='blocked', stage='processor-not-configured', error=?, updated_at=datetime('now') WHERE id=?").bind("The media processing service is not connected yet.", job.jobId).run();
        message.ack();
        continue;
      }
      try {
        const result = await fetch(env.PROCESSOR_URL.replace(/\/$/, "") + "/jobs", {
          method: "POST",
          headers: { "content-type": "application/json", "authorization": `Bearer ${env.PROCESSOR_TOKEN}` },
          body: JSON.stringify(job)
        });
        if (!result.ok) throw new Error(`Processor returned HTTP ${result.status}`);
        // The processor can finish quickly and send its callback before this queue
        // consumer resumes. Never overwrite a terminal callback state with processing.
        await env.DB.prepare("UPDATE jobs SET status=CASE WHEN status IN ('queued','retrying') THEN 'processing' ELSE status END, stage=CASE WHEN status IN ('queued','retrying') THEN 'submitted-to-processor' ELSE stage END, updated_at=datetime('now') WHERE id=?").bind(job.jobId).run();
        message.ack();
      } catch (error) {
        const detail = String(error.message || error).slice(0, 500);
        if (Number(message.attempts || 0) >= 3) {
          await env.DB.prepare("UPDATE jobs SET status='failed', stage='processor-submit-failed', error=?, updated_at=datetime('now') WHERE id=? AND status NOT IN ('complete','failed','cancelled','blocked')").bind(detail, job.jobId).run();
          message.ack();
        } else {
          await env.DB.prepare("UPDATE jobs SET status='retrying', stage='processor-submit-retry', error=?, updated_at=datetime('now') WHERE id=? AND status NOT IN ('complete','failed','cancelled','blocked')").bind(detail, job.jobId).run();
          message.retry();
        }
      }
    }
  }
};
