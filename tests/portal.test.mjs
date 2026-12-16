import { test } from "node:test";
import assert from "node:assert/strict";
import {
  hasDevanagari,
  normaliseReporterCode,
  slugSubjectPart,
  todaySlugDate,
  slugPreview,
  slugReady,
  placeLabel,
  loadDraft,
  splitStory,
} from "../src/lib/portal.ts";
import { DEMO_DISTRICTS } from "../src/lib/locations.ts";

const NOW = new Date("2026-12-12T10:00:00Z"); // 15:30 IST on 12 Dec

const fullDraft = {
  client_id: "c1",
  headline: "",
  body: "",
  slug_subject: "tanker overturn",
  story_type: "121",
  reporter_code: "KAMALKANT",
  location_code: "JPR",
  location_place: "Chomu",
};

test("todaySlugDate uses Indian time", () => {
  assert.equal(todaySlugDate(new Date("2026-12-12T20:00:00Z")), "131226");
  assert.equal(todaySlugDate(new Date("2026-12-12T10:00:00Z")), "121226");
});

test("slugPreview builds the full slug from a complete English draft", () => {
  assert.deepEqual(slugPreview(fullDraft, NOW), {
    slug: "121226_JPR_TANKER_OVERTURN_121_KAMALKANT",
    note: null,
  });
});

test("a Hindi subject gives no slug and the Hindi note", () => {
  const d = { ...fullDraft, slug_subject: "ट्रक पलटा" };
  assert.equal(hasDevanagari("ट्रक पलटा"), true);
  assert.deepEqual(slugPreview(d, NOW), {
    slug: null,
    note: "Your subject is in Hindi: the office will make the English slug.",
  });
});

test("hasDevanagari is false for English text", () => {
  assert.equal(hasDevanagari("tanker overturn"), false);
});

test("missing parts each give no slug and the matching note", () => {
  assert.deepEqual(slugPreview({ ...fullDraft, location_code: "" }, NOW), { slug: null, note: "Pick the district." });
  assert.deepEqual(slugPreview({ ...fullDraft, story_type: "" }, NOW), { slug: null, note: "Pick the story type." });
  assert.deepEqual(slugPreview({ ...fullDraft, slug_subject: "  " }, NOW), { slug: null, note: "Type the slug subject." });
  assert.deepEqual(slugPreview({ ...fullDraft, reporter_code: "" }, NOW), { slug: null, note: "Type your reporter code." });
});

test("a subject over 30 characters after joining gives the length note", () => {
  const d = { ...fullDraft, slug_subject: "very long road accident near the city bus stand" };
  assert.deepEqual(slugPreview(d, NOW), { slug: null, note: "Slug subject: at most 30 letters." });
});

test("normaliseReporterCode keeps A-Z and 0-9 only, upper case", () => {
  assert.equal(normaliseReporterCode("kamal kant"), "KAMALKANT");
  assert.equal(normaliseReporterCode("ram-09"), "RAM09");
});

test("slugSubjectPart joins words with underscores", () => {
  assert.equal(slugSubjectPart("  tanker   overturn! "), "TANKER_OVERTURN");
  assert.equal(slugSubjectPart("ट्रक पलटा"), null);
  assert.equal(slugSubjectPart("   "), null);
});

test("slugSubjectPart strips non-ASCII first, like the database rule", () => {
  assert.equal(slugSubjectPart("straße"), "STRA_E");
  assert.equal(slugSubjectPart("ﬁle"), "LE");
});

test("a reporter code under 2 characters is refused", () => {
  const note = "Reporter code: at least 2 letters or numbers.";
  assert.deepEqual(slugPreview({ ...fullDraft, reporter_code: "K" }, NOW), { slug: null, note });
  assert.equal(slugReady({ ...fullDraft, reporter_code: "K" }, NOW), false);
  assert.equal(slugReady({ ...fullDraft, slug_subject: "टैंकर पलटा", reporter_code: "K" }, NOW), false);
  assert.equal(slugReady({ ...fullDraft, reporter_code: "KK" }, NOW), true);
});

test("placeLabel shows the district and the rural place", () => {
  const jaipur = DEMO_DISTRICTS.find((d) => d.code === "JPR");
  assert.equal(placeLabel(jaipur, "Chomu"), "Jaipur (Chomu)");
  assert.equal(placeLabel(jaipur, ""), "Jaipur");
  assert.equal(placeLabel(undefined, "Chomu"), "");
});

test("loadDraft drops old fields and fills the new ones", () => {
  const store = new Map([
    [
      "portal_draft_v1:user-1",
      JSON.stringify({
        client_id: "old-id",
        headline: "H",
        body: "B",
        slug_subject: "fire",
        story_type: "PKG",
        notes: "old note",
        urgent: true,
        reporter_name: "Old Name",
        reporter_code: "kamal kant",
      }),
    ],
  ]);
  globalThis.window = {
    localStorage: {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => store.set(k, v),
      removeItem: (k) => store.delete(k),
    },
  };
  const d = loadDraft("user-1");
  assert.deepEqual(Object.keys(d).sort(), [
    "body",
    "client_id",
    "headline",
    "location_code",
    "location_place",
    "reporter_code",
    "slug_subject",
    "story_type",
  ]);
  assert.equal(d.client_id, "old-id");
  assert.equal(d.reporter_code, "KAMALKANT");
  assert.equal(d.location_code, "");
  assert.equal("notes" in d, false);
  assert.equal("urgent" in d, false);
  assert.equal("reporter_name" in d, false);
  delete globalThis.window;
});

test("demo district codes are short upper-case codes and unique", () => {
  const codes = DEMO_DISTRICTS.map((d) => d.code);
  for (const code of codes) assert.match(code, /^[A-Z]{2,5}$/);
  assert.equal(new Set(codes).size, codes.length);
});

test("splitStory handles a Hindi heading, a blank line and a Hindi body", () => {
  const out = splitStory("मुख्य शीर्षक\n\nयह कहानी का पहला वाक्य है।\nदूसरा वाक्य।");
  assert.deepEqual(out, { headline: "मुख्य शीर्षक", body: "यह कहानी का पहला वाक्य है।\nदूसरा वाक्य।" });
});

test("splitStory gives an empty body for a heading only", () => {
  assert.deepEqual(splitStory("Heading only"), { headline: "Heading only", body: "" });
});

test("slugReady allows a valid slug or a Hindi subject, blocks the rest", () => {
  assert.equal(slugReady(fullDraft, NOW), true);
  assert.equal(slugReady({ ...fullDraft, slug_subject: "A".repeat(31) }, NOW), false);
  assert.equal(slugReady({ ...fullDraft, slug_subject: "!!!" }, NOW), false);
  assert.equal(slugReady({ ...fullDraft, slug_subject: "टैंकर पलटा" }, NOW), true);
  assert.equal(slugReady({ ...fullDraft, slug_subject: "टैंकर पलटा", reporter_code: "" }, NOW), false);
  assert.equal(slugReady({ ...fullDraft, slug_subject: "टैंकर पलटा", location_code: "" }, NOW), false);
  assert.equal(slugReady({ ...fullDraft, slug_subject: "" }, NOW), false);
});

test("login: the shared username signs in as the shared account; others keep the reporters domain", async () => {
  const { loginEmail } = await import("../src/lib/portal.ts");
  assert.equal(loginEmail("REPORTER"), "reporter@vartamaanai.com");
  assert.equal(loginEmail("reporter"), "reporter@vartamaanai.com");
  assert.equal(loginEmail("KAMALKANT"), "kamalkant@reporters.vartamaanai.com");
});
