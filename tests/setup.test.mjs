import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = 4250 + (process.pid % 100);
const base = `http://127.0.0.1:${port}`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "babyvideo-setup-test-"));
const ADMIN_KEY = crypto.randomBytes(64).toString("base64url");

let server = null;

async function req(urlPath, { method = "GET", body, headers = {} } = {}) {
  const h = { "User-Agent": "babyvideo-setup-test", ...headers };
  if (body !== undefined && !h["Content-Type"]) h["Content-Type"] = "application/json";
  const res = await fetch(base + urlPath, {
    method,
    headers: h,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "manual",
  });
  const buf = Buffer.from(await res.arrayBuffer());
  let json = {};
  try {
    json = JSON.parse(buf.toString("utf8"));
  } catch {
    /* 非 JSON 响应 */
  }
  return { status: res.status, json };
}

before(async () => {
  server = spawn(
    process.execPath,
    [path.join(root, "node_modules", "next", "dist", "bin", "next"), "start", "-p", String(port)],
    {
      cwd: root,
      env: {
        ...process.env,
        BABY_DB_PATH: path.join(tmp, "baby.sqlite"),
        BABY_UPLOAD_DIR: path.join(tmp, "uploads"),
        BABY_ADMIN_KEY: ADMIN_KEY,
        BABY_ADMIN_SECRET: "setup-test-secret",
      },
      stdio: "ignore",
    }
  );
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(base + "/api/bootstrap");
      if (r.ok) return;
    } catch {
      /* 服务尚未就绪 */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Next 服务启动超时");
});

after(async () => {
  if (server && !server.killed) {
    server.kill("SIGTERM");
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 1000);
      server.once("exit", () => {
        clearTimeout(timer);
        resolve();
      });
    });
  }
  try {
    fs.rmSync(tmp, { recursive: true, force: true });
  } catch {
    /* Windows 上文件可能短暂占用 */
  }
});

test("首启生日：bootstrap 返回未设置状态，免授权设置后生效且不可重复免授权修改", async () => {
  const boot0 = await req("/api/bootstrap");
  assert.equal(boot0.status, 200);
  assert.equal(boot0.json.data.settings.birthdaySet, false);

  const bad = await req("/api/setup", { method: "POST", body: { birthday: "2024-02-30" } });
  assert.equal(bad.status, 400);

  const setup = await req("/api/setup", { method: "POST", body: { birthday: "2021-05-18" } });
  assert.equal(setup.status, 200);
  assert.equal(setup.json.data.birthday, "2021-05-18");
  assert.equal(setup.json.data.birthdaySet, true);

  const boot1 = await req("/api/bootstrap");
  assert.equal(boot1.json.data.settings.birthday, "2021-05-18");
  assert.equal(boot1.json.data.settings.birthdaySet, true);

  const again = await req("/api/setup", { method: "POST", body: { birthday: "2020-01-01" } });
  assert.equal(again.status, 403);

  // 设置完成后修改生日仍需后台授权
  const unauth = await req("/api/settings", { method: "POST", body: { birthday: "2020-01-01" } });
  assert.equal(unauth.status, 401);
  const auth = await req("/api/settings", {
    method: "POST",
    body: { birthday: "2020-01-01" },
    headers: { "X-Admin-Key": ADMIN_KEY },
  });
  assert.equal(auth.status, 200);
  assert.equal(auth.json.data.birthday, "2020-01-01");
  assert.equal(auth.json.data.birthdaySet, true);
});
