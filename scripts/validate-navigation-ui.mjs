/* global document, innerWidth, getComputedStyle */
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
    else if (pathname === "/api/documents") body = { documents: [], pendingCount: 0 };
    else if (pathname === "/api/search") body = { results: [] };
    else if (pathname === "/api/transcription/escales") body = { escales: [] };
    await route.fulfill({ status, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "http://127.0.0.1:5173", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Allow-Methods": "GET,POST,OPTIONS" }, body: JSON.stringify(body) });
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("http://127.0.0.1:5173", { waitUntil: "domcontentloaded" });
  return { context, page };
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
  assert.deepEqual(errors, []);
  console.log("RESULTAT_NAVIGATION " + JSON.stringify({ sidebarPersistent: true, needsAccessible: true, toolsWork: true, dailyNavigation: true, projectCreation: true, mindmap: true, viewports: [1366,1920,390], pageErrors: 0, fixtureOnly: true }));
  await after.context.close();
} catch (error) {
  if (currentPage && !currentPage.isClosed()) await shot(currentPage, "echec");
  throw error;
} finally {
  await browser.close(); await stop();
}
