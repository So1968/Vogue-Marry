/* global window, document, indexedDB, innerWidth */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createHash } from "node:crypto";
import { firefox } from "playwright";

// Capture Firefox réelle, API et résultats de transcription entièrement fictifs.
// L'inférence réelle est couverte séparément par la recette Docker hors réseau.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const output = path.join(root, "work/navigation-ui");
fs.mkdirSync(output, { recursive: true });
const origin = "http://127.0.0.1:5173";
const api = "http://127.0.0.1:8010";
const projectSlug = "ile-fictive-beta";
const projectName = "Île fictive Beta";
const meetingDirName = "capture_fictive_1";
const meetingId = projectSlug + "/" + meetingDirName;
const jobId = "job_fictif_parcours_1";
const localPath = "/api/transcription/escales/" + projectSlug + "/" + meetingDirName;
const projects = [
  { slug: "ile-fictive-alpha", name: "Île fictive Alpha", description: "Premier projet fictif" },
  { slug: projectSlug, name: projectName, description: "Second projet fictif choisi pour la recette" },
];
const meetings = [];
const chunks = new Map();
const events = [];
const pageErrors = [];
const unexpected = [];
const external = [];
let child, browser, context, page;
let crew = { members: [], revision: "absent", updatedAt: null };
let exported;
let audio = Buffer.alloc(0);
let audioType = "audio/ogg";
let finalAcknowledged = false;
let job = null;
let jobDone = false;
let starts = 0, jobsCreated = 0, jobLookups = 0, validations = 0, oldUploads = 0;
let failLookup = false;
let releaseFinal, finalStarted;
const finalGate = new Promise((resolve) => { releaseFinal = resolve; });
const finalRequest = new Promise((resolve) => { finalStarted = resolve; });
const cors = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
};
async function bounded(promise, label) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("Délai dépassé : " + label)), 20000);
    })]);
  } finally { clearTimeout(timer); }
}
function emitImage(name, bytes) {
  for (const chunk of bytes.toString("base64").match(/.{1,4000}/gu) || []) console.log("NAV_IMAGE_DATA|" + name + "|" + chunk);
}
async function shot(name) {
  const bytes = await page.screenshot({ type: "jpeg", quality: 60, path: path.join(output, name + ".jpg") });
  emitImage(name, bytes);
}
function currentJob() {
  return job ? {
    ...job, state: jobDone ? "done" : "transcribing", progress: jobDone ? 100 : 35,
    message: jobDone ? "Transcription fictive terminée." : "Transcription locale fictive en cours…",
    resultReady: jobDone, persistedToMeeting: jobDone,
  } : null;
}
function result() {
  return {
    jobId, mode: "local", localModel: "modele-fictif",
    meeting: { id: meetingId, projectSlug, projectName, meetingDirName, title: exported.title },
    participants: ["Membre fictif Alpha", "Invité fictif Gamma", "Invité fictif Delta", "Invité fictif Epsilon"],
    persistedToMeeting: true, warnings: ["Voix fictive à confirmer."],
    segments: [
      { start: 0, end: 3, sourceSpeaker: "SPEAKER_00", speaker: "Voix à confirmer", speakerConfidence: "non-identifie", text: "La première action fictive consiste à vérifier le document du projet." },
      { start: 3, end: 6, sourceSpeaker: "SPEAKER_00", speaker: "Voix à confirmer", speakerConfidence: "non-identifie", text: "La décision fictive reste à relire avant validation." },
    ],
  };
}
async function fulfill(route, body, status = 200) {
  return route.fulfill({ status, headers: cors, contentType: "application/json", body: JSON.stringify(body) });
}
async function routeApi(route) {
  const request = route.request();
  const pathname = new URL(request.url()).pathname;
  const method = request.method();
  if (method === "OPTIONS") return route.fulfill({ status: 200, headers: cors, body: "" });
  if (pathname === "/api/projects") return fulfill(route, { projects });
  if (pathname === "/api/inbox") return fulfill(route, { items: meetings });
  if (pathname === "/api/crew" && method === "GET") return fulfill(route, crew);
  if (pathname === "/api/crew" && method === "POST") {
    const submitted = request.postDataJSON();
    if (submitted.revision !== crew.revision) return fulfill(route, { error: "Révision fictive périmée." }, 409);
    crew = { members: submitted.members, revision: "1".repeat(64), updatedAt: "2026-01-01T00:00:00Z" };
    events.push("crew-saved");
    return fulfill(route, crew);
  }
  if (pathname.startsWith("/api/knowledge/")) return fulfill(route, { items: [], pendingCount: 0 });
  if (pathname.startsWith("/api/log-pose")) return fulfill(route, { logPose: { position: "Contexte fictif", whatToRemember: "Conserver les sources", priorityActions: [], priorityNeeds: [], openQuestions: [], documentsToFind: [], pendingReview: { total: 0 } } });
  if (pathname === "/api/health") return fulfill(route, { status: "ok", service: "vogue-marry-local-backend" });
  if (pathname === "/api/transcription/health") return fulfill(route, { status: "ok", service: "vogue-marry-transcription", localEngineReady: true, localModel: "modele-fictif", highPrecisionReady: false });
  if (pathname === "/api/meetings/export" && method === "POST") {
    assert.equal(exported, undefined, "Une seule réunion doit être créée.");
    exported = request.postDataJSON();
    assert.equal(exported.projectName, projectName);
    meetings.push({
      projectSlug, projectName, meetingDirName, title: exported.title,
      date: exported.meetingDate, meetingType: exported.meetingType, status: "Audio à sauvegarder",
      hasAudio: false, hasReport: true, hasTranscription: false, hasValidatedReport: false, markers: [],
    });
    events.push("meeting-exported");
    return fulfill(route, { status: "ok", projectSlug, meetingDirName }, 201);
  }
  if (pathname === "/api/meetings/audio-chunk" && method === "POST") {
    const multipart = await new Request(api + pathname, { method: "POST", headers: { "Content-Type": request.headers()["content-type"] }, body: request.postDataBuffer() }).formData();
    const field = multipart.get("audio");
    assert.equal(typeof field?.arrayBuffer, "function");
    const bytes = Buffer.from(await field.arrayBuffer());
    const index = Number(multipart.get("index"));
    assert.equal(multipart.get("projectName"), projectName);
    assert.equal(multipart.get("meetingDirName"), meetingDirName);
    assert.ok(bytes.length > 0 && Number.isSafeInteger(index) && index >= 0);
    if (chunks.has(index)) assert.deepEqual(chunks.get(index).bytes, bytes);
    chunks.set(index, { bytes, index, size: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") });
    audioType = field.type || audioType;
    events.push("chunk-" + index);
    return fulfill(route, { status: "ok", index, size: bytes.length, sha256: chunks.get(index).sha256 }, 201);
  }
  if (pathname === "/api/meetings/audio-chunks-status") {
    return fulfill(route, { received: [...chunks.keys()].sort((a, b) => a - b), chunks: [...chunks.values()].map(({ index, size, sha256 }) => ({ index, size, sha256 })) });
  }
  if (pathname === "/api/meetings/audio-chunks-finalize") {
    const submitted = request.postDataJSON();
    assert.equal(submitted.projectName, projectName);
    assert.equal(submitted.meetingDirName, meetingDirName);
    assert.ok(submitted.count > 0);
    assert.equal(chunks.size, submitted.count);
    for (let index = 0; index < submitted.count; index++) assert.ok(chunks.has(index));
    events.push("finalize-requested"); finalStarted();
    await finalGate;
    audio = Buffer.concat([...chunks.values()].sort((a, b) => a.index - b.index).map((chunk) => chunk.bytes));
    finalAcknowledged = true;
    meetings[0].hasAudio = true; meetings[0].status = "À transcrire";
    events.push("finalize-acknowledged");
    return fulfill(route, { status: "ok", audioFileName: "audio_original.ogg" });
  }
  if (pathname === "/api/meetings/audio") {
    if (!finalAcknowledged) return fulfill(route, { error: "Audio fictif non finalisé." }, 404);
    return route.fulfill({ status: 200, headers: cors, contentType: audioType, body: audio });
  }
  if (pathname === localPath + "/job") {
    jobLookups++;
    if (failLookup) return fulfill(route, { error: "Moteur fictivement indisponible." }, 503);
    return fulfill(route, { job: currentJob() });
  }
  if (pathname === localPath + "/start" && method === "POST") {
    starts++;
    assert.equal(finalAcknowledged, true, "La transcription ne doit commencer qu’après publication de l’audio.");
    const submitted = request.postDataJSON();
    assert.notEqual(submitted.mode, "high");
    assert.ok(!submitted.cloudConsent);
    const cached = Boolean(job);
    if (!job) {
      jobsCreated++;
      job = { jobId, meetingId, mode: "local", createdAt: "2026-01-01T00:00:00Z" };
    }
    events.push("transcription-start");
    return fulfill(route, { jobId, mode: "local", cached, alreadyRunning: cached && !jobDone }, cached ? 200 : 202);
  }
  if (pathname === "/api/transcription/" + jobId) return fulfill(route, currentJob());
  if (pathname === "/api/transcription/" + jobId + "/result") {
    assert.equal(jobDone, true);
    meetings[0].hasTranscription = true; meetings[0].status = "À relire";
    return fulfill(route, result());
  }
  if (pathname === "/api/meetings/read-report") return fulfill(route, { reportType: "exporte", content: "# Journal fictif\n\nLa première action fictive reste à relire." });
  if (pathname === "/api/meetings/validate") { validations++; return fulfill(route, { error: "Validation humaine non demandée." }, 400); }
  if (pathname === "/api/transcription" && method === "POST") { oldUploads++; return fulfill(route, { error: "Aucun transfert vers l’ancien flux attendu." }, 400); }
  unexpected.push(method + " " + pathname);
  return fulfill(route, { error: "Route fictive non prévue." }, 404);
}
async function pendingLocalChunks() {
  return page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("vogue-mary-audio-queue");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      const transaction = db.transaction("chunks", "readonly");
      const values = await new Promise((resolve, reject) => {
        const request = transaction.objectStore("chunks").getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      return values.map((value) => ({ index: value.index, size: value.blob.size }));
    } finally { db.close(); }
  });
}
async function openMeetings() {
  await page.goto(origin, { waitUntil: "domcontentloaded" });
  await page.getByLabel("Aller à une rubrique").selectOption("escales");
}
try {
  const program = "import { preview } from " + JSON.stringify(pathToFileURL(path.join(root, "node_modules/vite/dist/node/index.js")).href)
    + "; const server = await preview({ root: " + JSON.stringify(root) + ', preview: { host: "127.0.0.1", port: 5173, strictPort: true } }); if (!server.httpServer.listening) throw new Error("Écoute absente"); console.log("__VOGUE_WORKFLOW_READY__");';
  child = spawn(process.execPath, ["--input-type=module", "-e", program], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
  await bounded(new Promise((resolve, reject) => {
    let log = "";
    child.stdout.on("data", (bytes) => { log += String(bytes); if (log.includes("__VOGUE_WORKFLOW_READY__")) resolve(); });
    child.stderr.on("data", (bytes) => { log += String(bytes); });
    child.once("exit", () => reject(new Error("Vite interrompu : " + log.slice(-4000))));
  }), "démarrage Vite");
  browser = await firefox.launch({ headless: true, firefoxUserPrefs: { "media.navigator.streams.fake": true, "media.navigator.permission.disabled": true } });
  context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if ([origin, api].includes(url.origin)) return route.continue();
    external.push(url.origin); return route.abort();
  });
  await context.route(api + "/**", (route) => routeApi(route));
  page = await context.newPage();
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await openMeetings();
  const crewRegion = page.getByRole("region", { name: "Équipe et invités", exact: true });
  await crewRegion.getByRole("button", { name: "Utiliser l’équipe publique Kiwika", exact: true }).waitFor();
  assert.equal(crew.members.length, 0, "Le premier lancement doit être testé sans annuaire préinjecté.");
  await crewRegion.getByRole("tab", { name: "Invités", exact: true }).click();
  const guestWithoutTeam = crewRegion.getByLabel("Nom de l’invité", { exact: true });
  await guestWithoutTeam.fill("Invité fictif sans annuaire"); await guestWithoutTeam.press("Enter");
  await crewRegion.getByRole("button", { name: "Retirer Invité fictif sans annuaire", exact: true }).waitFor();
  assert.equal(crew.members.length, 0, "Inviter une personne doit fonctionner sans équipe enregistrée.");
  await crewRegion.getByRole("button", { name: "Retirer Invité fictif sans annuaire", exact: true }).click();
  await crewRegion.getByRole("tab", { name: "Équipe", exact: true }).click();
  await crewRegion.getByText("Gérer l’équipe locale", { exact: true }).click();
  await crewRegion.getByLabel("Liste de l’équipe").fill("Membre fictif Alpha | Fonction fictive\nMembre fictif Beta");
  await crewRegion.getByRole("button", { name: "Enregistrer l’équipe", exact: true }).click();
  await crewRegion.getByRole("status").filter({ hasText: "Équipe enregistrée" }).waitFor();
  const selector = crewRegion.getByLabel("Ajouter un intervenant", { exact: true });
  await selector.selectOption("Membre fictif Alpha");
  await selector.selectOption("Membre fictif Beta");
  await crewRegion.getByRole("button", { name: "Retirer Membre fictif Beta", exact: true }).click();
  await crewRegion.getByRole("tab", { name: "Invités", exact: true }).click();
  const guest = crewRegion.getByLabel("Nom de l’invité", { exact: true });
  await guest.fill("Invité fictif Gamma"); await guest.press("Enter");
  assert.equal(await guest.inputValue(), "");
  await crewRegion.getByRole("button", { name: "Retirer Invité fictif Gamma", exact: true }).waitFor();
  await guest.fill("membre fictif alpha"); await guest.press("Enter");
  assert.equal(await crewRegion.getByRole("list", { name: "Participants prévus", exact: true }).getByRole("listitem").count(), 2);
  await guest.fill("Invité fictif Delta");
  await crewRegion.getByRole("button", { name: "Ajouter", exact: true }).click();
  await crewRegion.getByRole("button", { name: "Retirer Invité fictif Delta", exact: true }).waitFor();
  assert.equal(exported, undefined, "Entrée dans Invités ne doit pas démarrer la capture.");
  assert.deepEqual(crew.members.map((member) => member.name), ["Membre fictif Alpha", "Membre fictif Beta"]);
  await crewRegion.scrollIntoViewIfNeeded();
  await shot("participants-onglets-fictifs");

  await page.getByLabel("Île / projet").selectOption(projectSlug);
  assert.equal(await page.getByLabel("Titre de l’escale").inputValue(), "");
  await guest.fill("Invité fictif Epsilon"); // Même ce brouillon n'est pas perdu au démarrage.
  await page.getByRole("button", { name: "Démarrer l’enregistrement", exact: true }).click();
  await page.getByRole("button", { name: "Arrêter la réunion", exact: true }).waitFor();
  assert.match(exported.title, /^Réunion du /u);
  assert.equal(exported.participants, "Membre fictif Alpha, Invité fictif Gamma, Invité fictif Delta, Invité fictif Epsilon");
  await page.waitForTimeout(7100);
  await page.getByRole("button", { name: "Arrêter la réunion", exact: true }).click();
  await bounded(finalRequest, "requête de finalisation audio");
  const retained = await pendingLocalChunks();
  assert.ok(retained.length >= 1 && retained.every((chunk) => chunk.size > 0));
  assert.equal(starts, 0, "Aucune transcription pendant l'attente du reçu de sauvegarde.");
  assert.equal(job, null);
  releaseFinal();
  const workflow = page.getByRole("region", { name: "Traitement de l’escale", exact: true });
  await workflow.getByText("Transcription locale fictive en cours…", { exact: true }).waitFor();
  assert.equal(starts, 1); assert.equal(jobsCreated, 1);
  assert.ok(events.indexOf("finalize-acknowledged") < events.indexOf("transcription-start"));
  assert.equal((await pendingLocalChunks()).length, 0);
  await shot("traitement-local-fictif");

  await openMeetings(); // La tâche continue côté moteur fictif, sans nouveau POST.
  await workflow.getByText("Transcription locale fictive en cours…", { exact: true }).waitFor();
  assert.equal(starts, 1); assert.ok(jobLookups >= 2);
  jobDone = true;
  const documentRegion = page.getByRole("region", { name: "Document de l’escale", exact: true });
  await documentRegion.getByRole("heading", { name: "Transcription de " + exported.title, exact: true }).waitFor();
  await documentRegion.getByText(result().segments[0].text, { exact: true }).waitFor();
  await workflow.getByRole("status").filter({ hasText: "Document rangé dans l’île" }).waitFor();
  assert.ok((await documentRegion.textContent()).includes(projectName));
  assert.equal(await documentRegion.locator("script, iframe, img").count(), 0);
  assert.equal(validations, 0);
  assert.equal(oldUploads, 0);
  assert.equal(jobsCreated, 1);
  await documentRegion.scrollIntoViewIfNeeded();
  await shot("document-range-fictif");
  for (const width of [1366, 1920, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const geometry = await page.evaluate(() => {
      const stage = document.querySelector(".stage-content");
      return { documentOverflow: document.documentElement.scrollWidth > innerWidth + 1, stageOverflow: stage.scrollWidth > stage.clientWidth + 1 };
    });
    assert.equal(geometry.documentOverflow, false, "Débordement global à " + width);
    assert.equal(geometry.stageOverflow, false, "Débordement du document à " + width);
    if (width === 390) { await documentRegion.scrollIntoViewIfNeeded(); await shot("document-range-mobile-fictif"); }
  }
  await page.setViewportSize({ width: 1366, height: 900 });
  failLookup = true;
  await openMeetings();
  await workflow.getByRole("alert").filter({ hasText: "Audio conservé" }).waitFor();
  assert.equal(starts, 1);
  assert.equal(await page.locator(".meeting-card audio").count(), 1);
  failLookup = false;
  await workflow.getByRole("button", { name: "Reprendre la transcription", exact: true }).click();
  await documentRegion.getByText(result().segments[0].text, { exact: true }).waitFor();
  assert.equal(starts, 2);
  assert.equal(jobsCreated, 1, "La reprise doit récupérer le résultat, pas créer une deuxième tâche.");
  assert.equal(validations, 0); assert.equal(oldUploads, 0);
  assert.deepEqual(unexpected, []); assert.deepEqual(external, []); assert.deepEqual(pageErrors, []);
  console.log("RESULTAT_REUNION_PARCOURS " + JSON.stringify({
    emptyRegistryCovered: true, guestsWithoutRegistry: true, teamSelectable: true, participantsRemovable: true, guestEnterAndButton: true,
    guestsNotSavedToRegistry: true, guestDraftRetained: true, automaticTitle: true, firefoxCapture: true,
    retainedBeforeFinalAck: true, startAfterAudioAck: true, localModeOnly: true, progressVisible: true,
    resumedAfterReload: true, documentVisibleInChosenProject: true, retryUsesSameJob: true, noAutomaticValidation: true,
    viewports: [1366, 1920, 390], apiFixturesOnly: true, modelsTested: false, microphoneTested: false,
  }));
} catch (error) {
  if (page && !page.isClosed()) await shot("echec-parcours-reunion");
  throw error;
} finally {
  releaseFinal();
  await context?.close();
  await browser?.close();
  if (child && child.exitCode === null) { const done = once(child, "exit"); child.kill("SIGTERM"); await done; }
}
