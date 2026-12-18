import { test } from "node:test";
import assert from "node:assert/strict";
import { fileProblem, uploadFile, answerError, UploadError, MAX_FILE_BYTES } from "../src/lib/uploads.ts";

const SUB = "11111111-1111-4111-8111-111111111111";

/** A file of n bytes (Blob with a name, like a browser File). */
const file = (name, n) => Object.assign(new Blob([new Uint8Array(n)]), { name });

/** A fake upload Worker. part_size 10. fail(n) says how a PUT of part n answers on a given try. */
function fakeWorker({ fail = () => null, start = null, completeMissing = null } = {}) {
  const w = { calls: [], ups: new Map(), tries: new Map(), completeMissing };
  if (start) w.ups.set(start.upload_id, start);
  w.http = async (method, url, token, body, onSent) => {
    const path = new URL(url).pathname;
    w.calls.push(`${method} ${path}`);
    assert.equal(token, "tok");
    if (method === "POST" && path === "/uploads") {
      const b = JSON.parse(body);
      const up = { upload_id: "u1", part_size: 10, parts: Math.ceil(b.size / 10), parts_done: [], state: "uploading", size: b.size };
      w.ups.set("u1", up);
      return { status: 201, body: JSON.stringify(up) };
    }
    let m = path.match(/^\/uploads\/([^/]+)$/);
    if (method === "GET" && m) {
      const up = w.ups.get(m[1]);
      return up ? { status: 200, body: JSON.stringify(up) } : { status: 404, body: "Unknown upload." };
    }
    m = path.match(/^\/uploads\/([^/]+)\/parts\/(\d+)$/);
    if (method === "PUT" && m) {
      const n = Number(m[2]);
      const t = (w.tries.get(n) ?? 0) + 1;
      w.tries.set(n, t);
      const f = fail(n, t);
      if (f === "throw") throw new Error("network");
      if (f) return f;
      onSent?.(body.size);
      const up = w.ups.get(m[1]);
      if (!up.parts_done.includes(n)) up.parts_done.push(n);
      return { status: 200, body: JSON.stringify({ n, etag: "e" }) };
    }
    m = path.match(/^\/uploads\/([^/]+)\/complete$/);
    if (method === "POST" && m) {
      const up = w.ups.get(m[1]);
      if (w.completeMissing) {
        const missing = w.completeMissing;
        w.completeMissing = null;
        up.parts_done = up.parts_done.filter((n) => !missing.includes(n));
        return { status: 409, body: JSON.stringify({ missing }) };
      }
      const missing = Array.from({ length: up.parts }, (_, i) => i + 1).filter((n) => !up.parts_done.includes(n));
      if (missing.length) return { status: 409, body: JSON.stringify({ missing }) };
      up.state = "ready";
      return { status: 200, body: JSON.stringify({ state: "ready" }) };
    }
    return { status: 404, body: "?" };
  };
  return w;
}

const opts = (w, f, extra = {}) => ({
  submissionId: SUB, file: f, token: async () => "tok", http: w.http, base: "https://media.test", backoffMs: 0, ...extra,
});

test("fileProblem: photos, videos and audio up to 5 GB only", () => {
  assert.equal(fileProblem({ name: "a.JPG", size: 10 }), null);
  assert.equal(fileProblem({ name: "clip.mov", size: MAX_FILE_BYTES }), null);
  assert.match(fileProblem({ name: "notes.pdf", size: 10 }), /photos, videos/);
  assert.match(fileProblem({ name: "noext", size: 10 }), /photos, videos/);
  assert.match(fileProblem({ name: "big.mp4", size: MAX_FILE_BYTES + 1 }), /5 GB/);
  assert.match(fileProblem({ name: "e.jpg", size: 0 }), /empty/);
});

test("a file goes in parts, then complete; progress reaches the full size", async () => {
  const w = fakeWorker();
  const seen = [];
  let id = null;
  await uploadFile(opts(w, file("a.mp4", 25), { onProgress: (n) => seen.push(n), onUploadId: (x) => (id = x) }));
  assert.deepEqual(w.calls, ["POST /uploads", "PUT /uploads/u1/parts/1", "PUT /uploads/u1/parts/2", "PUT /uploads/u1/parts/3", "POST /uploads/u1/complete"]);
  assert.equal(id, "u1");
  assert.equal(seen.at(-1), 25);
  assert.equal(w.ups.get("u1").state, "ready");
});

test("a failed part is sent again by itself", async () => {
  const w = fakeWorker({ fail: (n, t) => (n === 2 && t === 1 ? "throw" : n === 2 && t === 2 ? { status: 503, body: "Try again." } : null) });
  await uploadFile(opts(w, file("a.mp4", 25)));
  assert.equal(w.tries.get(1), 1);
  assert.equal(w.tries.get(2), 3);
  assert.equal(w.ups.get("u1").state, "ready");
});

test("a part that keeps failing fails the file with a retryable message", async () => {
  const w = fakeWorker({ fail: (n) => (n === 1 ? "throw" : null) });
  await assert.rejects(uploadFile(opts(w, file("a.mp4", 15))), (e) => e instanceof UploadError && e.retry && /No connection/.test(e.message));
  assert.equal(w.tries.get(1), 4);
});

test("a refusal that will never work is not tried again", async () => {
  const w = fakeWorker({ fail: () => ({ status: 409, body: "This file was removed." }) });
  await assert.rejects(uploadFile(opts(w, file("a.mp4", 15))), (e) => !e.retry && e.message === "This file was removed.");
  assert.equal(w.tries.get(1), 1);
});

test("Retry carries on an upload already started: only the missing parts go", async () => {
  const start = { upload_id: "u9", part_size: 10, parts: 3, parts_done: [1, 2], state: "uploading" };
  const w = fakeWorker({ start });
  await uploadFile(opts(w, file("a.mp4", 25), { uploadId: "u9" }));
  assert.deepEqual(w.calls, ["GET /uploads/u9", "PUT /uploads/u9/parts/3", "POST /uploads/u9/complete"]);
});

test("Retry of a file already complete does nothing more", async () => {
  const w = fakeWorker({ start: { upload_id: "u9", part_size: 10, parts: 1, parts_done: [1], state: "ready" } });
  await uploadFile(opts(w, file("a.mp4", 5), { uploadId: "u9" }));
  assert.deepEqual(w.calls, ["GET /uploads/u9"]);
});

test("Retry of an upload that is gone starts again", async () => {
  const w = fakeWorker();
  await uploadFile(opts(w, file("a.mp4", 5), { uploadId: "gone" }));
  assert.deepEqual(w.calls, ["GET /uploads/gone", "POST /uploads", "PUT /uploads/u1/parts/1", "POST /uploads/u1/complete"]);
});

test("complete names missing parts: they are sent again, then complete", async () => {
  const w = fakeWorker({ completeMissing: [2] });
  await uploadFile(opts(w, file("a.mp4", 25)));
  assert.deepEqual(w.calls.slice(-3), ["POST /uploads/u1/complete", "PUT /uploads/u1/parts/2", "POST /uploads/u1/complete"]);
  assert.equal(w.ups.get("u1").state, "ready");
});

test("no login: asks to log in again, sends nothing", async () => {
  const w = fakeWorker();
  await assert.rejects(uploadFile(opts(w, file("a.mp4", 5), { token: async () => null })), /Log in again/);
  assert.equal(w.calls.length, 0);
});

test("answers map to plain messages", () => {
  assert.match(answerError({ status: 401, body: "" }).message, /Log in again/);
  assert.equal(answerError({ status: 429, body: "Too many uploads this hour, try later." }).retry, true);
  assert.equal(answerError({ status: 507, body: "" }).retry, true);
  assert.equal(answerError({ status: 404, body: "Unknown story." }).retry, false);
  assert.equal(answerError({ status: 500, body: "{\"x\":1}" }).message, "The upload server did not answer. Tap Retry.");
});
