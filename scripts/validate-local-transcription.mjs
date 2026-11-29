// Recette réelle sur voix synthétique : poids publics téléchargés avant tout audio,
// puis API et inférence dans un conteneur sans réseau et sans port publié.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

const image = "vogue-marry-local:essai";
const model = "base"; // Même configuration CPU/int8 que compose.yaml.
const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), "vogue-voix-fictive-"));
const scope = "vogue-inference-fictive-" + randomUUID().slice(0, 8);
const volume = scope + "-donnees";
const preloader = scope + "-poids";
const runtime = scope + "-moteur";
const originalText = "Bonjour. Ceci est une réunion de test pour le projet fictif. Nous décidons de vérifier la sauvegarde du document. La prochaine action est de préparer une réunion mardi.";
const audioFile = path.join(fixtureRoot, "voix-entierement-synthetique.wav");
const ownedContainers = [preloader, runtime];

function command(program, args, options = {}) {
  const result = spawnSync(program, args, {
    encoding: "utf8", timeout: 180000, maxBuffer: 8 * 1024 * 1024, ...options,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr || result.stdout || program + " a échoué.");
  return (result.stdout || "").trim();
}
const docker = (args, options) => command("docker", args, options);
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");

// Le client HTTP tourne dans le même réseau loopback que l'application. Aucun
// proxy hôte ni accès réseau externe n'est nécessaire pour piloter la recette.
const client = String.raw`
import fs from "node:fs";
const input = JSON.parse(fs.readFileSync(0, "utf8"));
const headers = { Origin: "http://127.0.0.1:5173", Referer: "http://127.0.0.1:5173/", Connection: "close" };
let body;
if (input.audio) {
  body = new FormData();
  body.append("projectName", input.audio.projectName);
  body.append("meetingDirName", input.audio.meetingDirName);
  if (input.audio.index !== undefined) body.append("index", String(input.audio.index));
  body.append("audio", new Blob([Buffer.from(input.audio.bytes, "base64")], { type: "audio/wav" }), "voix-fictive.wav");
} else if (Object.hasOwn(input, "json")) {
  headers["Content-Type"] = "application/json";
  body = JSON.stringify(input.json);
}
const response = await fetch("http://127.0.0.1:5173" + input.route, {
  method: input.method || "GET", headers, body, signal: AbortSignal.timeout(input.timeout || 30000),
});
const bytes = Buffer.from(await response.arrayBuffer());
console.log(JSON.stringify({ status: response.status, body: bytes.toString("base64") }));
`;

function request(route, options = {}) {
  const raw = docker(["exec", "-i", runtime, "node", "--input-type=module", "-e", client], {
    input: JSON.stringify({ route, ...options }), timeout: (options.timeout || 30000) + 10000,
  });
  const response = JSON.parse(raw);
  return { status: response.status, bytes: Buffer.from(response.body, "base64") };
}
function json(route, options = {}, expected = [200]) {
  const response = request(route, options);
  assert.ok(expected.includes(response.status), route + " : HTTP " + response.status + " " + response.bytes.toString("utf8"));
  return JSON.parse(response.bytes.toString("utf8"));
}
const post = (route, body, expected = [200]) => json(route, { method: "POST", json: body }, expected);

async function waitForService() {
  const deadline = Date.now() + 90000;
  let lastError;
  do {
    try {
      const state = json("/api/transcription/health", { timeout: 4000 });
      if (state.localEngineReady === true) return state;
    } catch (error) { lastError = error; }
    await delay(1000);
  } while (Date.now() < deadline);
  throw new Error("Moteur de recette indisponible : " + (lastError?.message || "prérequis absents"));
}
async function startOfflineRuntime() {
  const id = docker(["run", "-d", "--pull=never", "--name", runtime,
    "--network", "none", "--cap-drop", "ALL", "--security-opt", "no-new-privileges:true",
    "--mount", "type=volume,source=" + volume + ",target=/home/node",
    "--env", "VOGUE_WHISPER_MODEL=" + model,
    "--env", "HF_HUB_OFFLINE=1", "--env", "TRANSFORMERS_OFFLINE=1",
    "--env", "HF_HUB_DISABLE_XET=1", image]);
  const inspection = JSON.parse(docker(["inspect", runtime]))[0];
  assert.equal(inspection.HostConfig.NetworkMode, "none");
  assert.deepEqual(inspection.HostConfig.PortBindings, {});
  const health = await waitForService();
  assert.equal(health.localModel, model);
  assert.equal(health.pyannoteInstalled, false);
  assert.equal(health.microphoneTested, false);
  return id;
}

try {
  command("espeak-ng", ["-v", "fr-fr", "-s", "135", "-w", audioFile, originalText]);
  const audio = fs.readFileSync(audioFile);
  assert.ok(audio.length > 10000, "La synthèse doit fournir une vraie voix WAV.");
  docker(["image", "inspect", image]);
  docker(["volume", "create", volume]);

  // Ce conteneur ne reçoit jamais le WAV : il ne fait que mettre les poids publics
  // en cache. Le volume est neuf et ne contient aucune réunion.
  docker(["run", "--rm", "--pull=never", "--name", preloader,
    "--cap-drop", "ALL", "--security-opt", "no-new-privileges:true",
    "--mount", "type=volume,source=" + volume + ",target=/home/node",
    "--env", "HF_HUB_DISABLE_XET=1",
    "--entrypoint", "/app/.venv-transcription/bin/python", image,
    "-c", "from faster_whisper import WhisperModel; WhisperModel('base', device='cpu', compute_type='int8', download_root='/home/node/.cache/vogue-marry/whisper'); print('POIDS_PUBLICS_BASE_PRETS_AVANT_AUDIO')"],
  { timeout: 600000, stdio: "inherit" });

  const firstContainer = await startOfflineRuntime();
  const name = "Projet de recette vocale fictive";
  const created = post("/api/projects", { name, description: "Voix espeak, aucune personne réelle" }, [201]);
  const meeting = post("/api/meetings/export", {
    projectName: name, meetingDate: "2026-11-29", meetingType: "recette",
    title: "Enregistrer puis transcrire puis ranger",
    participants: "Intervenant fictif Alpha", rawNotes: "Recette sur parole synthétique.",
  }, [201]);
  assert.equal(meeting.projectSlug, created.project.slug);
  const identity = { projectSlug: meeting.projectSlug, meetingDirName: meeting.meetingDirName };
  const prefix = "/api/transcription/escales/" + encodeURIComponent(identity.projectSlug) + "/" + encodeURIComponent(identity.meetingDirName);
  assert.equal(json(prefix + "/job").job, null);
  const uploaded = request("/api/meetings/audio-chunk", {
    method: "POST", audio: { projectName: name, meetingDirName: identity.meetingDirName, index: 0, bytes: audio.toString("base64") },
  });
  assert.equal(uploaded.status, 201, uploaded.bytes.toString("utf8"));
  const premature = request(prefix + "/start", { method: "POST", json: {} });
  assert.ok([400, 409].includes(premature.status), "La transcription doit attendre la finalisation de l’original.");
  assert.equal(json(prefix + "/job").job, null);
  post("/api/meetings/audio-chunks-finalize", { projectName: name, meetingDirName: identity.meetingDirName, count: 1 }, [201]);
  const audioRoute = "/api/meetings/audio?" + new URLSearchParams(identity);
  function assertOriginal() {
    const response = request(audioRoute);
    assert.equal(response.status, 200);
    assert.equal(digest(response.bytes), digest(audio), "L'audio original doit garder exactement ses octets.");
  }
  assertOriginal();

  const started = post(prefix + "/start", {}, [200, 202]);
  assert.equal(started.mode, "local");
  assert.ok(started.jobId);
  const duplicate = post(prefix + "/start", {}, [200, 202]);
  assert.equal(duplicate.jobId, started.jobId, "Deux demandes ne doivent pas lancer deux inférences.");
  assert.ok(duplicate.alreadyRunning || duplicate.cached);

  const deadline = Date.now() + 480000;
  let state;
  do {
    state = json(prefix + "/job").job;
    assert.equal(state?.jobId, started.jobId);
    if (state.state === "error") throw new Error("Inférence locale échouée : " + state.message);
    if (state.state === "done") break;
    await delay(1500);
  } while (Date.now() < deadline);
  assert.equal(state?.state, "done", "L'inférence n'a pas terminé dans le délai de recette.");
  assert.equal(state.persistedToMeeting, true);

  const result = json("/api/transcription/" + encodeURIComponent(started.jobId) + "/result");
  assert.equal(result.mode, "local");
  assert.equal(result.localModel, model);
  assert.equal(result.verification, null);
  assert.equal(result.verificationModel, null);
  assert.equal(result.persistedToMeeting, true);
  assert.equal(result.meeting.id, identity.projectSlug + "/" + identity.meetingDirName);
  assert.ok(Array.isArray(result.segments) && result.segments.length > 0);
  const recognized = result.segments.map((segment) => segment.text || "").join(" ");
  const normalized = recognized.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr");
  const keywords = ["bonjour", "reunion", "projet", "sauvegarde", "document", "action", "mardi"]
    .filter((word) => new RegExp("\\b" + word + "\\b", "u").test(normalized));
  assert.ok(keywords.length >= 3, "La vraie voix française doit produire plusieurs mots attendus : " + recognized);
  assert.ok(result.segments.every((segment) => segment.speaker !== "Intervenant fictif Alpha"),
    "La présence dans l'annuaire ne doit pas attribuer automatiquement une voix.");

  const report = post("/api/meetings/read-report", identity);
  assert.equal(report.reportType, "exporte", "Le classement ne valide pas le journal à la place de l'humain.");
  assert.ok(report.content.includes(started.jobId));
  assert.ok(report.content.includes(result.segments[0].text));
  const inbox = json("/api/inbox");
  const filed = inbox.items.find((item) => item.projectSlug === identity.projectSlug && item.meetingDirName === identity.meetingDirName);
  assert.ok(filed?.hasAudio && filed.hasTranscription && filed.hasReport);
  assert.equal(filed.hasValidatedReport, false);
  assertOriginal();

  docker(["rm", "--force", runtime]);
  const recreatedContainer = await startOfflineRuntime();
  assert.notEqual(recreatedContainer, firstContainer);
  const recovered = json(prefix + "/job").job;
  assert.equal(recovered.jobId, started.jobId);
  assert.equal(recovered.state, "done");
  const cached = post(prefix + "/start", {}, [200]);
  assert.equal(cached.jobId, started.jobId);
  assert.equal(cached.cached, true);
  assert.equal(post("/api/meetings/read-report", identity).content, report.content);
  assertOriginal();

  console.log("RESULTAT_INFERENCE_LOCALE " + JSON.stringify({
    model, device: "cpu", computeType: "int8", syntheticSpeechOnly: true,
    weightsDownloadedBeforeAudio: true, inferenceNetwork: "none", publishedPorts: 0,
    sourceFinalizedBeforeInference: true, realInference: true, segmentCount: result.segments.length, recognizedKeywords: keywords,
    audioOriginalUnchanged: true, storedInSelectedProject: true, journalRequiresHumanValidation: true,
    duplicateReused: true, jobRecoveredAfterRecreation: true, cachedAfterRecreation: true,
    pyannoteTested: false, microphoneTested: false,
  }));
} catch (error) {
  const logs = spawnSync("docker", ["logs", "--tail", "80", runtime], { encoding: "utf8", timeout: 10000 });
  if (logs.stdout || logs.stderr) console.error(logs.stdout || logs.stderr);
  throw error;
} finally {
  // Identifiants générés par cette recette uniquement ; aucun volume utilisateur.
  for (const name of ownedContainers) spawnSync("docker", ["rm", "--force", name], { encoding: "utf8", timeout: 30000 });
  spawnSync("docker", ["volume", "rm", volume], { encoding: "utf8", timeout: 30000 });
  fs.rmSync(fixtureRoot, { recursive: true, force: true });
}
