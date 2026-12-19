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
