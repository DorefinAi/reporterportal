// Shapes and rules shared by the portal's screens. The tables are defined in
// samvadia/backend/portal_cloud/schema.sql; the limits below mirror its check constraints.

export const LOGIN_DOMAIN = "reporters.vartamaanai.com";
export const NOT_SET_UP = "This login is not set up for the portal. Call the desk.";

export const LIMITS = { headline: 160, body: 20000, slugSubject: 80, notes: 2000 } as const;
export const PASSWORD_MIN = 12; // office-issued passwords are 12 characters

// The office's story types (backend/app/models.py STORY_TYPES); submissions.story_type allows 16 characters.
export const STORY_TYPES = ["AV", "AVB", "PKG", "SF", "WT", "PTC", "BYTE", "LIVE", "TEXT", "BRIEF"] as const;
export type StoryType = (typeof STORY_TYPES)[number];
export const STORY_TYPE_HINTS: Partial<Record<StoryType, string>> = {
  PKG: "package",
  WT: "walkthrough",
  PTC: "piece to camera",
};

/** The reporter's row in portal_reporters (read-only for the reporter). */
export interface ReporterProfile {
  username: string;
  name: string;
  name_hi: string | null;
  district: string | null;
  ftp_folder: string | null;
  active: boolean;
}

export const SUBMISSION_STATUSES = ["sent", "received", "with_desk", "held", "sent_back", "approved", "rejected", "refused"] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

/** A row of submissions, without the story text (the list never downloads the body). */
export interface Submission {
  id: string;
  client_id: string;
  headline: string;
  story_type: string | null;
  urgent: boolean;
  created_at: string;
  status: SubmissionStatus | string;
  status_note: string | null;
  slug: string | null;
  ftp_folder: string | null;
  status_at: string | null;
}

export const SUBMISSION_COLUMNS = "id,client_id,headline,story_type,urgent,created_at,status,status_note,slug,ftp_folder,status_at";

/** The text a reporter writes. client_id is made once per draft, so a second Send stores nothing new. */
export interface Draft {
  client_id: string;
  headline: string;
  body: string;
  slug_subject: string;
  story_type: string;
  notes: string;
  urgent: boolean;
  reporter_name: string;
}

export type Tone = "waiting" | "progress" | "attention" | "good" | "stopped";

/** Plain words for each status (portal_cloud/README.md, "Status values"). */
export function statusLabel(status: string, note: string | null): { text: string; tone: Tone } {
  const why = note?.trim();
  switch (status) {
    case "sent":
      return { text: "Sent, waiting for the office", tone: "waiting" };
    case "received":
      return { text: "Received by the office", tone: "progress" };
    case "with_desk":
      return { text: "With the desk", tone: "progress" };
    case "held":
      return { text: "Held by the desk", tone: "attention" };
    case "sent_back":
      return { text: why ? `Sent back: ${why}` : "Sent back by the desk", tone: "attention" };
    case "approved":
      return { text: "Approved", tone: "good" };
    case "rejected":
      return { text: why ? `Not used: ${why}` : "Not used", tone: "stopped" };
    case "refused":
      return { text: "Not accepted — call the desk", tone: "stopped" };
    default:
      return { text: status, tone: "waiting" };
  }
}

/** A story still on its way: the slug is worth waiting for. */
export function expectsSlug(status: string): boolean {
  return status === "sent" || status === "received" || status === "with_desk" || status === "held" || status === "sent_back";
}

/** Upload instructions only make sense while the story can still be used. */
export function wantsFootage(status: string): boolean {
  return status !== "rejected" && status !== "refused";
}

/** "kamalkant " -> "KAMALKANT"; null when it cannot be a username (schema: ^[A-Z0-9_]{2,40}$). */
export function normaliseUsername(input: string): string | null {
  const name = input.trim().toUpperCase();
  return /^[A-Z0-9_]{2,40}$/.test(name) ? name : null;
}

export function loginEmail(username: string): string {
  return `${username.toLowerCase()}@${LOGIN_DOMAIN}`;
}

/** crypto.randomUUID needs a secure context; fall back to getRandomValues (e.g. testing over plain http on a LAN). */
export function newClientId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = ((b[6] ?? 0) & 0x0f) | 0x40;
  b[8] = ((b[8] ?? 0) & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function emptyDraft(): Draft {
  return { client_id: newClientId(), headline: "", body: "", slug_subject: "", story_type: "", notes: "", urgent: false, reporter_name: "" };
}

export function draftHasText(d: Draft): boolean {
  return d.headline.trim() !== "" || d.body.trim() !== "" || d.slug_subject.trim() !== "" || d.notes.trim() !== "";
}

// ---- localStorage, every access guarded (private mode, blocked storage, quota) ----

export function readStore<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/** False when the browser would not keep it. */
export function writeStore(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** False when the browser would not let us remove it. */
export function removeStore(key: string): boolean {
  try {
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

const draftKey = (userId: string) => `portal_draft_v1:${userId}`;

export function loadDraft(userId: string): Draft {
  const d = readStore<Partial<Draft>>(draftKey(userId));
  if (!d || typeof d.client_id !== "string" || d.client_id === "") return emptyDraft();
  return {
    client_id: d.client_id,
    headline: typeof d.headline === "string" ? d.headline : "",
    body: typeof d.body === "string" ? d.body : "",
    slug_subject: typeof d.slug_subject === "string" ? d.slug_subject : "",
    story_type: typeof d.story_type === "string" ? d.story_type : "",
    notes: typeof d.notes === "string" ? d.notes : "",
    urgent: d.urgent === true,
    reporter_name: typeof d.reporter_name === "string" ? d.reporter_name : "",
  };
}

export const saveDraft = (userId: string, d: Draft) => writeStore(draftKey(userId), d);
export const clearDraft = (userId: string) => removeStore(draftKey(userId));

export function sameDraft(a: Draft, b: Draft): boolean {
  return a.client_id === b.client_id && a.headline === b.headline && a.body === b.body && a.slug_subject === b.slug_subject &&
    a.story_type === b.story_type && a.notes === b.notes && a.urgent === b.urgent && a.reporter_name === b.reporter_name;
}

export function timeAgo(timestamp: string): string {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(timestamp).getTime()) / 60000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} hr ago`;
  return `${Math.floor(minutes / 1440)} d ago`;
}

/** The first non-empty line is the heading; the rest (after the blank line) is the story. */
export function splitStory(text: string): { headline: string; body: string } {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const i = lines.findIndex((l) => l.trim() !== "");
  if (i < 0) return { headline: "", body: "" };
  return { headline: (lines[i] ?? "").trim(), body: lines.slice(i + 1).join("\n").trim() };
}
