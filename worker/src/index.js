const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
const ID_RE = /^[0-9a-f-]{36}$/i;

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
    headers["Access-Control-Allow-Methods"] = "GET,POST,OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Authorization,Content-Type";
    headers["Access-Control-Max-Age"] = "86400";
  }
  return headers;
}
function authorized(request, env) {
  const expected = env.API_TOKEN;
  const actual = request.headers.get("Authorization") || "";
  return !!expected && actual === `Bearer ${expected}`;
}
function id() { return crypto.randomUUID(); }
function safeId(value) { return ID_RE.test(value || ""); }
function allowedImportUrl(raw, env) {
  let url;
  try { url = new URL(raw); } catch { throw new Error("Enter a valid URL."); }
  if (url.protocol !== "https:" || url.username || url.password || url.port || url.hostname.startsWith("[") || /^\d{1,3}(\.\d{1,3}){3}$/.test(url.hostname)) {
    throw new Error("Only public HTTPS media URLs are accepted.");
  }
  const hosts = (env.IMPORT_HOSTS || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean);
  if (!hosts.includes(url.hostname.toLowerCase())) throw new Error("This host is not enabled for direct media import.");
  return url;
}
async function handle(request, env) {
  const headers = cors(request, env);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  const url = new URL(request.url);
  if (url.pathname === "/api/health" && request.method === "GET") {
    return json({ ok: true, service: "OV CLIP AI API", version: "0.1.0", mediaProcessorConfigured: !!env.PROCESSOR_URL }, 200, headers);
  }
  if (!authorized(request, env)) return json({ error: "Unauthorized. Configure your private API token." }, 401, headers);
  if (!env.DB || !env.MEDIA || !env.JOBS) return json({ error: "Backend is not fully configured. D1, R2 and Queue bindings are required." }, 503, headers);

  if (url.pathname === "/api/uploads" && request.method === "POST") {
    const type = request.headers.get("Content-Type") || "";
    const length = Number(request.headers.get("Content-Length") || 0);
    if (!type.toLowerCase().startsWith("video/")) return json({ error: "Upload must be a video file." }, 415, headers);
    if (!length || length > MAX_UPLOAD_BYTES) return json({ error: "Video must be under 100 MB for this upload endpoint." }, 413, headers);
    const objectId = id();
    const objectKey = `uploads/${objectId}`;
    await env.MEDIA.put(objectKey, request.body, { httpMetadata: { contentType: type } });
    return json({ uploadId: objectId, objectKey, bytes: length }, 201, headers);
  }

  if (url.pathname === "/api/imports/direct" && request.method === "POST") {
    let body;
    try { body = await request.json(); } catch { return json({ error: "Expected JSON body." }, 400, headers); }
    let source;
    try { source = allowedImportUrl(body.url, env); } catch (e) { return json({ error: e.message }, 422, headers); }
    let response;
    try { response = await fetch(source.href, { redirect: "manual", headers: { "User-Agent": "OV-CLIP-AI/0.1 media importer" } }); }
    catch { return json({ error: "The source could not be reached." }, 502, headers); }
    if (response.status >= 300 && response.status < 400) return json({ error: "Redirects are not accepted for security. Use the final direct media URL." }, 422, headers);
    if (!response.ok) return json({ error: `Source returned HTTP ${response.status}.` }, 502, headers);
    const type = (response.headers.get("Content-Type") || "").split(";")[0].toLowerCase();
    const size = Number(response.headers.get("Content-Length") || 0);
    if (!type.startsWith("video/")) return json({ error: "URL did not return a video content type." }, 415, headers);
    if (!size || size > MAX_UPLOAD_BYTES) return json({ error: "Direct imports must declare a size under 100 MB." }, 413, headers);
    const objectId = id(), objectKey = `uploads/${objectId}`;
    await env.MEDIA.put(objectKey, response.body, { httpMetadata: { contentType: type } });
    return json({ uploadId: objectId, objectKey, bytes: size, sourceHost: source.hostname }, 201, headers);
  }

  if (url.pathname === "/api/jobs" && request.method === "POST") {
    let body;
    try { body = await request.json(); } catch { return json({ error: "Expected JSON body." }, 400, headers); }
    const objectKey = String(body.objectKey || "");
    if (!objectKey.startsWith("uploads/") || objectKey.includes("..")) return json({ error: "A valid uploaded media object is required." }, 422, headers);
    const object = await env.MEDIA.head(objectKey);
    if (!object) return json({ error: "Uploaded media was not found." }, 404, headers);
    const jobId = id();
    const settings = {
      clipLength: [15, 30, 45, 60, 90].includes(Number(body.settings?.clipLength)) ? Number(body.settings.clipLength) : 60,
      aspectRatio: ["9:16", "1:1", "16:9"].includes(body.settings?.aspectRatio) ? body.settings.aspectRatio : "9:16",
      language: String(body.settings?.language || "auto").slice(0, 12),
      momentTypes: Array.isArray(body.settings?.momentTypes) ? body.settings.momentTypes.slice(0, 8).map(x => String(x).slice(0, 24)) : ["best-overall"]
    };
    await env.DB.prepare("INSERT INTO jobs (id, object_key, status, settings_json, created_at, updated_at) VALUES (?, ?, 'queued', ?, datetime('now'), datetime('now'))").bind(jobId, objectKey, JSON.stringify(settings)).run();
    await env.JOBS.send({ jobId, objectKey, settings });
    return json({ jobId, status: "queued" }, 202, headers);
  }

  const match = url.pathname.match(/^\/api\/jobs\/([0-9a-f-]{36})$/i);
  if (match && request.method === "GET") {
    const jobId = match[1];
    const row = await env.DB.prepare("SELECT id, status, progress, stage, result_json, error, created_at, updated_at FROM jobs WHERE id = ?").bind(jobId).first();
    if (!row) return json({ error: "Job not found." }, 404, headers);
    return json({ ...row, result: row.result_json ? JSON.parse(row.result_json) : null }, 200, headers);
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
        await env.DB.prepare("UPDATE jobs SET status='processing', stage='submitted-to-processor', updated_at=datetime('now') WHERE id=?").bind(job.jobId).run();
        message.ack();
      } catch (error) {
        await env.DB.prepare("UPDATE jobs SET status='retrying', error=?, updated_at=datetime('now') WHERE id=?").bind(String(error.message || error).slice(0, 500), job.jobId).run();
        message.retry();
      }
    }
  }
};
