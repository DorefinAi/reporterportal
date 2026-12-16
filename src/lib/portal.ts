// Shapes and rules shared by the portal's screens. The tables are defined in
// samvadia/backend/portal_cloud/schema.sql; the limits below mirror its check constraints.

export const LOGIN_DOMAIN = "reporters.vartamaanai.com";
export const NOT_SET_UP = "This login is not set up for the portal. Call the desk.";

export const LIMITS = { headline: 160, body: 20000, slugSubject: 80, subjectPart: 30, reporterCode: 16, reporterCodeMin: 2, locationPlace: 60 } as const;

// The office's story types (backend/app/models.py STORY_TYPES); submissions.story_type allows 16 characters.
export const STORY_TYPES = ["AV", "AVB", "PKG", "SF", "WT", "PTC", "BYTE", "LIVE", "TEXT", "BRIEF", "121"] as const;
export type StoryType = (typeof STORY_TYPES)[number];
export const STORY_TYPE_HINTS: Partial<Record<StoryType, string>> = {
  PKG: "package",
  WT: "walkthrough",
  PTC: "piece to camera",
  "121": "one to one",
};

/** A reporting district or office location (portal_locations; demo list in locations.ts). */
export interface District {
  code: string;
  name: string;
  name_hi: string | null;
  ftp_folder: string | null;
}

/** The reporter's row in portal_reporters (read-only for the reporter). */
export interface ReporterProfile {
  username: string;
  name: string;
  name_hi: string | null;
  district: string | null;
  ftp_folder: string | null;
  active: boolean;
}

/** The text a reporter writes. client_id is made once per draft, so a second Send stores nothing new. */
export interface Draft {
  client_id: string;
  headline: string;        // not typed: splitStory(body).headline fills it when sending
  body: string;
  slug_subject: string;
  story_type: string;
  reporter_code: string;   // A-Z0-9 only, upper case
  location_code: string;   // a District.code
  location_place: string;  // optional rural place, e.g. "Chomu"
}

/** "kamalkant " -> "KAMALKANT"; null when it cannot be a username (schema: ^[A-Z0-9_]{2,40}$). */
export function normaliseUsername(input: string): string | null {
  const name = input.trim().toUpperCase();
  return /^[A-Z0-9_]{2,40}$/.test(name) ? name : null;
}

/** The one shared login for all reporters: username "reporter" signs in as this Supabase account. */
export const SHARED_LOGIN = { username: "REPORTER", email: "reporter@vartamaanai.com" } as const;

export function loginEmail(username: string): string {
  if (username.toUpperCase() === SHARED_LOGIN.username) return SHARED_LOGIN.email;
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

// ---- slug ----

const DEVANAGARI = /[ऀ-ॿ]/;
const REPORTER_MIN_NOTE = "Reporter code: at least 2 letters or numbers.";
const HINDI_NOTE = "Your subject is in Hindi: the office will make the English slug.";
const slugDateFormat = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", day: "2-digit", month: "2-digit", year: "2-digit" });

export function hasDevanagari(text: string): boolean {
  return DEVANAGARI.test(text);
}

/** "kamal kant" -> "KAMALKANT", "ram-09" -> "RAM09". Keeps A-Z and 0-9 only. */
export function normaliseReporterCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/**
 * "tanker overturn" -> "TANKER_OVERTURN"; null when empty or Hindi.
 * Same rule as make_portal_slug() in the database: strip everything but ASCII letters and digits to "_" FIRST, then
 * upper-case. So "straße" -> "STRA_E" and "ﬁle" -> "LE" on the phone and in the database alike.
 */
export function slugSubjectPart(subject: string): string | null {
  if (hasDevanagari(subject)) return null;
  const part = subject.replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "").toUpperCase();
  return part !== "" ? part : null;
}

/** Today's date in Indian time as DDMMYY, e.g. "121226". */
export function todaySlugDate(now: Date = new Date()): string {
  const parts = slugDateFormat.formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("day")}${get("month")}${get("year")}`;
}

/** "Jaipur (Chomu)", "Jaipur" with an empty place, "" with no district. */
export function placeLabel(district: District | undefined, place: string): string {
  if (!district) return "";
  const p = place.trim();
  return p ? `${district.name} (${p})` : district.name;
}

/** The full slug when every part is present and valid; otherwise the plain-words reason why not. */
export function slugPreview(d: Draft, now: Date = new Date()): { slug: string | null; note: string | null } {
  const location = d.location_code.trim().toUpperCase();
  if (location === "") return { slug: null, note: "Pick the district." };
  const type = d.story_type.trim().toUpperCase();
  if (type === "") return { slug: null, note: "Pick the story type." };
  const subject = d.slug_subject.trim();
  if (subject === "") return { slug: null, note: "Type the slug subject." };
  if (hasDevanagari(subject)) return { slug: null, note: HINDI_NOTE };
  const part = slugSubjectPart(subject);
  if (part === null) return { slug: null, note: "Type the slug subject." };
  if (part.length > LIMITS.subjectPart) return { slug: null, note: "Slug subject: at most 30 letters." };
  const code = normaliseReporterCode(d.reporter_code);
  if (code === "") return { slug: null, note: "Type your reporter code." };
  if (code.length < LIMITS.reporterCodeMin) return { slug: null, note: REPORTER_MIN_NOTE };
  if (code.length > LIMITS.reporterCode) return { slug: null, note: "Reporter code: at most 16 letters and numbers." };
  return { slug: [todaySlugDate(now), location, part, type, code].join("_"), note: null };
}

/** True when Send may go: a full valid slug, or a Hindi subject with every other part set (the office makes the English slug). */
export function slugReady(d: Draft, now: Date = new Date()): boolean {
  if (slugPreview(d, now).slug !== null) return true;
  if (!hasDevanagari(d.slug_subject)) return false;
  const code = normaliseReporterCode(d.reporter_code);
  return d.location_code.trim() !== "" && d.story_type.trim() !== "" && code.length >= LIMITS.reporterCodeMin && code.length <= LIMITS.reporterCode;
}

/** The first non-empty line is the heading; the rest (after the blank line) is the story. */
export function splitStory(text: string): { headline: string; body: string } {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const i = lines.findIndex((l) => l.trim() !== "");
  if (i < 0) return { headline: "", body: "" };
  return { headline: (lines[i] ?? "").trim(), body: lines.slice(i + 1).join("\n").trim() };
}

export function emptyDraft(): Draft {
  return { client_id: newClientId(), headline: "", body: "", slug_subject: "", story_type: "", reporter_code: "", location_code: "", location_place: "" };
}

/** True when any typed text is present (picked values such as the story type do not count). */
export function draftHasText(d: Draft): boolean {
  return d.headline.trim() !== "" || d.body.trim() !== "" || d.slug_subject.trim() !== "" || d.reporter_code.trim() !== "" || d.location_place.trim() !== "";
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
const text = (v: unknown): string => (typeof v === "string" ? v : "");

/** Old drafts (notes, urgent, reporter_name) are read but their old fields are dropped on purpose: the portal no longer sends them. */
export function loadDraft(userId: string): Draft {
  const d = readStore<Record<string, unknown>>(draftKey(userId));
  if (!d || typeof d.client_id !== "string" || d.client_id === "") return emptyDraft();
  return {
    client_id: d.client_id,
    headline: text(d.headline),
    body: text(d.body),
    slug_subject: text(d.slug_subject),
    story_type: text(d.story_type),
    reporter_code: normaliseReporterCode(text(d.reporter_code)),
    location_code: text(d.location_code),
    location_place: text(d.location_place),
  };
}

export const saveDraft = (userId: string, d: Draft) => writeStore(draftKey(userId), d);
export const clearDraft = (userId: string) => removeStore(draftKey(userId));

export function sameDraft(a: Draft, b: Draft): boolean {
  return a.client_id === b.client_id && a.headline === b.headline && a.body === b.body && a.slug_subject === b.slug_subject &&
    a.story_type === b.story_type && a.reporter_code === b.reporter_code && a.location_code === b.location_code &&
    a.location_place === b.location_place;
}
