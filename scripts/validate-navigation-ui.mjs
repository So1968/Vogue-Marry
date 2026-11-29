/* global document, innerWidth, getComputedStyle, window */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { firefox } from "playwright";

const candidate = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const baseline = path.resolve(process.argv[2]);
const output = path.join(candidate, "work/navigation-ui");
fs.mkdirSync(output, { recursive: true });
const errors = [];
const documents = [];
const externalRequests = [];
const projects = [{ slug: "projet-fictif-alpha", name: "Projet fictif Alpha", description: "Contexte exclusivement fictif", createdAt: "2026-01-01T00:00:00Z" }];
let child;
async function serve(root) {
  const program = 'import { preview } from ' + JSON.stringify(pathToFileURL(path.join(root, "node_modules/vite/dist/node/index.js")).href) +
    '; const server = await preview({ root: ' + JSON.stringify(root) + ', preview: { host: "127.0.0.1", port: 5173, strictPort: true } }); if (!server.httpServer.listening) throw new Error("Écoute absente"); console.log("__VOGUE_PREVIEW_READY__");';
  child = spawn(process.execPath, ["--input-type=module", "-e", program], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
  await new Promise((resolve, reject) => {
    let log = "";
    const timeout = setTimeout(() => reject(new Error("Vite n’a pas confirmé son écoute : " + log.slice(-4000))), 15000);
    child.stdout.on("data", (bytes) => { log += String(bytes); if (log.includes("__VOGUE_PREVIEW_READY__")) { clearTimeout(timeout); resolve(); } });
    child.stderr.on("data", (bytes) => { log += String(bytes); });
    child.once("exit", () => { clearTimeout(timeout); reject(new Error("Vite arrêté avant écoute : " + log.slice(-4000))); });
  });
}
async function stop() {
  if (!child || child.exitCode !== null) return;
  const done = once(child, "exit");
  child.kill("SIGTERM"); await done; child = null;
}
function emitImage(name, buffer) {
  console.log("NAV_IMAGE_BEGIN|" + name);
  for (const chunk of buffer.toString("base64").match(/.{1,4000}/gu) || []) console.log("NAV_IMAGE_DATA|" + name + "|" + chunk);
  console.log("NAV_IMAGE_END|" + name);
}
async function shot(page, name) {
  const bytes = await page.screenshot({ type: "jpeg", quality: 60, path: path.join(output, name + ".jpg") });
  emitImage(name, bytes);
}
async function prepare(browser) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await context.route("https://example.invalid/**", (route) => { externalRequests.push(route.request().url()); return route.abort(); });
  await context.route("http://127.0.0.1:8010/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const pathname = url.pathname;
    let body = {};
    let status = 200;
    if (pathname === "/api/projects" && request.method() === "POST") {
      const data = request.postDataJSON();
      const project = { slug: "projet-fictif-beta", name: data.name, description: data.description };
      projects.push(project); body = { project }; status = 201;
    } else if (pathname === "/api/projects") body = { projects };
    else if (pathname === "/api/inbox") body = { items: [] };
    else if (pathname.startsWith("/api/knowledge/")) body = { items: [], pendingCount: 0 };
    else if (pathname.startsWith("/api/log-pose")) body = { logPose: { position: "Contexte fictif", whatToRemember: "Préserver les sources", nextDirection: "Préparer une escale", priorityActions: [], priorityNeeds: [], openQuestions: [], documentsToFind: [], pendingReview: { total: 0 } } };
    else if (pathname === "/api/health") body = { status: "ok", service: "vogue-marry-local-backend" };
    else if (pathname === "/api/transcription/health") body = { status: "ok", service: "vogue-marry-transcription", localEngineReady: true, highPrecisionReady: false };
    else if (pathname === "/api/documents") body = { documents, pendingCount: documents.filter((item) => item.reviewStatus === "à valider").length };
    else if (pathname === "/api/water-seven/deposit") { documents.push({ id: "document-fictif", fileName: "note_fictive.txt", source: "Water Seven", category: "Note", size: "12 o", reviewStatus: "à valider", relativePath: "entree-fictive/note.txt" }); body = { ok: true }; status = 201; }
    else if (pathname === "/api/documents/validate") { const value = request.postDataJSON(); Object.assign(documents[0], { reviewStatus: "validé", projectSlug: value.projectSlug, projectName: "Projet fictif Alpha" }); body = { ok: true }; }
    else if (pathname === "/api/search") body = { results: projects.map((item) => ({ projectSlug: item.slug, relativePath: "journal_de_bord_exporte.md", fileName: "journal_de_bord_exporte.md", snippet: "Compte rendu fictif" })) };
    else if (pathname === "/api/search/read") body = { relativePath: "journal_de_bord_exporte.md", fileName: "journal_de_bord_exporte.md", content: "# Compte rendu fictif " + url.searchParams.get("projectSlug") + "\n\n- Une action fictive\n- Une question\n\n![Image distante](https://example.invalid/pixel)\n<img src='https://example.invalid/private-pixel'>\n<script>texte fictif</script>" };
    else if (pathname === "/api/transcription/escales") body = { escales: [] };
    await route.fulfill({ status, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "http://127.0.0.1:5173", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Allow-Methods": "GET,POST,OPTIONS" }, body: JSON.stringify(body) });
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("http://127.0.0.1:5173", { waitUntil: "domcontentloaded" });
  return { context, page };
}

async function validateJournalWorkflow(browser) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  const projectSlug = "projet-fictif-alpha";
  const entries = [
    { projectSlug, projectName: "Projet fictif Alpha", meetingDirName: "journal_manuel_fictif", title: "Journal manuel fictif", hasAudio: false },
    { projectSlug, projectName: "Projet fictif Alpha", meetingDirName: "audio_fictif_a", title: "Escale audio fictive A", hasAudio: true },
    { projectSlug, projectName: "Projet fictif Alpha", meetingDirName: "audio_fictif_b", title: "Escale audio fictive B", hasAudio: true },
  ].map((item) => ({ ...item, date: "2026-01-01", meetingType: "réunion", status: "À relire", hasReport: true, hasTranscription: false, hasValidatedReport: false, markers: [] }));
  const idOf = (item) => item.projectSlug + "/" + item.meetingDirName;
  const reports = new Map(entries.map((item) => [idOf(item), "# Journal fictif\n\nUne note fictive à relire."]));
  const saved = [], validated = [], oldJobs = [], transcriptionCalls = [];
  let releaseValidation, validationStarted, releaseSave, saveStarted;
  const validationGate = new Promise((resolve) => { releaseValidation = resolve; });
  const validationRequest = new Promise((resolve) => { validationStarted = resolve; });
  const saveGate = new Promise((resolve) => { releaseSave = resolve; });
  const saveRequest = new Promise((resolve) => { saveStarted = resolve; });
  const audio = Buffer.alloc(3244);
  audio.write("RIFF"); audio.writeUInt32LE(audio.length - 8, 4); audio.write("WAVEfmt ", 8);
  audio.writeUInt32LE(16, 16); audio.writeUInt16LE(1, 20); audio.writeUInt16LE(1, 22);
  audio.writeUInt32LE(16000, 24); audio.writeUInt32LE(32000, 28); audio.writeUInt16LE(2, 32); audio.writeUInt16LE(16, 34);
  audio.write("data", 36); audio.writeUInt32LE(3200, 40);
  let releaseSlow, slowStarted, slowCompleted, slowAborted = false;
  const slowGate = new Promise((resolve) => { releaseSlow = resolve; });
  const slowRequestStarted = new Promise((resolve) => { slowStarted = resolve; });
  const slowRequestCompleted = new Promise((resolve) => { slowCompleted = resolve; });
  async function bounded(promise, label) {
    let timer;
    try {
      return await Promise.race([promise, new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("Délai dépassé : " + label)), 15000);
      })]);
    } finally { clearTimeout(timer); }
  }
  const slowPath = "/api/transcription/escales/" + projectSlug + "/audio_fictif_b/audio";
  page.on("requestfailed", (request) => { if (new URL(request.url()).pathname === slowPath) slowAborted = true; });
  const cors = { "Access-Control-Allow-Origin": "http://127.0.0.1:5173", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Allow-Methods": "GET,POST,OPTIONS" };
  await context.addInitScript(() => {
    window.localStorage.setItem("vogue-marry:last-transcription-job", "ancien_job_fictif");
  });
  await context.route("http://127.0.0.1:8010/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const pathname = url.pathname;
    let body, status = 200;
    if (request.method() === "OPTIONS") {
      return route.fulfill({ status: 200, headers: cors, body: "" });
    }
    if (pathname === slowPath) {
      slowStarted();
      await slowGate;
      try { await route.fulfill({ status: 200, headers: cors, contentType: "audio/wav", body: audio }); }
      catch (error) { if (!slowAborted) throw error; }
      finally { slowCompleted(); }
      return;
    }
    if (pathname.startsWith("/api/meetings/audio") || pathname === "/api/transcription/escales/" + projectSlug + "/audio_fictif_a/audio") {
      return route.fulfill({ status: 200, headers: cors, contentType: "audio/wav", body: audio });
    }
    if (pathname === "/api/projects") body = { projects: [{ slug: projectSlug, name: "Projet fictif Alpha", description: "Contexte fictif" }] };
    else if (pathname === "/api/inbox") body = { items: entries };
    else if (pathname === "/api/crew") body = { members: [{ name: "Membre fictif Alpha", role: "Fonction fictive" }, { name: "Membre fictif Beta", role: "" }], revision: "revision-fictive" };
    else if (pathname.startsWith("/api/knowledge/")) body = { items: [], pendingCount: 0 };
    else if (pathname.startsWith("/api/log-pose")) body = { logPose: { position: "Contexte fictif", whatToRemember: "Conserver la source", priorityActions: [], priorityNeeds: [], openQuestions: [], documentsToFind: [], pendingReview: { total: 0 } } };
    else if (pathname === "/api/meetings/read-report") {
      const data = request.postDataJSON(), id = idOf(data);
      body = { content: reports.get(id), reportType: validated.includes(id) ? "valide" : "exporte" };
    } else if (pathname === "/api/meetings/save-report") {
      const data = request.postDataJSON(), id = idOf(data);
      saveStarted(); await saveGate;
      reports.set(id, data.content); saved.push(id); body = { status: "ok" };
    } else if (pathname === "/api/meetings/validate") {
      const id = idOf(request.postDataJSON());
      validationStarted(); await validationGate;
      validated.push(id); entries.find((item) => idOf(item) === id).hasValidatedReport = true;
      body = { status: "ok" };
    } else if (pathname === "/api/transcription/health") body = { status: "ok", service: "vogue-marry-transcription", localEngineReady: true, localModel: "modele_fictif", highPrecisionReady: false, pyannoteInstalled: false, localDiarizationReady: false, huggingFaceConfigured: false };
    else if (/^\/api\/transcription\/escales\/[^/]+\/[^/]+\/job$/u.test(pathname)) body = { job: null };
    else if (pathname === "/api/transcription/escales") body = { escales: entries.filter((item) => item.hasAudio).map((item) => ({ ...item, id: idOf(item), participants: ["Voix fictive"], audioFileName: item.meetingDirName + ".wav" })) };
    else if (pathname.startsWith("/api/transcription/ancien_job_fictif")) {
      oldJobs.push(pathname);
      body = pathname.endsWith("/result") ? { jobId: "ancien_job_fictif", mode: "local", segments: [{ sourceSpeaker: "SPEAKER_00", speaker: "Voix fictive", text: "ANCIEN_RESULTAT_FICTIF", start: 0 }], participants: ["Voix fictive"], unresolvedSpeakers: [], detectedSpeakerCount: 1 } : { state: "done", jobId: "ancien_job_fictif" };
    } else if (pathname === "/api/transcription" && request.method() === "POST") {
      transcriptionCalls.push(pathname); status = 400; body = { error: "La recette ne lance aucune inférence." };
    } else { status = 404; body = { error: "Route fictive non prévue" }; }
    await route.fulfill({ status, headers: cors, contentType: "application/json", body: JSON.stringify(body) });
  });
  try {
    await page.goto("http://127.0.0.1:5173", { waitUntil: "domcontentloaded" });
    await page.getByLabel("Aller à une rubrique").selectOption("escales");
    const crew = page.getByRole("region", { name: "Équipe et invités", exact: true });
    await crew.getByLabel("Ajouter un intervenant", { exact: true }).waitFor();
    await crew.getByLabel("Ajouter un intervenant", { exact: true }).selectOption("Membre fictif Alpha");
    await crew.getByRole("button", { name: "Retirer Membre fictif Alpha", exact: true }).waitFor();
    // Vérifier le contraste réellement calculé, y compris aux deux extrémités
    // du dégradé papier, pour éviter de réintroduire une encre prévue pour fond sombre.
    const contrastChecks = await page.locator(".meetings-view .data-toolbar h3, .meetings-view .data-toolbar p, .meeting-setup > div > .data-kicker").evaluateAll((elements) => {
      function rgba(value) {
        const channels = value.match(/[\d.]+/gu)?.map(Number);
        return channels?.length >= 3 ? { rgb: channels.slice(0, 3), alpha: channels[3] ?? 1 } : null;
      }
      function luminance(rgb) {
        const linear = rgb.map((channel) => {
          const value = channel / 255;
          return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        });
        return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
      }
      return elements.map((element) => {
        const foreground = rgba(getComputedStyle(element).color);
        let backgrounds = [];
        for (let surface = element; surface; surface = surface.parentElement) {
          const style = getComputedStyle(surface);
          if (style.backgroundImage !== "none") {
            backgrounds = (style.backgroundImage.match(/rgba?\([^)]*\)/gu) || []).map(rgba).filter((color) => color?.alpha === 1);
            if (!backgrounds.length) throw new Error("Fond de lecture non vérifiable.");
            break;
          }
          const color = rgba(style.backgroundColor);
          if (color?.alpha === 1) { backgrounds = [color]; break; }
        }
        if (!foreground || foreground.alpha !== 1 || !backgrounds.length) throw new Error("Couleurs de lecture non vérifiables.");
        const front = luminance(foreground.rgb);
        const ratio = Math.min(...backgrounds.map((background) => {
          const back = luminance(background.rgb);
          return (Math.max(front, back) + 0.05) / (Math.min(front, back) + 0.05);
        }));
        return { text: element.textContent.trim(), ratio };
      });
    });
    assert.equal(contrastChecks.length, 4);
    for (const check of contrastChecks) assert.ok(check.ratio >= 4.5, "Contraste insuffisant : " + check.text + " (" + check.ratio.toFixed(2) + ":1)");
    console.log("RESULTAT_CONTRASTE_ESCALES " + JSON.stringify(contrastChecks.map((check) => ({ ...check, ratio: Number(check.ratio.toFixed(2)) }))));
    await crew.scrollIntoViewIfNeeded();
    await shot(page, "preparation-equipe-fictive");
    const manual = page.locator(".meeting-card").filter({ has: page.getByRole("heading", { name: "Journal manuel fictif", exact: true }) });
    assert.equal(await manual.getByRole("button", { name: /^Valider(?: le journal)?$/u }).count(), 0);
    await manual.getByRole("button", { name: "Lire le journal", exact: true }).click();
    await manual.getByRole("button", { name: "Corriger le journal", exact: true }).click();
    await manual.getByLabel("Journal de bord modifiable").waitFor();
    assert.equal(await manual.getByRole("button", { name: "Valider le journal", exact: true }).isEnabled(), true);
    await manual.getByRole("button", { name: "Valider le journal", exact: true }).click();
    await bounded(validationRequest, "validation différée du journal");
    assert.equal(await manual.getByLabel("Journal de bord modifiable").isDisabled(), true);
    assert.equal(await manual.getByRole("button", { name: "Validation…", exact: true }).isDisabled(), true);
    releaseValidation();
    await manual.getByText("Journal validé dans la mémoire locale.", { exact: true }).waitFor();
    assert.deepEqual(validated, [idOf(entries[0])]);

    const linked = page.locator(".meeting-card").filter({ has: page.getByRole("heading", { name: "Escale audio fictive A", exact: true }) });
    await linked.getByRole("button", { name: "Lire le journal", exact: true }).click();
    await linked.getByRole("button", { name: "Corriger le journal", exact: true }).click();
    await linked.getByLabel("Journal de bord modifiable").fill("# Journal corrigé fictif\n\nDécision fictive relue.");
    assert.equal(await linked.getByRole("link", { name: "Ouvrir les outils de transcription", exact: true }).count(), 0);
    await linked.getByRole("button", { name: "Enregistrer les corrections", exact: true }).click();
    await bounded(saveRequest, "sauvegarde différée du journal");
    assert.equal(await linked.getByLabel("Journal de bord modifiable").isDisabled(), true);
    assert.equal(await linked.getByRole("link", { name: "Ouvrir les outils de transcription", exact: true }).count(), 0);
    assert.equal(await linked.getByRole("button", { name: "Valider le journal", exact: true }).isDisabled(), true);
    releaseSave();
    await linked.getByText("Corrections enregistrées dans la version de travail.", { exact: true }).waitFor();
    assert.deepEqual(saved, [idOf(entries[1])]);
    const link = linked.getByRole("link", { name: "Ouvrir les outils de transcription", exact: true });
    const href = await link.getAttribute("href");
    assert.equal(new URL(href, page.url()).searchParams.get("meeting"), idOf(entries[1]));
    await link.click();
    await page.waitForURL(/\/transcription\?meeting=/u, { waitUntil: "domcontentloaded" });
    await page.locator(".transcription-filemeta strong").filter({ hasText: "audio_fictif_a.wav" }).waitFor();
    assert.equal(await page.locator(".transcription-context select").inputValue(), idOf(entries[1]));
    assert.deepEqual(oldJobs, []);
    assert.equal(await page.getByText("ANCIEN_RESULTAT_FICTIF", { exact: true }).count(), 0);
    await page.getByText("Sans attribution automatique : voix à confirmer.", { exact: false }).first().waitFor();
    await shot(page, "transcription-escale-fictive");

    await page.goto("http://127.0.0.1:5173/transcription?" + new URLSearchParams({ meeting: idOf(entries[2]) }), { waitUntil: "domcontentloaded" });
    await bounded(slowRequestStarted, "préchargement audio fictif");
    const aborted = page.waitForEvent("requestfailed", { predicate: (request) => new URL(request.url()).pathname === slowPath });
    await page.locator(".transcription-file input").setInputFiles({ name: "audio_manuel_fictif.wav", mimeType: "audio/wav", buffer: audio });
    await aborted;
    releaseSlow();
    await bounded(slowRequestCompleted, "annulation du préchargement");
    assert.equal(slowAborted, true);
    assert.equal(await page.locator(".transcription-filemeta strong").textContent(), "audio_manuel_fictif.wav");
    assert.deepEqual(oldJobs, []);
    assert.deepEqual(transcriptionCalls, []);
    assert.deepEqual(errors, []);
    console.log("RESULTAT_PARCOURS_JOURNAL " + JSON.stringify({ manualJournalValidatable: true, meetingTextContrast: true, closedJournalCannotValidate: true, journalFrozenDuringWrites: true, unsavedDraftPreserved: true, targetMeetingSelected: true, originalAudioPreloaded: true, oldJobNotPresented: true, manualAudioCancelsPreload: true, crewFictive: true, modelsTested: false, microphoneTested: false }));
  } catch (error) {
    await shot(page, "echec-parcours-journal");
    throw error;
  } finally {
    releaseSlow(); releaseValidation(); releaseSave();
    await context.close();
  }
}

const browser = await firefox.launch({ headless: true });
let currentPage;
try {
  await serve(baseline);
  const before = await prepare(browser); currentPage = before.page;
  await before.page.locator(".island-node").first().waitFor();
  await shot(before.page, "avant-pont");
  await before.page.locator(".side-nav button").filter({ hasText: "Vos projets" }).click();
  await before.page.locator(".project-open-button").first().click();
  await before.page.locator(".mind-map-shell").waitFor();
  await shot(before.page, "avant-ile");
  await before.context.close(); await stop();

  await serve(candidate);
  const after = await prepare(browser); currentPage = after.page;
  const page = after.page;
  await page.locator(".island-map-link").first().waitFor();
  await page.getByRole("button", { name: "Masquer le menu", exact: true }).click();
  assert.equal(await page.locator(".sidebar").count(), 0);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Afficher le menu", exact: true }).waitFor();
  await page.locator(".island-map-link").first().waitFor();
  assert.notEqual(await page.locator(".sea-map-canvas").evaluate((element) => getComputedStyle(element).backgroundImage), "none", "Le fond de carte doit être chargé");
  await shot(page, "apres-pont");
  const positions = await page.evaluate(() => {
    const map = document.querySelector(".framed-sea-map").getBoundingClientRect();
    const priorities = document.querySelector(".priorities-board").getBoundingClientRect();
    const pont = document.querySelector(".pont-view").getBoundingClientRect();
    return { mapBottom: map.bottom, priorityTop: priorities.top, centre: (map.left + map.right) / 2, parentCentre: (pont.left + pont.right) / 2 };
  });
  assert.ok(positions.mapBottom <= positions.priorityTop);
  assert.ok(Math.abs(positions.centre - positions.parentCentre) <= 10);
  const selector = page.getByLabel("Aller à une rubrique");
  for (const [id, title] of [
    ["besoins", "Besoins du projet"], ["journal", "Journal de bord"], ["manoeuvres", "Manœuvres"],
    ["caps", "Caps validés"], ["coffre", "Coffre"], ["longuevue", "Longue-vue"],
    ["reglages", "Paramètres"], ["aide", "Prendre en main Vogue Marry"],
  ]) {
    await selector.selectOption(id);
    await page.getByRole("heading", { name: title, exact: true, level: 2 }).waitFor();
  }
  await selector.selectOption("reglages");
  await page.getByRole("button", { name: "Vérifier les services" }).click();
  await page.getByRole("status").filter({ hasText: "Services accessibles" }).waitFor();
  await page.getByRole("button", { name: "Notifications", exact: true }).click();
  await page.getByRole("heading", { name: "La Vigie", exact: true, level: 2 }).waitFor();
  await page.getByRole("button", { name: "Afficher le menu", exact: true }).click();
  await page.getByRole("button", { name: "Aide", exact: true }).click();
  await page.getByRole("heading", { name: "Prendre en main Vogue Marry", exact: true, level: 2 }).waitFor();
  await selector.selectOption("pont");
  await page.getByRole("button", { name: /^Suivant/ }).click();
  await page.getByRole("heading", { name: "Mes îles", exact: true, level: 2 }).waitFor();
  await page.getByRole("button", { name: /^Précédent/ }).click();
  await page.getByRole("heading", { name: "Pont du navire", exact: true, level: 2 }).waitFor();
  await selector.selectOption("iles");
  await page.getByRole("heading", { name: "Commencer une mémoire projet", exact: true }).waitFor();
  await page.getByLabel("Nom du projet", { exact: true }).fill("Projet fictif Beta");
  await page.getByRole("button", { name: "Créer l’île", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Projet fictif Beta" }).waitFor();
  await page.getByRole("button", { name: "Ouvrir l’île créée", exact: true }).click();
  await page.getByRole("region", { name: "Carte mentale du projet", exact: true }).waitFor();
  await page.getByRole("button", { name: "Masquer le menu", exact: true }).click();
  await page.locator(".island-mindmap-center").filter({ hasText: "Projet fictif Beta" }).waitFor();
  await shot(page, "apres-ile");
  for (const width of [1366, 1920, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 1920 ? 1080 : 768 });
    const geometry = await page.evaluate(() => {
      const boxes = [...document.querySelectorAll(".island-mindmap-center, .island-mindmap-branch")].map((element) => {
        const r = element.getBoundingClientRect(); return { x: r.x, y: r.y, right: r.right, bottom: r.bottom };
      });
      return { overflow: document.documentElement.scrollWidth > innerWidth + 1, boxes };
    });
    assert.equal(geometry.overflow, false, "Débordement horizontal à " + width);
    for (let a = 0; a < geometry.boxes.length; a++) for (let b = a + 1; b < geometry.boxes.length; b++) {
      const first = geometry.boxes[a], second = geometry.boxes[b];
      assert.equal(first.x < second.right && first.right > second.x && first.y < second.bottom && first.bottom > second.y, false, "Chevauchement à " + width);
    }
  }
  await selector.selectOption("coffre");
  await page.getByLabel("Filtrer par île", { exact: true }).selectOption("projet-fictif-alpha");
  await page.locator('input[type="file"]').setInputFiles({ name: "note_fictive.txt", mimeType: "text/plain", buffer: Buffer.from("Note fictive") });
  await page.getByRole("status").filter({ hasText: "À classer" }).waitFor();
  const pending = page.getByRole("region", { name: "Documents à classer", exact: true });
  await pending.locator(".document-card").first().waitFor();
  assert.equal(await pending.locator(".document-card").count(), 1);
  await pending.getByRole("button", { name: "Valider le classement", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "maintenant rangé" }).waitFor();
  await page.getByRole("region", { name: "Documents classés dans le Coffre", exact: true }).locator(".document-card").first().waitFor();
  await pending.locator(".document-card").waitFor({ state: "detached" });
  assert.equal(await pending.locator(".document-card").count(), 0);
  assert.equal(await page.getByRole("region", { name: "Documents classés dans le Coffre", exact: true }).locator(".document-card").count(), 1);
  await selector.selectOption("longuevue");
  await page.getByLabel("Mot ou expression").fill("fictif");
  await page.getByRole("button", { name: "Chercher", exact: true }).click();
  await page.locator(".search-result").nth(1).waitFor();
  await page.locator(".search-result").nth(0).getByRole("button", { name: "Lire le document", exact: true }).click();
  await page.locator(".readable-source").getByRole("heading", { name: /projet-fictif-alpha/ }).waitFor();
  await page.locator(".search-result").nth(1).getByRole("button", { name: "Lire le document", exact: true }).click();
  await page.locator(".readable-source").getByRole("heading", { name: /projet-fictif-beta/ }).waitFor();
  assert.equal(await page.locator(".readable-source").count(), 1);
  assert.equal(await page.locator(".readable-source img, .readable-source iframe, .readable-source script").count(), 0);
  assert.deepEqual(externalRequests, []);
  assert.deepEqual(errors, []);
  console.log("RESULTAT_NAVIGATION " + JSON.stringify({ sidebarPersistent: true, needsAccessible: true, toolsWork: true, dailyNavigation: true, projectCreation: true, mindmap: true, pendingDocumentsVisible: true, humanClassification: true, readableMarkdown: true, noExternalImages: true, sourceProjectScoped: true, viewports: [1366,1920,390], pageErrors: 0, fixtureOnly: true }));
  await after.context.close();
  await validateJournalWorkflow(browser);
} catch (error) {
  if (currentPage && !currentPage.isClosed()) await shot(currentPage, "echec");
  throw error;
} finally {
  await browser.close(); await stop();
}
