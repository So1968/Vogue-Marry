import fs from "node:fs";
import { createHash } from "node:crypto";
import { safePathInside } from "./path-guards.js";
import { atomicWriteText } from "./transcription-history.js";

export class CrewError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
const MAX_MEMBERS = 200;
const MAX_BYTES = 128 * 1024;
function field(value, label, required = false) {
  if (typeof value !== "string") throw new CrewError(label + " invalide.");
  if (value.length > 160 || Array.from(value).some((character) => {
    const code = character.codePointAt(0);
    return code <= 0x1f || code === 0x7f || (code >= 0x202a && code <= 0x202e) || (code >= 0x2066 && code <= 0x2069);
  })) throw new CrewError(label + " invalide.");
  const text = value.normalize("NFC").trim().replace(/\s+/gu, " ");
  if (required && (!text || /[,;|]/u.test(text))) throw new CrewError("Chaque membre doit avoir un nom sans virgule, point-virgule ou barre verticale.");
  return text;
}
export function normalizeCrewMembers(values) {
  if (!Array.isArray(values) || values.length > MAX_MEMBERS) throw new CrewError("L’équipe accepte au maximum 200 membres.");
  const seen = new Set();
  const result = [];
  for (const item of values) {
    if (!item || typeof item !== "object" || Array.isArray(item)) throw new CrewError("Membre invalide.");
    const name = field(item.name, "Nom du membre", true);
    const role = field(item.role ?? "", "Fonction");
    const key = name.toLocaleLowerCase("fr");
    if (!seen.has(key)) { seen.add(key); result.push({ name, role }); }
  }
  return result;
}
export function createCrewStore(dataRoot) {
  function filePath() { return safePathInside(dataRoot, "equipage.json"); }
  function read() {
    const target = filePath();
    let stat;
    try { stat = fs.lstatSync(target); } catch (error) {
      if (error.code === "ENOENT") return { members: [], revision: "absent", updatedAt: null };
      throw error;
    }
    if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1 || stat.size > MAX_BYTES) throw new CrewError("Le fichier de l’équipe ne peut pas être utilisé.", 409);
    const text = fs.readFileSync(target, "utf8");
    let stored;
    try {
      stored = JSON.parse(text);
      if (stored?.version !== 1 || typeof stored.updatedAt !== "string") throw new Error("Format");
      stored.members = normalizeCrewMembers(stored.members);
    } catch {
      throw new CrewError("Le fichier de l’équipe est illisible. Il est conservé pour vérification ou restauration.", 409);
    }
    return { members: stored.members, revision: createHash("sha256").update(text).digest("hex"), updatedAt: stored.updatedAt };
  }
  function save({ members, revision } = {}) {
    const normalized = normalizeCrewMembers(members);
    if (typeof revision !== "string" || !/^(absent|[a-f0-9]{64})$/u.test(revision)) throw new CrewError("Recharger l’équipe avant de l’enregistrer.");
    // Une façade par mémoire locale. Aucun await entre lecture, contrôle et publication.
    const previous = read();
    if (revision !== previous.revision) throw new CrewError("L’équipe a changé dans un autre onglet. Rechargez-la avant d’enregistrer vos modifications.", 409);
    if (JSON.stringify(normalized) === JSON.stringify(previous.members)) return previous;
    const text = JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), members: normalized }, null, 2) + "\n";
    if (Buffer.byteLength(text, "utf8") > MAX_BYTES) throw new CrewError("La liste est trop volumineuse. Réduisez les noms ou les fonctions.");
    fs.mkdirSync(dataRoot, { recursive: true, mode: 0o700 });
    // Réévaluer le chemin complet au moment de publier, sans suivre un lien.
    atomicWriteText(filePath(), text);
    return read();
  }
  return { read, save };
}
