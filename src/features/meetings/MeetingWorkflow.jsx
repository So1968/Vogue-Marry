import { useEffect, useRef, useState } from "react";
import { localApi } from "../../lib/local-api.js";

function clock(seconds) {
  const value = Math.max(0, Math.floor(Number(seconds) || 0));
  return Math.floor(value / 60).toString().padStart(2, "0") + ":" + (value % 60).toString().padStart(2, "0");
}
function finished(job) {
  return !job || ["done", "error", "interrupted"].includes(job.state);
}

export default function MeetingWorkflow({ meeting, autoStart = false, onComplete, onBusyChange, blocked = false }) {
  const [job, setJob] = useState(null);
  const [result, setResult] = useState(null);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const completed = useRef("");
  const callback = useRef(onComplete);
  useEffect(() => { callback.current = onComplete; }, [onComplete]);
  const projectSlug = meeting.projectSlug;
  const meetingDirName = meeting.meetingDirName;
  const meetingId = projectSlug + "/" + meetingDirName;

  useEffect(() => {
    const controller = new AbortController();
    let timer;
    const endpoint = "/api/transcription/escales/" + encodeURIComponent(projectSlug) + "/" + encodeURIComponent(meetingDirName);
    const options = { signal: controller.signal };
    function fail(problem) {
      if (controller.signal.aborted) return;
      setError(problem.message || "La transcription locale est indisponible.");
      setChecking(false);
    }
    async function receive(state) {
      if (controller.signal.aborted) return;
      if (!state?.jobId || typeof state.state !== "string") throw new Error("L’état de la transcription n’a pas pu être vérifié.");
      setJob(state);
      if (state.state === "done") {
        setChecking(true);
        const data = await localApi("/api/transcription/" + encodeURIComponent(state.jobId) + "/result", options);
        if (controller.signal.aborted) return;
        if (data.meeting?.id !== meetingId || !Array.isArray(data.segments)) throw new Error("Le résultat ne correspond pas à cette escale.");
        setResult(data);
        if (data.persistedToMeeting !== true || state.persistedToMeeting !== true) {
          setError("La transcription est conservée, mais son rangement dans l’île reste à reprendre.");
        } else {
          setError("");
          if (completed.current !== state.jobId) {
            completed.current = state.jobId;
            await callback.current?.(data);
          }
        }
        if (!controller.signal.aborted) setChecking(false);
        return;
      }
      setChecking(false);
      if (["error", "interrupted"].includes(state.state)) {
        setError(state.message || "La transcription a été interrompue. L’audio est conservé.");
        return;
      }
      timer = setTimeout(async () => {
        try {
          const next = await localApi("/api/transcription/" + encodeURIComponent(state.jobId), options);
          await receive(next);
        } catch (problem) { fail(problem); }
      }, 1500);
    }
    async function resume() {
      setChecking(true); setError("");
      try {
        const existing = await localApi(endpoint + "/job", options);
        if (controller.signal.aborted) return;
        let state = existing.job;
        if (attempt > 0 || (!state && autoStart)) {
          const accepted = await localApi(endpoint + "/start", { ...options, method: "POST", body: "{}" });
          if (controller.signal.aborted) return;
          if (!accepted.jobId || accepted.mode !== "local") throw new Error("Le démarrage local n’a pas pu être confirmé.");
          state = await localApi("/api/transcription/" + encodeURIComponent(accepted.jobId), options);
        }
        if (state) await receive(state);
        else { setJob(null); setChecking(false); }
      } catch (problem) { fail(problem); }
    }
    void resume();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [projectSlug, meetingDirName, meetingId, autoStart, attempt]);

  const busy = !error && (checking || !finished(job));
  useEffect(() => { onBusyChange?.(busy); }, [busy, onBusyChange]);
  const stored = result?.persistedToMeeting === true && job?.persistedToMeeting === true;
  const segments = result?.segments || [];
  return <section className="meeting-workflow" aria-label="Traitement de l’escale">
    <ol className="meeting-workflow-steps" aria-label="Enregistrer, transcrire et ranger">
      <li className="complete">Audio sauvegardé</li>
      <li className={result ? "complete" : busy ? "current" : ""} aria-current={busy ? "step" : undefined}>Transcription locale</li>
      <li className={stored ? "complete" : ""}>Document rangé</li>
    </ol>
    <p className="workflow-status" role="status">{stored
      ? "Document rangé dans l’île « " + meeting.projectName + " ». Relisez le texte ci-dessous."
      : busy ? job?.message || "Vérification de la transcription locale…"
        : "L’audio est sauvegardé dans cette île. La transcription reste à faire."}</p>
    {busy ? <progress aria-label="Progression de la transcription locale" max="100" value={Math.max(0, Math.min(100, Number(job?.progress) || 0))} /> : null}
    {error ? <p className="workflow-error" role="alert">Audio conservé. {error}</p> : null}
    {!busy && !stored ? <button type="button" disabled={blocked} onClick={() => { onBusyChange?.(true); setAttempt((value) => value + 1); }}>{error ? "Reprendre la transcription" : "Transcrire et ranger"}</button> : null}
    {result ? <section className="meeting-document" aria-label="Document de l’escale">
      <h4>Transcription de {meeting.title}</h4>
      <p>{stored ? "Conservée dans " + meeting.projectName + "." : "Transcription conservée, classement à reprendre."} Les voix et le texte restent à relire.</p>
      {segments.length ? segments.map((segment, index) => <p className="meeting-transcript-segment" key={index}>
        <span className="meeting-transcript-speaker"><time>{clock(segment.start)}</time> · {segment.speaker || "Voix à confirmer"}</span>
        <span>{segment.text}</span>
      </p>) : <p>Aucune parole n’a été reconnue. L’enregistrement original reste disponible à l’écoute.</p>}
      {Array.isArray(result.warnings) && result.warnings.length ? <details><summary>Points à vérifier</summary><ul>{result.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul></details> : null}
      {meeting.hasValidatedReport ? <p>Le journal déjà validé est conservé séparément. Cette transcription ne le remplace pas.</p> : null}
    </section> : null}
  </section>;
}
