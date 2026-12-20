import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

const appEnv = { APP_ORIGINS: "https://0vrisktaker.github.io" };

function mockDb(onRun) {
  return {
    prepare(sql) {
      return {
        bind(...args) {
          return {
            run: async () => onRun(sql, args)
          };
        }
      };
    }
  };
}

test("health endpoint reports API status without exposing secrets", async () => {
  const response = await worker.fetch(new Request("https://api.example.test/api/health"), appEnv);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.equal(body.service, "OV CLIP AI API");
  assert.equal(body.configured, false);
  assert.ok(body.missingBindings.includes("DB"));
  assert.ok(body.missingConfiguration.includes("API_TOKEN"));
  assert.equal("token" in body, false);
});

test("deep health check verifies processor reachability without exposing secrets", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    assert.equal(String(url), "https://processor.example.test/health");
    assert.ok(init.signal);
    return new Response(JSON.stringify({ configured: true, missingConfiguration: [] }), {
      status: 200, headers: { "content-type": "application/json" }
    });
  };
  try {
    const response = await worker.fetch(new Request("https://api.example.test/api/health?deep=1"), {
      ...appEnv, PROCESSOR_URL: "https://processor.example.test/", PROCESSOR_TOKEN: "private-token"
    });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.deepEqual(body.processor, { reachable: true, httpStatus: 200, configured: true, missingConfiguration: [] });
    assert.equal(JSON.stringify(body).includes("private-token"), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("private endpoints reject missing credentials", async () => {
  const response = await worker.fetch(new Request("https://api.example.test/api/jobs", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}"
  }), appEnv);
  assert.equal(response.status, 401);
});

test("CORS only reflects the configured app origin", async () => {
  const allowed = await worker.fetch(new Request("https://api.example.test/api/health", {
    headers: { Origin: "https://0vrisktaker.github.io" }
  }), appEnv);
  assert.equal(allowed.headers.get("access-control-allow-origin"), "https://0vrisktaker.github.io");

  const denied = await worker.fetch(new Request("https://api.example.test/api/health", {
    headers: { Origin: "https://attacker.example" }
  }), appEnv);
  assert.equal(denied.headers.get("access-control-allow-origin"), null);
});

test("processor callbacks require their own secret and persist progress", async () => {
  const updates = [];
  const env = {
    PROCESSOR_CALLBACK_TOKEN: "callback-secret",
    DB: mockDb((sql, args) => {
      updates.push({ sql, args });
      return { meta: { changes: 1 } };
    })
  };
  const url = "https://api.example.test/internal/jobs/123e4567-e89b-12d3-a456-426614174000/complete";

  const denied = await worker.fetch(new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ status: "processing", progress: 30 })
  }), env);
  assert.equal(denied.status, 401);

  const accepted = await worker.fetch(new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer callback-secret" },
    body: JSON.stringify({ status: "processing", progress: 30, stage: "transcribing" })
  }), env);
  assert.equal(accepted.status, 200);
  assert.equal(updates.length, 1);
  assert.equal(updates[0].args[0], "processing");
  assert.equal(updates[0].args[1], 30);
});

test("queue submission cannot overwrite a fast terminal processor callback", async () => {
  const updates = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    jobId: "123e4567-e89b-12d3-a456-426614174000",
    status: "queued"
  }), { status: 202, headers: { "content-type": "application/json" } });

  try {
    const env = {
      PROCESSOR_URL: "https://processor.example.test",
      PROCESSOR_TOKEN: "processor-secret",
      DB: mockDb((sql, args) => {
        updates.push({ sql, args });
        return { meta: { changes: 1 } };
      })
    };
    const message = {
      body: {
        jobId: "123e4567-e89b-12d3-a456-426614174000",
        objectKey: "uploads/test",
        settings: {}
      },
      ack() {},
      retry() {}
    };

    await worker.queue({ messages: [message] }, env);
    assert.equal(updates.length, 1);
    assert.match(
      updates[0].sql,
      /CASE WHEN status IN \('queued','retrying'\) THEN 'processing' ELSE status END/
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("late processor callbacks cannot overwrite terminal job states", async () => {
  let updateSql = "";
  const env = {
    PROCESSOR_CALLBACK_TOKEN: "callback-secret",
    DB: mockDb((sql) => {
      updateSql = sql;
      // Simulate D1 refusing to change a job already marked complete.
      return { meta: { changes: 0 } };
    })
  };
  const url = "https://api.example.test/internal/jobs/123e4567-e89b-12d3-a456-426614174000/complete";
  const response = await worker.fetch(new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer callback-secret" },
    body: JSON.stringify({ status: "processing", progress: 70, stage: "transcribing" })
  }), env);
  assert.equal(response.status, 404);
  assert.ok(updateSql.includes("status NOT IN ('complete','failed','cancelled','blocked')"));
});


test("job creation rejects arbitrary R2 object keys", async () => {
  const env = {
    API_TOKEN: "api-secret",
    DB: mockDb(() => ({ meta: { changes: 1 } })),
    MEDIA: { head: async () => ({ size: 100 }) },
    JOBS: { send: async () => {} }
  };
  const response = await worker.fetch(new Request("https://api.example.test/api/jobs", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer api-secret" },
    body: JSON.stringify({ objectKey: "uploads/not-a-uuid", settings: {} })
  }), env);
  assert.equal(response.status, 422);
  assert.match((await response.json()).error, /object ID/);
});

test("direct imports reject hosts outside the explicit allowlist", async () => {
  const originalFetch = globalThis.fetch;
  let called = false;
  globalThis.fetch = async () => { called = true; return new Response("no"); };
  try {
    const env = { ...appEnv, API_TOKEN: "api-secret", IMPORT_HOSTS: "media.example" };
    const response = await worker.fetch(new Request("https://api.example.test/api/imports/direct", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer api-secret" },
      body: JSON.stringify({ url: "https://attacker.example/video.mp4" })
    }), env);
    assert.equal(response.status, 422);
    assert.equal(called, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("direct imports reject redirects instead of following them", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(null, {
    status: 302,
    headers: { Location: "https://other.example/video.mp4" }
  });
  try {
    const env = {
      ...appEnv,
      API_TOKEN: "api-secret",
      IMPORT_HOSTS: "media.example",
      MEDIA: { put: async () => { throw new Error("redirect must not be stored"); } }
    };
    const response = await worker.fetch(new Request("https://api.example.test/api/imports/direct", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer api-secret" },
      body: JSON.stringify({ url: "https://media.example/video.mp4" })
    }), env);
    assert.equal(response.status, 422);
    assert.match((await response.json()).error, /not enabled for direct media import/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("malformed JSON object shapes return 400 instead of crashing", async () => {
  const callback = await worker.fetch(new Request("https://api.example.test/internal/jobs/123e4567-e89b-12d3-a456-426614174000/complete", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer callback-secret" },
    body: "null"
  }), { PROCESSOR_CALLBACK_TOKEN: "callback-secret", DB: mockDb(() => ({ meta: { changes: 1 } })) });
  assert.equal(callback.status, 400);

  const imported = await worker.fetch(new Request("https://api.example.test/api/imports/direct", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer api-secret" },
    body: "null"
  }), { API_TOKEN: "api-secret" });
  assert.equal(imported.status, 400);
});

test("job settings clamp manual focal point coordinates", async () => {
  let storedSettings;
  const env = {
    API_TOKEN: "api-secret",
    DB: {
      prepare(sql) {
        return { bind(...args) { return { run: async () => { storedSettings = JSON.parse(args[2]); return { meta: { changes: 1 } }; } }; } };
      }
    },
    MEDIA: { head: async () => ({ size: 100 }) },
    JOBS: { send: async () => {} }
  };
  const response = await worker.fetch(new Request("https://api.example.test/api/jobs", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer api-secret" },
    body: JSON.stringify({ objectKey: "uploads/123e4567-e89b-12d3-a456-426614174000", settings: { focalX: 140, focalY: -5 } })
  }), env);
  assert.equal(response.status, 202);
  assert.equal(storedSettings.focalX, 100);
  assert.equal(storedSettings.focalY, 0);
});

test("queue submission marks the job failed after its retry budget is exhausted", async () => {
  const updates = [];
  const env = {
    PROCESSOR_URL: "https://processor.example.test",
    PROCESSOR_TOKEN: "processor-secret",
    DB: mockDb((sql, args) => { updates.push({ sql, args }); return { meta: { changes: 1 } }; })
  };
  const message = {
    attempts: 3,
    body: { jobId: "123e4567-e89b-12d3-a456-426614174000", objectKey: "uploads/test", settings: {} },
    acked: false,
    retried: false,
    ack() { this.acked = true; },
    retry() { this.retried = true; }
  };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("processor unavailable", { status: 503 });
  try {
    await worker.queue({ messages: [message] }, env);
    assert.equal(message.acked, true);
    assert.equal(message.retried, false);
    assert.match(updates[0].sql, /status='failed'/);
    assert.equal(updates[0].args[0], "Processor returned HTTP 503");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("job settings accept only supported clip counts", async () => {
  let storedSettings;
  const env = {
    API_TOKEN: "api-secret",
    DB: { prepare() { return { bind(...args) { return { run: async () => { storedSettings = JSON.parse(args[2]); return { meta: { changes: 1 } }; } }; } }; } },
    MEDIA: { head: async () => ({ size: 100 }) },
    JOBS: { send: async () => {} }
  };
  const response = await worker.fetch(new Request("https://api.example.test/api/jobs", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer api-secret" },
    body: JSON.stringify({ objectKey: "uploads/123e4567-e89b-12d3-a456-426614174000", settings: { clipCount: 8 } })
  }), env);
  assert.equal(response.status, 202);
  assert.equal(storedSettings.clipCount, 8);
});


test("guest sessions are issued automatically and only hashes are stored", async () => {
  const inserts = [];
  const env = {
    API_TOKEN: "server-only-secret",
    DB: {
      prepare(sql) {
        return {
          run: async () => { inserts.push({ sql, args: [] }); return { meta: { changes: 1 } }; },
          bind(...args) {
            return {
              run: async () => { inserts.push({ sql, args }); return { meta: { changes: 1 } }; },
              first: async () => ({ count: 0 })
            };
          }
        };
      }
    }
  };
  const response = await worker.fetch(new Request("https://api.example.test/api/session", {
    method: "POST",
    headers: { "CF-Connecting-IP": "203.0.113.10" }
  }), env);
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.equal(body.mode, "guest");
  assert.equal(body.sessionToken.length, 64);
  assert.ok(body.expiresAt);
  assert.ok(inserts.some(item => item.sql.includes("INSERT INTO guest_sessions")));
  assert.ok(!inserts.some(item => item.args.includes(body.sessionToken)));
});

test("expired or unknown guest sessions cannot access private APIs", async () => {
  const env = {
    DB: {
      prepare() {
        return { bind() { return { first: async () => null }; } };
      }
    }
  };
  const response = await worker.fetch(new Request("https://api.example.test/api/jobs", {
    headers: { authorization: "Bearer not-a-valid-guest-session" }
  }), env);
  assert.equal(response.status, 401);
});


test("direct video imports stream into private R2 multipart storage", async () => {
  const originalFetch = globalThis.fetch;
  const uploaded = [];
  let completed = false;
  globalThis.fetch = async () => new Response(new Uint8Array([1, 2, 3, 4]), {
    status: 200,
    headers: { "content-type": "video/mp4", "content-length": "4" }
  });
  try {
    const env = {
      API_TOKEN: "api-secret",
      IMPORT_HOSTS: "media.example",
      MEDIA: {
        async createMultipartUpload() {
          return {
            uploadPart(partNumber) {
              return { upload: async bytes => {
                uploaded.push({ partNumber, size: bytes.byteLength });
                return { partNumber, etag: "etag-" + partNumber };
              } };
            },
            async complete(parts) { completed = parts.length === 1; },
            async abort() {}
          };
        }
      }
    };
    const response = await worker.fetch(new Request("https://api.example.test/api/imports/direct", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer api-secret" },
      body: JSON.stringify({ url: "https://media.example/video.mp4" })
    }), env);
    assert.equal(response.status, 201);
    const body = await response.json();
    assert.equal(body.bytes, 4);
    assert.equal(body.sourceHost, "media.example");
    assert.equal(uploaded.length, 1);
    assert.equal(uploaded[0].size, 4);
    assert.equal(completed, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("guest upload quotas are enforced before creating R2 uploads", async () => {
  let storageCreated = false;
  const env = {
    DB: {
      prepare(sql) {
        return {
          bind() {
            return {
              first: async () => sql.includes("guest_sessions")
                ? { token_hash: "valid-session-hash" }
                : { count: 5, bytes: 0 }
            };
          }
        };
      }
    },
    MEDIA: {
      async createMultipartUpload() {
        storageCreated = true;
        throw new Error("quota should prevent this call");
      }
    }
  };
  const response = await worker.fetch(new Request("https://api.example.test/api/uploads/multipart", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer guest-session" },
    body: JSON.stringify({ size: 1024, contentType: "video/mp4" })
  }), env);
  assert.equal(response.status, 429);
  assert.equal(storageCreated, false);
});


test("direct imports follow redirects only when every destination is allowlisted", async () => {
  const originalFetch = globalThis.fetch;
  const visited = [];
  let uploaded = false;
  globalThis.fetch = async url => {
    visited.push(String(url));
    if (visited.length === 1) return new Response(null, {
      status: 302,
      headers: { Location: "https://cdn.media.example/final.mp4" }
    });
    return new Response(new Uint8Array([1, 2, 3, 4]), {
      status: 200,
      headers: { "content-type": "video/mp4", "content-length": "4" }
    });
  };
  try {
    const env = {
      API_TOKEN: "api-secret",
      IMPORT_HOSTS: "media.example,*.media.example",
      MEDIA: {
        async createMultipartUpload() {
          return {
            uploadPart(partNumber) {
              return { upload: async bytes => ({ partNumber, etag: "etag-" + partNumber }) };
            },
            async complete() { uploaded = true; },
            async abort() {}
          };
        }
      }
    };
    const response = await worker.fetch(new Request("https://api.example.test/api/imports/direct", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer api-secret" },
      body: JSON.stringify({ url: "https://media.example/video.mp4" })
    }), env);
    assert.equal(response.status, 201);
    assert.equal(visited.length, 2);
    assert.equal(uploaded, true);
    assert.equal((await response.json()).sourceHost, "cdn.media.example");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("direct imports require a declared size and reject over-quota sources before storage", async () => {
  const originalFetch = globalThis.fetch;
  let storageCreated = false;
  globalThis.fetch = async () => new Response(new Uint8Array([1, 2, 3]), {
    status: 200,
    headers: { "content-type": "video/mp4" }
  });
  try {
    const env = {
      API_TOKEN: "api-secret",
      IMPORT_HOSTS: "media.example",
      MEDIA: { async createMultipartUpload() { storageCreated = true; throw new Error("must not start"); } }
    };
    const response = await worker.fetch(new Request("https://api.example.test/api/imports/direct", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer api-secret" },
      body: JSON.stringify({ url: "https://media.example/video.mp4" })
    }), env);
    assert.equal(response.status, 411);
    assert.equal(storageCreated, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("job settings validate caption style and placement", async () => {
  let storedSettings;
  const env = {
    API_TOKEN: "api-secret",
    DB: { prepare() { return { bind(...args) { return { run: async () => { storedSettings = JSON.parse(args[2]); return { meta: { changes: 1 } }; } }; } }; } },
    MEDIA: { head: async () => ({ size: 100 }) },
    JOBS: { send: async () => {} }
  };
  const response = await worker.fetch(new Request("https://api.example.test/api/jobs", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer api-secret" },
    body: JSON.stringify({ objectKey: "uploads/123e4567-e89b-12d3-a456-426614174000", settings: { captionStyle: "minimal", captionPosition: "top" } })
  }), env);
  assert.equal(response.status, 202);
  assert.equal(storedSettings.captionStyle, "minimal");
  assert.equal(storedSettings.captionPosition, "top");
});



test("owned clip edits are rendered from the processor using validated trim bounds", async () => {
  const jobId = "123e4567-e89b-12d3-a456-426614174000";
  let processorUrl = "";
  let processorBody = null;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    processorUrl = String(url);
    processorBody = JSON.parse(init.body);
    assert.equal(init.headers.authorization, "Bearer processor-secret");
    return new Response(JSON.stringify({ ok: true, objectKey: "outputs/" + jobId + "/edited-1.mp4" }), {
      status: 200, headers: { "content-type": "application/json" }
    });
  };
  try {
    const env = {
      API_TOKEN: "api-secret",
      PROCESSOR_URL: "https://processor.example.test/",
      PROCESSOR_TOKEN: "processor-secret",
      DB: {
        prepare(sql) {
          return { bind() { return { first: async () => ({
            object_key: "uploads/123e4567-e89b-12d3-a456-426614174001",
            settings_json: JSON.stringify({ aspectRatio: "9:16", captionStyle: "bold", captionPosition: "bottom" }),
            result_json: JSON.stringify({ sourceDuration: 100, clips: [{ objectKey: "outputs/" + jobId + "/clip-1.mp4" }] }),
            status: "complete"
          }) }; } };
        }
      },
      MEDIA: { get: async () => ({ body: new Response("rendered-mp4").body, size: 12 }) }
    };
    const response = await worker.fetch(new Request("https://api.example.test/api/jobs/" + jobId + "/clips/0/render", {
      method: "POST",
      headers: { authorization: "Bearer api-secret", "content-type": "application/json" },
      body: JSON.stringify({ start: 12.5, end: 42.5 })
    }), env);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), "rendered-mp4");
    assert.equal(processorUrl, "https://processor.example.test/jobs/" + jobId + "/clips/0/render");
    assert.equal(processorBody.start, 12.5);
    assert.equal(processorBody.end, 42.5);
    assert.equal(processorBody.objectKey, "uploads/123e4567-e89b-12d3-a456-426614174001");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("clip edit rejects trim ranges outside the original video", async () => {
  const jobId = "123e4567-e89b-12d3-a456-426614174000";
  let processorCalled = false;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { processorCalled = true; return new Response("unexpected"); };
  try {
    const env = {
      API_TOKEN: "api-secret", PROCESSOR_URL: "https://processor.example.test", PROCESSOR_TOKEN: "processor-secret",
      DB: { prepare() { return { bind() { return { first: async () => ({
        object_key: "uploads/123e4567-e89b-12d3-a456-426614174001", settings_json: "{}",
        result_json: JSON.stringify({ sourceDuration: 30, clips: [{ objectKey: "outputs/" + jobId + "/clip-1.mp4" }] }),
        status: "complete"
      }) }; } }; } },
      MEDIA: { get: async () => null }
    };
    const response = await worker.fetch(new Request("https://api.example.test/api/jobs/" + jobId + "/clips/0/render", {
      method: "POST", headers: { authorization: "Bearer api-secret", "content-type": "application/json" },
      body: JSON.stringify({ start: 20, end: 35 })
    }), env);
    assert.equal(response.status, 422);
    assert.equal(processorCalled, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
