export function participantNames(value) {
  const names = String(value || "").split(/[,;\n|]+/u).map((item) => item.normalize("NFC").trim().replace(/\s+/gu, " ")).filter(Boolean);
  return [...new Map(names.map((name) => [name.toLocaleLowerCase("fr"), name])).values()];
}
export function mergeParticipants(...values) {
  const names = values.flatMap(participantNames);
  const seen = new Set();
  return names.filter((name) => {
    const key = name.toLocaleLowerCase("fr");
    if (seen.has(key)) return false;
    seen.add(key); return true;
  }).join(", ");
}
export function crewDraft(members) {
  return members.map((member) => member.name + (member.role ? " | " + member.role : "")).join("\n");
}
export function parseCrewDraft(text) {
  return String(text || "").split(/\r?\n/u).filter((line) => line.trim()).map((line) => {
    const [name, ...role] = line.split("|");
    return { name: name.trim(), role: role.join("|").trim() };
  });
}
