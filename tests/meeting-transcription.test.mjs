import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { loadInternalToken, INTERNAL_TOKEN_HEADER } from "../backend/lib/local-access.js";
import { transcriptionCacheKey } from "../backend/lib/transcription-cache.js";
import { finalizedMeetingSource, verifyMeetingSource } from "../backend/lib/meeting-transcription.js";

const MODEL = "modele-fictif-pipeline";
const MEETING_ID = "ile_fictive/reunion_fictive";
const AUDIO = Buffer.from("AUDIO_FICTIF_NON_DECODABLE_SANS_DONNEE_PERSONNELLE");

async function fixture(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "vogue-pipeline-fictif-"));
  const data = path.join(home, "VOGUE-MERRY-DONNEES");
  const meeting = path.join(data, "01_PROJETS", "ile_fictive", "01_escales_reunions", "reunion_fictive");
  const jobs = path.join(data, "99_TRANSCRIPTION_TESTS");
  fs.mkdirSync(meeting, { recursive: true });
  fs.writeFileSync(path.join(meeting, "donnees_escale.json"), JSON.stringify({
    projectName: "Île fictive", title: "Réunion fictive", participants: "Voix fictive", context: ""
  }));
  fs.writeFileSync(path.join(meeting, "journal_de_bord_exporte.md"), "# Notes manuelles fictives\n\nTexte à conserver.\n");
  fs.writeFileSync(path.join(meeting, "journal_de_bord_valide.md"), "SNAPSHOT_VALIDE_FICTIF_IMMUABLE");
  const token = loadInternalToken(path.join(home, ".config", "vogue-merry"));
  const reservation = http.createServer();
  await new Promise((resolve) => reservation.listen(0, "127.0.0.1", resolve));
  const port = reservation.address().port;
  await new Promise((resolve) => reservation.close(resolve));
  const base = "http://127.0.0.1:" + port + "/api/transcription";
  let child;
  const request = (suffix, options = {}) => globalThis.fetch(base + suffix, {
    ...options, headers: { ...options.headers, [INTERNAL_TOKEN_HEADER]: token }, signal: AbortSignal.timeout(5000)
  });
  const endpoint = "/escales/" + MEETING_ID;
  async function start() {
    child = spawn(process.execPath, ["backend/transcription-server-v6.js"], {
      env: { ...process.env, HOME: home, USERPROFILE: home, VOGUE_TRANSCRIPTION_PORT: String(port),
        VOGUE_WHISPER_MODEL: MODEL, VOGUE_WHISPER_DEVICE: "cpu", VOGUE_WHISPER_COMPUTE: "int8",
        HF_TOKEN: "", OPENAI_API_KEY: "" }, stdio: ["ignore", "ignore", "ignore"]
    });
    for (let attempt = 0; attempt < 120; attempt++) {
      assert.equal(child.exitCode, null, "Le moteur doit rester démarré.");
      try { if ((await request("/escales")).ok) return; } catch { /* démarrage */ }
      await delay(100);
    }
    throw new Error("Démarrage du moteur de recette impossible.");
  }
  async function stop() {
    if (!child || child.exitCode !== null || child.signalCode) return;
    const exited = new Promise((resolve) => child.once("exit", resolve));
    child.kill("SIGKILL"); await exited;
  }
  t.after(async () => {
    await stop();
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  });
  await start();
  function source() { fs.writeFileSync(path.join(meeting, "audio_original.webm"), AUDIO); }
  async function submit(body = {}) {
    const response = await request(endpoint + "/start", { method: "POST",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  }
  function seedDone(jobId = "tache_fictive_terminee") {
    source();
    const dir = path.join(jobs, jobId);
    fs.mkdirSync(dir, { recursive: true });
    const configuration = { localModel: MODEL, device: "cpu", computeType: "int8",
      diarizationModel: "pyannote/speaker-diarization-community-1", diarizationRequested: false, verificationModel: null };
    const audioHash = createHash("sha256").update(AUDIO).digest("hex");
    const result = { jobId, meeting: { id: MEETING_ID, title: "Réunion fictive" },
      participants: ["Voix fictive"], originalName: "audio_original.webm", mode: "local",
      localModel: MODEL, duration: 3, warnings: [], unresolvedSpeakers: [], persistedToMeeting: false,
      segments: [{ id: 1, start: 0, end: 2, speaker: "Intervenant fictif", text: "Texte synthétique fictif à ranger." }] };
    const status = { jobId, state: "done", createdAt: "2026-01-01T00:00:00Z", meetingId: MEETING_ID,
      progress: 100, mode: "local", resultReady: true, persistedToMeeting: false,
      cacheKey: transcriptionCacheKey({ audioHash, mode: "local", participants: ["Voix fictive"], context: "",
        meetingId: MEETING_ID, configuration }) };
    fs.writeFileSync(path.join(dir, "audio_original.webm"), AUDIO);
    fs.writeFileSync(path.join(dir, "status.json"), JSON.stringify(status));
    fs.writeFileSync(path.join(dir, "transcription.json"), JSON.stringify(result));
    return { dir, jobId, result };
  }
  return { home, meeting, jobs, base, endpoint, request, start, stop, source, submit, seedDone };
}

test("escale locale : fragments, audio vide, liens et modification de source sont refusés", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vogue-source-fictive-"));
  try {
    fs.mkdirSync(path.join(dir, "audio_chunks"));
    fs.writeFileSync(path.join(dir, "audio_chunks", "chunk_000000.part"), AUDIO);
    assert.throws(() => finalizedMeetingSource(dir), /finalisé/u);
    const original = path.join(dir, "audio_original.webm");
    fs.writeFileSync(original, "");
    assert.throws(() => finalizedMeetingSource(dir), /ne peut pas/u);
    fs.writeFileSync(original, AUDIO);
    const source = finalizedMeetingSource(dir);
    verifyMeetingSource(source);
    fs.appendFileSync(original, "CHANGEMENT_FICTIF");
    assert.throws(() => verifyMeetingSource(source), /changé/u);
    fs.writeFileSync(original, AUDIO);
    fs.linkSync(original, path.join(dir, "autre_copie_fictive"));
    assert.throws(() => finalizedMeetingSource(dir), /ne peut pas/u);
    fs.unlinkSync(path.join(dir, "autre_copie_fictive"));
    fs.writeFileSync(path.join(dir, "audio_original.ogg"), AUDIO);
    assert.throws(() => finalizedMeetingSource(dir), /finalisé/u);
    assert.deepEqual(fs.readFileSync(original), AUDIO);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("escale locale API : original finalisé, contrôle d’accès, doublons et reprise après erreur", { timeout: 60000 }, async (t) => {
  const f = await fixture(t);
  assert.deepEqual(await (await f.request(f.endpoint + "/job")).json(), { job: null });
  assert.equal((await f.submit()).status, 409);
  assert.equal((await f.submit({ mode: "high" })).status, 400);
  assert.equal((await f.request("/escales/absente/inconnue/start", { method: "POST",
    headers: { "Content-Type": "application/json" }, body: "{}" })).status, 404);
  const hostile = await f.request(f.endpoint + "/start", { method: "POST",
    headers: { Origin: "https://example.invalid", "Content-Type": "application/json" }, body: "{}" });
  assert.equal(hostile.status, 403);
  assert.equal((await globalThis.fetch(f.base + f.endpoint + "/job")).status, 403);
  f.source();
  const oldDir = path.join(f.jobs, "tache_fictive_interrompue");
  fs.mkdirSync(oldDir);
  fs.writeFileSync(path.join(oldDir, "status.json"), JSON.stringify({ jobId: "tache_fictive_interrompue",
    meetingId: MEETING_ID, mode: "local", state: "transcribing", progress: 44, createdAt: "2025-01-01T00:00:00Z" }));
  const oldBytes = fs.readFileSync(path.join(oldDir, "status.json"));
  assert.equal((await (await f.request(f.endpoint + "/job")).json()).job.interrupted, true);
  assert.deepEqual(fs.readFileSync(path.join(oldDir, "status.json")), oldBytes);
  const form = new FormData();
  form.append("meetingId", MEETING_ID);
  form.append("mode", "local");
  form.append("audio", new Blob([AUDIO], { type: "audio/webm" }), "audio_original.webm");
  const legacyUpload = async () => {
    const response = await f.request("", { method: "POST", body: form });
    return { status: response.status, body: await response.json() };
  };
  const submitted = await Promise.all([f.submit(), f.submit(), legacyUpload()]);
  assert.equal(new Set(submitted.map((item) => item.body.jobId)).size, 1);
  for (const response of submitted) {
    assert.ok([200, 202].includes(response.status));
    assert.equal(response.body.mode, "local");
    assert.notEqual(response.body.jobId, "tache_fictive_interrompue");
  }
  const jobId = submitted[0].body.jobId;
  let job;
  for (let attempt = 0; attempt < 160; attempt++) {
    job = await (await f.request("/" + jobId)).json();
    if (job.state === "error") break;
    await delay(100);
  }
  assert.equal(job.state, "error", "Le faux audio doit échouer sans prétendre lancer une inférence.");
  assert.deepEqual(fs.readFileSync(path.join(f.meeting, "audio_original.webm")), AUDIO);
  assert.deepEqual(fs.readFileSync(path.join(f.jobs, jobId, "audio_original.webm")), AUDIO);
  await f.stop(); await f.start();
  const recovered = await (await f.request(f.endpoint + "/job")).json();
  assert.equal(recovered.job.jobId, jobId);
  assert.equal(recovered.job.state, "error");
  assert.deepEqual(fs.readFileSync(path.join(f.meeting, "audio_original.webm")), AUDIO);
});

test("escale locale API : résultat terminé réintégré, snapshot validé conservé et cache sans réécriture", { timeout: 60000 }, async (t) => {
  const f = await fixture(t);
  const seeded = f.seedDone();
  const newerError = path.join(f.jobs, "tache_locale_fictive_plus_recente");
  fs.mkdirSync(newerError);
  fs.writeFileSync(path.join(newerError, "status.json"), JSON.stringify({
    jobId: "tache_locale_fictive_plus_recente", meetingId: MEETING_ID, mode: "local",
    state: "error", createdAt: "2027-01-01T00:00:00Z"
  }));
  const high = path.join(f.jobs, "tache_high_fictive_plus_recente");
  fs.mkdirSync(high);
  fs.writeFileSync(path.join(high, "status.json"), JSON.stringify({
    jobId: "tache_high_fictive_plus_recente", meetingId: MEETING_ID, mode: "high",
    state: "done", createdAt: "2028-01-01T00:00:00Z"
  }));
  assert.equal((await (await f.request(f.endpoint + "/job")).json()).job.jobId, "tache_locale_fictive_plus_recente");
  const validated = fs.readFileSync(path.join(f.meeting, "journal_de_bord_valide.md"));
  const repaired = await f.submit();
  assert.equal(repaired.status, 200);
  assert.equal(repaired.body.jobId, seeded.jobId);
  assert.equal(repaired.body.cached, true);
  const latest = await (await f.request(f.endpoint + "/job")).json();
  assert.equal(latest.job.persistedToMeeting, true);
  assert.equal(latest.job.resultReady, true);
  const result = await (await f.request("/" + seeded.jobId + "/result")).json();
  assert.equal(result.persistedToMeeting, true);
  const stored = JSON.parse(fs.readFileSync(path.join(f.meeting, "transcription_v6.json"), "utf8"));
  assert.equal(stored.persistedToMeeting, true);
  const journal = fs.readFileSync(path.join(f.meeting, "journal_de_bord_exporte.md"), "utf8");
  assert.match(journal, /Notes manuelles fictives/u);
  assert.match(journal, /Texte synthétique fictif à ranger/u);
  assert.deepEqual(fs.readFileSync(path.join(f.meeting, "journal_de_bord_valide.md")), validated);
  assert.deepEqual(fs.readFileSync(path.join(f.meeting, "audio_original.webm")), AUDIO);
  const previousResult = fs.readFileSync(path.join(seeded.dir, "transcription.json"));
  const previousStatus = fs.readFileSync(path.join(seeded.dir, "status.json"));
  const versions = fs.readdirSync(path.join(seeded.dir, "99_versions"));
  assert.equal((await f.submit()).body.jobId, seeded.jobId);
  assert.deepEqual(fs.readFileSync(path.join(seeded.dir, "transcription.json")), previousResult);
  assert.deepEqual(fs.readFileSync(path.join(seeded.dir, "status.json")), previousStatus);
  assert.deepEqual(fs.readdirSync(path.join(seeded.dir, "99_versions")), versions);
  await f.stop(); await f.start();
  assert.equal((await (await f.request(f.endpoint + "/job")).json()).job.persistedToMeeting, true);
});

test("escale locale API : rangement refusé visible, erreur sans chemin privé et reprise possible", { timeout: 60000 }, async (t) => {
  const f = await fixture(t);
  const seeded = f.seedDone();
  const journal = path.join(f.meeting, "journal_de_bord_exporte.md");
  fs.unlinkSync(journal); fs.mkdirSync(journal);
  const refused = await f.submit();
  assert.equal(refused.status, 500);
  assert.equal(JSON.stringify(refused.body).includes(f.home), false);
  assert.equal((await (await f.request(f.endpoint + "/job")).json()).job.persistedToMeeting, false);
  assert.deepEqual(fs.readFileSync(path.join(f.meeting, "audio_original.webm")), AUDIO);
  assert.deepEqual(fs.readFileSync(path.join(seeded.dir, "audio_original.webm")), AUDIO);
  fs.rmdirSync(journal);
  const retried = await f.submit();
  assert.equal(retried.body.jobId, seeded.jobId);
  assert.equal(retried.body.cached, true);
  assert.match(fs.readFileSync(journal, "utf8"), /Texte synthétique fictif à ranger/u);
  assert.equal((await (await f.request(f.endpoint + "/job")).json()).job.persistedToMeeting, true);
});
