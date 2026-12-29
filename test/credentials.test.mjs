import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { resolve } from "node:path";
import { mkdtempSync, rmSync, mkdirSync } from "node:fs";

const run = promisify(execFile);

test("default_provider enforces metadata limits with the real HTTP handler", async t => {
  await run("emela", ["build", "src/main.emel"], { cwd: "examples/consumer" });
  const main = resolve("examples/consumer/target/emela/js/main.mjs");
  mkdirSync("target", { recursive: true });
  const home = mkdtempSync(resolve("target/test-home-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const seen = [];
  const body = JSON.stringify({
    AccessKeyId: "TEMP", SecretAccessKey: "secret", Token: "session", Expiration: "2099-01-01T00:00:00Z",
  });
  const server = createServer((req, res) => {
    seen.push(req.url);
    if (req.url === "/slow") return;
    if (req.url === "/redirect") res.writeHead(302, { location: "/other" });
    res.end(req.url === "/large" ? body.padEnd(65537) : body);
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = "http://127.0.0.1:" + server.address().port;
  const load = path => run(process.execPath, [main], {
    timeout: 6000,
    env: { HOME: home, AWS_EC2_METADATA_DISABLED: "true", AWS_CONTAINER_CREDENTIALS_FULL_URI: base + path },
  });
  await load("/ok");
  for (const path of ["/redirect", "/large", "/slow"]) {
    await assert.rejects(load(path), error => !error.killed && error.stderr.includes("ConfigurationFailed"));
  }
  assert.deepEqual(seen, ["/ok", "/redirect", "/large", "/slow"]);
});
