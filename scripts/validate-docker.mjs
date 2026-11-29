import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID, createHash } from "node:crypto";
import http from "node:http";

const project = "vogue-docker-test-" + randomUUID().slice(0, 8);
const composeArgs = ["compose", "-p", project];
function docker(args) {
  const result = spawnSync("docker", args, { encoding: "utf8", timeout: 180000, maxBuffer: 4 * 1024 * 1024 });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return result.stdout.trim();
}
const compose = (...args) => docker([...composeArgs, ...args]);
// Le serveur est détruit/recréé pendant le test : ne pas réutiliser ses anciennes sockets.
const headers = { Origin: "http://localhost:5173", Referer: "http://localhost:5173/", Connection: "close" };
const request = (route, options = {}) => fetch("http://127.0.0.1:5173" + route, {
  ...options, headers: { ...headers, ...options.headers }, signal: AbortSignal.timeout(30000),
});
async function post(route, body, status = 201) {
  const response = await request(route, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  assert.equal(response.status, status, await response.clone().text());
  return response.json();
}
// Utiliser HTTP brut : fetch peut remplacer Host et fausser le contrôle.
function statusWithHeaders(extra) {
  return new Promise((resolve, reject) => {
    const req = http.get("http://127.0.0.1:5173/api/health", {
      headers: { ...headers, ...extra },
    }, (res) => {
      res.resume();
      res.on("end", () => resolve(res.statusCode));
      res.on("error", reject);
    });
    req.setTimeout(30000, () => req.destroy(new Error("Délai HTTP dépassé")));
    req.on("error", reject);
  });
}
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
function syntheticWav() {
  const data = Buffer.alloc(44 + 3200);
  data.write("RIFF"); data.writeUInt32LE(data.length - 8, 4); data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22);
  data.writeUInt32LE(16000, 24); data.writeUInt32LE(32000, 28);
  data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34);
  data.write("data", 36); data.writeUInt32LE(3200, 40);
  return data;
}
try {
  compose("up", "-d", "--no-build", "--wait", "--wait-timeout", "120");
  const id = compose("ps", "-q", "vogue-marry");
  assert.match(id, /^[a-f0-9]+$/u);
  const container = JSON.parse(docker(["inspect", id]))[0];
  assert.notEqual(container.Config.User, "root");
  assert.notEqual(container.Config.User, "");
  assert.deepEqual(container.HostConfig.PortBindings, {
    "5173/tcp": [{ HostIp: "127.0.0.1", HostPort: "5173" }],
  });
  assert.equal(docker(["exec", id, "node", "-e",
    'fetch("http://127.0.0.1:8011/api/transcription/health").then(r=>console.log(r.status))']), "403");

  const health = await request("/api/health");
  assert.equal(health.status, 200);
  assert.equal((await health.json()).service, "vogue-marry-local-backend");
  const engine = await (await request("/api/transcription/health")).json();
  assert.equal(engine.service, "vogue-marry-transcription");
  assert.equal(engine.localEngineReady, true);
  assert.equal(engine.modelsTested, false);
  assert.equal(engine.microphoneTested, false);
  assert.equal(engine.pyannoteInstalled, false);
  const page = await request("/");
  const html = await page.text();
  assert.equal(page.status, 200);
  assert.match(html, /<div id="root"><\/div>/u);
  const asset = html.match(/src="([^"]+\.js)"/u)?.[1];
  assert.ok(asset);
  const js = await (await request(asset)).text();
  assert.ok(js.length > 1000);
  assert.equal(js.includes("http://127.0.0.1:8010"), false, "Le build doit utiliser la même origine");
  for (const route of ["/backend/server.js", "/.config/vogue-merry/internal_api_token"]) {
    const response = await request(route);
    assert.equal(await response.text(), html, "Seul le frontend public doit être servi");
  }
  assert.equal(await statusWithHeaders({ Host: "evil.invalid:5173" }), 403);
  assert.equal(await statusWithHeaders({ Origin: "https://evil.invalid" }), 403);
  assert.equal(await statusWithHeaders({ "Sec-Fetch-Site": "cross-site" }), 403);

  const name = "Recette Docker fictive";
  const created = await post("/api/projects", { name, description: "Donnees synthetiques uniquement" });
  const meeting = await post("/api/meetings/export", {
    projectName: name, meetingDate: "2026-11-29", meetingType: "recette",
    title: "Audio synthetique", participants: "Voix fictive", rawNotes: "Test local fictif",
  });
  const audio = syntheticWav();
  const upload = async (bytes) => {
    const form = new FormData();
    form.append("projectName", name);
    form.append("meetingDirName", meeting.meetingDirName);
    form.append("audio", new Blob([bytes], { type: "audio/wav" }), "fixture.wav");
    return request("/api/meetings/export-audio", { method: "POST", body: form });
  };
  assert.equal((await upload(audio)).status, 201);
  const audioRoute = "/api/meetings/audio?" + new URLSearchParams({
    projectSlug: meeting.projectSlug, meetingDirName: meeting.meetingDirName,
  });
  const readAudio = async () => {
    const response = await request(audioRoute);
    assert.equal(response.status, 200);
    assert.equal(hash(Buffer.from(await response.arrayBuffer())), hash(audio));
  };
  await readAudio();
  const ranged = await request(audioRoute, { headers: { Range: "bytes=0-15" } });
  assert.equal(ranged.status, 206);
  assert.equal(ranged.headers.get("content-range"), "bytes 0-15/" + audio.length);
  assert.deepEqual(Buffer.from(await ranged.arrayBuffer()), audio.subarray(0, 16));
  const changed = Buffer.from(audio); changed[44] = 1;
  assert.equal((await upload(changed)).status, 409);
  await readAudio();

  compose("down"); // Le volume reste présent entre deux conteneurs distincts.
  compose("up", "-d", "--no-build", "--wait", "--wait-timeout", "120");
  const newId = compose("ps", "-q", "vogue-marry");
  assert.notEqual(newId, id);
  const projects = await (await request("/api/projects")).json();
  assert.ok(projects.projects.some((item) => item.slug === created.project.slug));
  await readAudio();
  console.log("RESULTAT_DOCKER " + JSON.stringify({
    localOnly: true, internalEngineProtected: true, prerequisitesAvailable: true,
    originalUnchanged: true, range: true, persistenceAfterRecreation: true,
    modelsTested: false, microphoneTested: false,
  }));
} catch (error) {
  console.error(compose("logs", "--tail", "60"));
  throw error;
} finally {
  // Ce projet unique est créé par cette recette ; aucun volume d'essai utilisateur n'est touché.
  compose("down", "--volumes", "--remove-orphans");
}
