import test from "node:test";
import assert from "node:assert/strict";
import { transcriptionHref, linkedMeetingId, initialLinkedMeeting } from "../src/features/meetings/transcription-selection.js";

test("lien transcription : identifiant exact et encodage de l'escale", () => {
  const meeting = { projectSlug: "ile_fictive", meetingDirName: "escale_équipe&suivi" };
  const href = transcriptionHref(meeting);
  const url = new URL(href, "http://localhost:5173");
  assert.equal(url.pathname, "/transcription");
  assert.equal(url.searchParams.get("meeting"), "ile_fictive/escale_équipe&suivi");
  assert.equal(url.searchParams.size, 1);
});

test("sélection liée : attendre les escales puis choisir uniquement un identifiant connu", () => {
  const search = "?meeting=ile_fictive%2Fescale_2";
  const escales = [{ id: "ile_fictive/escale_1" }, { id: "ile_fictive/escale_2" }];
  assert.equal(initialLinkedMeeting(search, []), "");
  assert.equal(initialLinkedMeeting(search, escales), "ile_fictive/escale_2");
  assert.equal(initialLinkedMeeting("?meeting=autre_ile%2Fescale_absente", escales), "");
  assert.equal(initialLinkedMeeting("", escales), "");
});

test("sélection liée : une réponse tardive conserve le choix manuel, y compris hors escale", () => {
  const escales = [{ id: "ile_fictive/escale_2" }];
  assert.equal(initialLinkedMeeting("?meeting=ile_fictive%2Fescale_2", escales, true), "");
});

test("sélection liée : ignorer les autres paramètres et les identifiants excessifs", () => {
  assert.equal(linkedMeetingId("?meeting=ile%2Fescale&mode=high&model=autre"), "ile/escale");
  assert.equal(linkedMeetingId("?mode=high&model=autre"), "");
  assert.equal(linkedMeetingId("?meeting=" + "x".repeat(1025)), "");
});
