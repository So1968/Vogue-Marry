import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createCrewStore, normalizeCrewMembers } from "../backend/lib/crew-store.js";
import { mergeParticipants, parseCrewDraft, crewDraft } from "../src/features/meetings/crew-model.js";
function fixture(run) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vogue-crew-fictive-"));
  try { run(root); } finally { fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
}
test("équipage : première publication, relecture et anciennes escales conservées", () => fixture((root) => {
  const data = path.join(root, "donnees-fictives");
  const source = path.join(data, "01_PROJETS", "fictif", "ancienne_escale.json");
  fs.mkdirSync(path.dirname(source), { recursive: true });
  fs.writeFileSync(source, '{"participants":"Voix fictive historique"}\n');
  const original = fs.readFileSync(source);
  const store = createCrewStore(data);
  assert.deepEqual(store.read().members, []);
  const saved = store.save({ revision: "absent", members: [{ name: " Membre fictif Alpha ", role: "Consultant fictif" }, { name: "membre fictif alpha", role: "" }] });
  assert.equal(saved.members.length, 1);
  assert.equal(saved.members[0].name, "Membre fictif Alpha");
  assert.match(saved.revision, /^[a-f0-9]{64}$/u);
  assert.deepEqual(createCrewStore(data).read(), saved);
  assert.deepEqual(fs.readFileSync(source), original);
  if (process.platform !== "win32") assert.equal(fs.statSync(path.join(data, "equipage.json")).mode & 0o077, 0);
}));
test("équipage : une révision périmée ne remplace pas la version enregistrée", () => fixture((root) => {
  const store = createCrewStore(root);
  const saved = store.save({ revision: "absent", members: [{ name: "Membre fictif Alpha" }] });
  const bytes = fs.readFileSync(path.join(root, "equipage.json"));
  assert.throws(() => store.save({ revision: "absent", members: [{ name: "Membre fictif Beta" }] }), (error) => error.status === 409);
  assert.deepEqual(fs.readFileSync(path.join(root, "equipage.json")), bytes);
  assert.deepEqual(store.save({ revision: saved.revision, members: saved.members }), saved);
}));
test("équipage : fichier corrompu ou trop volumineux conservé après refus", () => fixture((root) => {
  const target = path.join(root, "equipage.json");
  fs.writeFileSync(target, "{incorrect");
  const store = createCrewStore(root);
  assert.throws(() => store.read(), /illisible/u);
  assert.throws(() => store.save({ revision: "absent", members: [] }), /illisible/u);
  assert.equal(fs.readFileSync(target, "utf8"), "{incorrect");
  fs.rmSync(target);
  const large = Array.from({ length: 200 }, (_, index) => ({ name: "字".repeat(150) + index, role: "字".repeat(150) }));
  assert.throws(() => store.save({ revision: "absent", members: large }), /volumineuse/u);
  assert.equal(fs.existsSync(target), false);
}));
test("équipage : refus des liens physiques sans lire ou écraser leur cible", () => fixture((root) => {
  const outside = path.join(root, "autre-dossier"); const data = path.join(root, "donnees");
  fs.mkdirSync(outside); fs.mkdirSync(data);
  const source = path.join(outside, "source-fictive.json");
  fs.writeFileSync(source, '{"source":"fictive"}');
  fs.linkSync(source, path.join(data, "equipage.json"));
  assert.throws(() => createCrewStore(data).read(), /ne peut pas/u);
  assert.equal(fs.readFileSync(source, "utf8"), '{"source":"fictive"}');
}));
test("équipage : refus d'un lien symbolique sortant", { skip: process.platform === "win32" }, () => fixture((root) => {
  const data = path.join(root, "donnees"); fs.mkdirSync(data);
  const source = path.join(root, "source-fictive.json"); fs.writeFileSync(source, "{}");
  fs.symlinkSync(source, path.join(data, "equipage.json"));
  assert.throws(() => createCrewStore(data).read(), /hors de la racine/u);
}));
test("équipage : les entrées invalides et les séparateurs ambigus sont refusés", () => {
  for (const members of [null, [{ name: "" }], [{ name: "Alpha,Beta" }], [{ name: "Nom\ninterdit" }], [{ name: "x".repeat(161) }]]) assert.throws(() => normalizeCrewMembers(members));
  assert.equal(normalizeCrewMembers([{ name: "Membre fictif É" }, { name: "Membre fictif E\u0301" }]).length, 1);
});
test("réunion : équipe et invités sont fusionnés sans doublon et gardent les fonctions séparées", () => {
  const members = parseCrewDraft("Membre fictif Alpha | Fonction fictive\nMembre fictif Beta");
  assert.equal(crewDraft(members), "Membre fictif Alpha | Fonction fictive\nMembre fictif Beta");
  assert.equal(mergeParticipants("Membre fictif Alpha, Membre fictif Beta", "membre fictif alpha; Invité fictif"), "Membre fictif Alpha, Membre fictif Beta, Invité fictif");
});
