// Attach button: sends a reporter's photos and videos to the upload Worker (media.vartamaanai.com), which keeps them
// in Cloudflare until the office has saved them next to the story. Contract: samvadia/backend/cloudflare/media-edge/README.md.
// A file goes in parts (the Worker says how big); a failed part is sent again by itself; the file counts as sent only
// once "complete" answers.

export const MEDIA_EDGE_URL = "https://media.vartamaanai.com";

/** Largest file the Worker takes (5 GiB). */
export const MAX_FILE_BYTES = 5 * 1024 ** 3;

/** What the Worker takes, by file name ending (same list as the Worker). */
const EXTENSIONS = new Set(
  "jpg jpeg png webp gif heic heif mp4 mov m4v 3gp mkv avi webm mts mp3 m4a aac wav ogg opus amr".split(" ")
);

/** Tries per part before the file is marked failed (the reporter can then tap Retry). */
export const PART_TRIES = 4;

/** Null when the file can be sent; otherwise the reason, for the reporter. */
export function fileProblem(file: { name: string; size: number }): string | null {
  const ext = file.name.toLowerCase().split(".").pop() ?? "";
  if (!file.name.includes(".") || !EXTENSIONS.has(ext)) return "Only photos, videos and audio can be sent.";
  if (file.size <= 0) return "This file is empty.";
  if (file.size > MAX_FILE_BYTES) return "Too large: 5 GB at most per file.";
  return null;
}

export interface HttpAnswer {
  status: number;
  body: string;
}

/** One HTTP call. onSent reports bytes of the body sent so far (only for part uploads). Throws on no connection. */
export type Http = (
  method: string,
  url: string,
  token: string,
  body: Blob | string | null,
  onSent?: (bytes: number) => void,
  signal?: AbortSignal
) => Promise<HttpAnswer>;

/** A call gives up when nothing has moved (no bytes out, no answer) for this long; a slow but moving upload carries on. */
export const STALL_MS = 90_000;

/** The browser version of Http, on XMLHttpRequest because fetch cannot report upload progress. */
export const browserHttp: Http = (method, url, token, body, onSent, signal) =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error("aborted"));
    const xhr = new XMLHttpRequest();
    let stall = 0;
    const onAbort = () => xhr.abort();
    const end = () => {
      window.clearTimeout(stall);
      signal?.removeEventListener("abort", onAbort);
    };
    // No total time limit: a 50 MB part on a weak phone network can take many minutes. Only a stall ends it.
    const moved = () => {
      window.clearTimeout(stall);
      stall = window.setTimeout(() => xhr.abort(), STALL_MS);
    };
    xhr.open(method, url);
    xhr.setRequestHeader("authorization", `Bearer ${token}`);
    if (typeof body === "string") xhr.setRequestHeader("content-type", "application/json");
    xhr.upload.onprogress = (e) => {
      moved();
      onSent?.(e.loaded);
    };
    xhr.onprogress = moved;
    xhr.onload = () => {
      end();
      resolve({ status: xhr.status, body: xhr.responseText });
    };
    xhr.onerror = () => {
      end();
      reject(new Error("network"));
    };
    xhr.onabort = () => {
      end();
      reject(new Error(signal?.aborted ? "aborted" : "stalled"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    moved();
    xhr.send(body);
  });

export class UploadError extends Error {
  /** True when trying again later may work (network, busy, storage full); false when it never will. */
  retry: boolean;
  constructor(message: string, retry: boolean) {
    super(message);
    this.retry = retry;
  }
}

const NO_CONNECTION = "No connection. Tap Retry when you have network.";

/**
 * The Worker's own short plain-text reason, or "" when the body is something else: JSON, an HTML page, or Cloudflare's
 * own error text ("error code: 1015"), none of which is meant for a reporter.
 */
function workerText(body: string): string {
  const t = body.trim();
  if (t.length === 0 || t.length >= 200) return "";
  if (t.startsWith("{") || t.startsWith("[") || t.startsWith("<") || /^error code/i.test(t)) return "";
  return t;
}

/** The reporter-facing text for a Worker answer that is not a success. Only the statuses the Worker explains show its text. */
export function answerError(a: HttpAnswer): UploadError {
  const said = workerText(a.body);
  switch (a.status) {
    case 401:
      return new UploadError("Log in again, then tap Retry.", true);
    case 404:
      return new UploadError(said || "The office does not know this story.", false);
    case 413:
      return new UploadError(said || "Too large: 5 GB at most per file.", false);
    case 415:
      return new UploadError(said || "Only photos, videos and audio can be sent.", false);
    case 429:
      return new UploadError(said || "Too many files this hour. Tap Retry later.", true);
    case 507:
      return new UploadError(said || "The office's storage is full. Tap Retry later.", true);
    case 409:
      return new UploadError(said || "This file cannot be changed now.", false);
    default:
      return new UploadError("The upload server did not answer. Tap Retry.", true);
  }
}

interface UploadInfo {
  upload_id: string;
  part_size: number;
  parts: number;
  parts_done: number[];
  state: string;
}

/** Worker states that mean it holds the whole file. */
const FINISHED = new Set(["ready", "claimed", "done"]);
/** Worker states of an upload that ended without the file: wrong size, left unfinished, removed, or never collected. */
const STOPPED = new Set(["aborted", "cancelled", "expired"]);

const BAD_ANSWER = "The upload server gave an answer this page cannot read. Tap Retry.";
const posInt = (x: unknown): x is number => typeof x === "number" && Number.isInteger(x) && x > 0;

/** The Worker's upload record, checked; throws a retryable UploadError (and logs why) when it is not one. */
export function parseInfo(body: string, fallbackId?: string | null): UploadInfo {
  let raw: unknown;
  try {
    raw = JSON.parse(body);
  } catch {
    console.warn("upload: answer is not JSON", body.slice(0, 200));
    throw new UploadError(BAD_ANSWER, true);
  }
  const r = (raw ?? {}) as Record<string, unknown>;
  const id = typeof r.upload_id === "string" && r.upload_id !== "" ? r.upload_id : fallbackId;
  const state = typeof r.state === "string" ? r.state : "uploading";
  const parts = posInt(r.parts) ? r.parts : 0;
  // Only real part numbers of this file: a stray number would throw the progress count off.
  const done = Array.isArray(r.parts_done) ? r.parts_done.filter((n): n is number => posInt(n) && n <= parts) : [];
  if (!id || (state === "uploading" && (!posInt(r.part_size) || !posInt(r.parts)))) {
    console.warn("upload: answer is missing fields", body.slice(0, 200));
    throw new UploadError(BAD_ANSWER, true);
  }
  return { upload_id: id, part_size: posInt(r.part_size) ? r.part_size : 0, parts, parts_done: done, state };
}

export interface UploadOptions {
  submissionId: string;
  file: Blob & { name: string; size: number };
  /** A fresh Supabase access token for each call (the session may be refreshed during a long upload). */
  token: () => Promise<string | null>;
  /** Called with bytes sent so far (0..file.size). */
  onProgress?: (sent: number) => void;
  /** An upload already started for this file (from an earlier try), to carry on instead of starting again. */
  uploadId?: string | null;
  /** Remembers the upload id as soon as the Worker gives it, for a Retry. */
  onUploadId?: (id: string) => void;
  http?: Http;
  base?: string;
  signal?: AbortSignal;
  /** Wait between tries of a part (tests pass 0). */
  backoffMs?: number;
}

/** Waits ms, or less if the upload is stopped. */
const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal?.aborted || ms <= 0) return resolve();
    const done = () => {
      clearTimeout(t);
      signal?.removeEventListener("abort", done);
      resolve();
    };
    const t = setTimeout(done, ms);
    signal?.addEventListener("abort", done, { once: true });
  });

/** Sends one file to the story. Resolves when the Worker has the whole file ("ready"); throws UploadError otherwise. */
export async function uploadFile(o: UploadOptions): Promise<void> {
  const http = o.http ?? browserHttp;
  const base = (o.base ?? MEDIA_EDGE_URL).replace(/\/$/, "");
  const backoff = o.backoffMs ?? 2000;

  const call = async (method: string, path: string, body: Blob | string | null, onSent?: (n: number) => void) => {
    const token = await o.token();
    if (!token) throw new UploadError("Log in again, then tap Retry.", true);
    try {
      return await http(method, base + path, token, body, onSent, o.signal);
    } catch (e) {
      if (o.signal?.aborted) throw new UploadError("Stopped.", true);
      console.warn(`upload: ${method} ${path} failed`, e);
      throw new UploadError(NO_CONNECTION, true);
    }
  };

  // 1. Start the upload, or look up the one already started.
  let info: UploadInfo | null = null;
  if (o.uploadId) {
    const a = await call("GET", `/uploads/${o.uploadId}`, null);
    if (a.status === 200) {
      info = parseInfo(a.body, o.uploadId);
    } else if (a.status !== 404) {
      throw answerError(a);
    }
    // 404: the earlier upload is gone (removed or expired): start again below.
  }
  if (info) {
    if (FINISHED.has(info.state)) {
      o.onProgress?.(o.file.size);
      return; // the Worker has the whole file
    }
    if (info.state === "rejected") throw new UploadError("The office could not take this file.", false);
    if (STOPPED.has(info.state)) {
      info = null; // the earlier upload was stopped and its parts deleted: start the file again below
    } else if (info.state !== "uploading") {
      console.warn("upload: unknown state", info.state);
      throw new UploadError(BAD_ANSWER, true);
    }
  }
  if (!info) {
    const a = await call("POST", "/uploads", JSON.stringify({ submission_id: o.submissionId, filename: o.file.name, size: o.file.size }));
    if (a.status !== 201 && a.status !== 200) throw answerError(a);
    info = parseInfo(a.body);
  }
  const up: UploadInfo = info;
  o.onUploadId?.(up.upload_id);

  // 2. Send each missing part, one at a time, trying a failed part again by itself.
  const size = up.part_size;
  const partBytes = (n: number) => Math.min(size, o.file.size - (n - 1) * size);
  const done = new Set(up.parts_done ?? []);
  let doneBytes = 0;
  for (const n of done) doneBytes += partBytes(n);
  o.onProgress?.(doneBytes);

  const sendPart = async (n: number) => {
    const blob = o.file.slice((n - 1) * size, (n - 1) * size + partBytes(n));
    for (let attempt = 1; ; attempt++) {
      let err: UploadError;
      try {
        const a = await call("PUT", `/uploads/${up.upload_id}/parts/${n}`, blob, (sent) => o.onProgress?.(doneBytes + sent));
        if (a.status === 200 || a.status === 201) return;
        err = answerError(a);
      } catch (e) {
        if (!(e instanceof UploadError)) throw e;
        err = e;
      }
      if (!err.retry || attempt >= PART_TRIES || o.signal?.aborted) throw err;
      o.onProgress?.(doneBytes);
      await sleep(backoff * attempt, o.signal);
      if (o.signal?.aborted) throw new UploadError("Stopped.", true);
    }
  };

  const sendMissing = async (parts: number[]) => {
    for (const n of parts) {
      await sendPart(n);
      done.add(n);
      doneBytes += partBytes(n);
      o.onProgress?.(doneBytes);
    }
  };

  const all = Array.from({ length: up.parts }, (_, i) => i + 1);
  await sendMissing(all.filter((n) => !done.has(n)));

  // 3. Finish. If the Worker is missing a part (lost on its side), send those parts once more and finish again.
  for (let round = 1; ; round++) {
    const a = await call("POST", `/uploads/${up.upload_id}/complete`, null);
    if (a.status === 200) return;
    if (a.status === 409 && round === 1) {
      let missing: number[] = [];
      try {
        const m = (JSON.parse(a.body) as { missing?: unknown }).missing;
        // Only real part numbers of this file, each once.
        if (Array.isArray(m)) missing = [...new Set(m.filter((n): n is number => posInt(n) && n <= up.parts))];
      } catch {
        /* not the missing-parts answer */
      }
      if (missing.length > 0) {
        for (const n of missing) {
          if (done.delete(n)) doneBytes -= partBytes(n);
        }
        await sendMissing(missing);
        continue;
      }
    }
    throw answerError(a);
  }
}
