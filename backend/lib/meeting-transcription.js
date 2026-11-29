import fs from "node:fs";
import path from "node:path";
import { safePathInside } from "./path-guards.js";

export class MeetingAudioError extends Error {
  constructor(message, status = 409) { super(message); this.status = status; }
}
function signature(stat) {
  return [stat.dev, stat.ino, stat.size, stat.mtimeMs, stat.ctimeMs].join(":");
}
// audio_original est publié seulement après la finalisation des fragments.
// Les anciens exports complets restent compatibles ; les .part et .tmp ne le sont pas.
export function finalizedMeetingSource(meetingDir) {
  const names = fs.readdirSync(meetingDir).filter((name) => name.startsWith("audio_original."));
  if (names.length !== 1 || !/^audio_original\.(webm|ogg|wav|mp3|m4a|mp4|flac)$/iu.test(names[0])) {
    throw new MeetingAudioError("L’audio original doit être sauvegardé et finalisé avant la transcription.");
  }
  const file = safePathInside(meetingDir, names[0]);
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1 || stat.size === 0) {
    throw new MeetingAudioError("L’audio original ne peut pas être utilisé. Il est conservé pour vérification.");
  }
  return { path: file, name: path.basename(file), size: stat.size, signature: signature(stat) };
}
export function verifyMeetingSource(source) {
  const stat = fs.lstatSync(source.path);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1 || signature(stat) !== source.signature) {
    throw new MeetingAudioError("L’audio a changé pendant la préparation. Relancez après vérification.");
  }
}
