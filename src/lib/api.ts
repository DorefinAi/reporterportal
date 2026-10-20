"use client";

// Talks to the Vartmaan backend. With NEXT_PUBLIC_API_URL unset the portal runs on its demo data;
// set it (e.g. http://localhost:8000 for `python -m app.devstack`) to file real reports.
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/+$/, "");
export const apiEnabled = API_URL !== "";

// The session itself is an HttpOnly cookie; the CSRF token comes back from /auth/login and /me
let csrf = "";
export const setCsrf = (token: string) => {
  csrf = token;
};

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}

async function errorMessage(res: Response): Promise<string> {
  const body = await res.json().catch(() => null);
  const detail = body?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail[0]?.msg) return String(detail[0].msg);
  return `Something went wrong (${res.status}). Try again.`;
}

/** JSON request with the session cookie, and the CSRF header on anything that changes data. */
export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (method !== "GET" && csrf) headers["X-CSRF"] = csrf;
  let res: Response;
  try {
    res = await fetch(API_URL + path, { method, credentials: "include", headers, body: options.body === undefined ? undefined : JSON.stringify(options.body) });
  } catch {
    throw new ApiError(0, "Can't reach the newsroom. Check your connection.");
  }
  if (!res.ok) throw new ApiError(res.status, await errorMessage(res));
  return res.json() as Promise<T>;
}

/** PUT a file to its upload link, reporting progress 0-100. */
export function uploadFile(url: string, file: File, onProgress: (percent: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new ApiError(xhr.status, `Upload of ${file.name} failed (${xhr.status}).`)));
    xhr.onerror = () => reject(new ApiError(0, `Upload of ${file.name} failed. Check your connection.`));
    xhr.send(file);
  });
}

/** The backend's item, as the reporter sees it (app/serialize.py item_out) */
export interface ApiReport {
  id: string;
  headline: string;
  body?: string;
  tags: string[];
  received_at: string;
  status: "submitted" | "reviewing" | "published" | "rejected";
}

export interface ApiMe {
  user: { username: string; name: string; role: string };
  reporter: { name: string; district: string | null; city_code: string } | null;
  csrf_token: string;
}
