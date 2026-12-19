import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

const env = { APP_ORIGINS: "https://0vrisktaker.github.io" };

test("health endpoint reports API status without exposing secrets", async () => {
  const response = await worker.fetch(new Request("https://api.example.test/api/health"), env);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.equal(body.service, "OV CLIP AI API");
  assert.equal("token" in body, false);
});

test("private endpoints reject missing credentials", async () => {
  const response = await worker.fetch(new Request("https://api.example.test/api/jobs", {
    method: "POST", headers: { "content-type": "application/json" }, body: "{}"
  }), env);
  assert.equal(response.status, 401);
});

test("CORS only reflects the configured app origin", async () => {
  const allowed = await worker.fetch(new Request("https://api.example.test/api/health", {
    headers: { Origin: "https://0vrisktaker.github.io" }
  }), env);
  assert.equal(allowed.headers.get("access-control-allow-origin"), "https://0vrisktaker.github.io");
  const denied = await worker.fetch(new Request("https://api.example.test/api/health", {
    headers: { Origin: "https://attacker.example" }
  }), env);
  assert.equal(denied.headers.get("access-control-allow-origin"), null);
});

test("processor callbacks require their own secret and persist progress", async () => {
  const updates = [];
  const env = {
    PROCESSOR_CALLBACK_TOKEN: "callback-secret",
    DB: { prepare(sql) { return { bind(...args) { return { run: async () => { updates.push({sql,args}); return {meta:{changes:1}}; } }; } }; } }
  };
  const denied = await worker.fetch(new Request("https://api.example.test/internal/jobs/123e4567-e89b-12d3-a456-426614174000/complete", {
    method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify({status:"processing",progress:30})
  }), env);
  assert.equal(denied.status,401);
  const accepted = await worker.fetch(new Request("https://api.example.test/internal/jobs/123e4567-e89b-12d3-a456-426614174000/complete", {
    method:"POST", headers:{"content-type":"application/json","authorization":"Bearer callback-secret"},
    body:JSON.stringify({status:"processing",progress:30,stage:"transcribing"})
  }), env);
  assert.equal(accepted.status,200);
  assert.equal(updates.length,1);
  assert.equal(updates[0].args[0],"processing");
  assert.equal(updates[0].args[1],30);
});
