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

/** The browser version of Http, on XMLHttpRequest because fetch cannot report upload progress. */
export const browserHttp: Http = (method, url, token, body, onSent, signal) =>
  new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    xhr.setRequestHeader("authorization", `Bearer ${token}`);
    if (typeof body === "string") xhr.setRequestHeader("content-type", "application/json");
    xhr.timeout = 10 * 60_000; // a 50 MB part on a slow phone network
    if (onSent) xhr.upload.onprogress = (e) => onSent(e.loaded);
    xhr.onload = () => resolve({ status: xhr.status, body: xhr.responseText });
    xhr.onerror = () => reject(new Error("network"));
    xhr.ontimeout = () => reject(new Error("timeout"));
    xhr.onabort = () => reject(new Error("aborted"));
    if (signal) {
      if (signal.aborted) return reject(new Error("aborted"));
      signal.addEventListener("abort", () => xhr.abort(), { once: true });
    }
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

/** The reporter-facing text for a Worker answer that is not a success. The Worker's own text is plain and meant for them. */
export function answerError(a: HttpAnswer): UploadError {
  const said = a.body.trim().length > 0 && a.body.trim().length < 200 && !a.body.trim().startsWith("{") ? a.body.trim() : "";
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
      return new UploadError(said || "The upload server did not answer. Tap Retry.", true);
  }
}

interface UploadInfo {
  upload_id: string;
  part_size: number;
  parts: number;
  parts_done: number[];
  state: string;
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

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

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
    } catch {
      if (o.signal?.aborted) throw new UploadError("Stopped.", true);
      throw new UploadError(NO_CONNECTION, true);
    }
  };

  // 1. Start the upload, or look up the one already started.
  let info: UploadInfo | null = null;
  if (o.uploadId) {
    const a = await call("GET", `/uploads/${o.uploadId}`, null);
    if (a.status === 200) {
      info = JSON.parse(a.body) as UploadInfo;
      info.upload_id = info.upload_id ?? o.uploadId;
    } else if (a.status !== 404) {
      throw answerError(a);
    }
    // 404: the earlier upload is gone (removed or expired): start again below.
  }
  if (info && info.state !== "uploading") {
    o.onProgress?.(o.file.size);
    return; // already complete (ready, claimed or done)
  }
  if (!info) {
    const a = await call("POST", "/uploads", JSON.stringify({ submission_id: o.submissionId, filename: o.file.name, size: o.file.size }));
    if (a.status !== 201 && a.status !== 200) throw answerError(a);
    info = JSON.parse(a.body) as UploadInfo;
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
      await sleep(backoff * attempt);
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
        missing = (JSON.parse(a.body) as { missing?: number[] }).missing ?? [];
      } catch {
        /* not the missing-parts answer */
      }
      if (missing.length > 0) {
        for (const n of missing) {
          done.delete(n);
          doneBytes -= partBytes(n);
        }
        await sendMissing(missing);
        continue;
      }
    }
    throw answerError(a);
  }
}
