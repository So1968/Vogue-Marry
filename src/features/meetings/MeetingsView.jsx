import { useEffect, useRef, useState } from "react";
import MeetingModePanel from "./MeetingModePanel.jsx";
import MeetingWorkflow from "./MeetingWorkflow.jsx";
import ReadableSource from "../search/ReadableSource.jsx";
import { transcriptionHref } from "./transcription-selection.js";
import { localApi, meetingAudioUrl, saveMeetingReport, validateMeeting } from "../../lib/local-api.js";

function readableReport(content) {
  return String(content || "").replace(/<!-- VOGUE_MARRY_TRANSCRIPTION_(?:START|END) -->\s*/gu, "");
}

function formatDate(value) {
  if (!value) return "Date à confirmer";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(date);
}

function MeetingJournalCard({ meeting, onChanged, autoStart = false }) {
  const cardRef = useRef(null);
  const audioRef = useRef(null);
  const [report, setReport] = useState(null);
  const [draftReport, setDraftReport] = useState("");
  const [reportType, setReportType] = useState("");
  const [busy, setBusy] = useState(false);
  const [savingReport, setSavingReport] = useState(false);
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState(false);
  const [manualJournal, setManualJournal] = useState(false);
  const [transcriptionReady, setTranscriptionReady] = useState(false);
  const [workflowBusy, setWorkflowBusy] = useState(Boolean(meeting.hasAudio));
  const needsTranscription = meeting.hasAudio && !(meeting.hasTranscription || transcriptionReady);
  useEffect(() => {
    if (autoStart) {
      cardRef.current?.scrollIntoView({ block: "start", behavior: "auto" });
      cardRef.current?.focus({ preventScroll: true });
    }
  }, [autoStart]);

  async function workflowFinished() {
    setTranscriptionReady(true);
    if (report !== null && reportType !== "valide" && draftReport !== report) {
      setNotice("La nouvelle transcription est affichée ci-dessus. Vos corrections du journal sont conservées.");
      onChanged?.();
      return;
    }
    if (report !== null && reportType !== "valide") {
      setBusy(true);
      try {
        const payload = await localApi("/api/meetings/read-report", {
          method: "POST",
          body: JSON.stringify({ projectSlug: meeting.projectSlug, meetingDirName: meeting.meetingDirName })
        });
        setReport(payload.content || "");
        setDraftReport(payload.content || "");
        setReportType(payload.reportType || "exporte");
        setEditing(false);
      } catch (problem) {
        setNotice(problem.message || "La transcription est rangée. Rechargez le journal pour lire sa version actuelle.");
      } finally { setBusy(false); }
    }
    onChanged?.();
  }

  async function jumpToMarker(timeSeconds) {
    const player = audioRef.current;
    if (!player || !Number.isFinite(timeSeconds) || timeSeconds < 0) return;
    try {
      player.currentTime = timeSeconds;
      await player.play();
      setNotice("");
    } catch {
      setNotice("Lecture indisponible pour ce passage. Vérifiez le format de l'audio original.");
    }
  }

  async function toggleReport() {
    if (report !== null) {
      setReport(null);
      setEditing(false);
      return;
    }

    setBusy(true);
    setNotice("");
    try {
      const payload = await localApi("/api/meetings/read-report", {
        method: "POST",
        body: JSON.stringify({
          projectSlug: meeting.projectSlug,
          meetingDirName: meeting.meetingDirName
        })
      });
      setReport(payload.content || "");
      setDraftReport(payload.content || "");
      setReportType(payload.reportType || "exporte");
      setEditing(false);
    } catch (error) {
      setNotice(error.message || "Impossible de lire le journal.");
    } finally {
      setBusy(false);
    }
  }

  async function saveDraft() {
    if (workflowBusy) return;
    setSavingReport(true);
    setNotice("");
    try {
      await saveMeetingReport({
        projectSlug: meeting.projectSlug,
        meetingDirName: meeting.meetingDirName,
        content: draftReport
      });
      setReport(draftReport);
      setNotice("Corrections enregistrées dans la version de travail.");
      onChanged?.();
    } catch (error) {
      setNotice(error.message || "Impossible d’enregistrer les corrections.");
    } finally {
      setSavingReport(false);
    }
  }

  async function validateReport() {
    if (report === null || reportType === "valide" || workflowBusy || (needsTranscription && !manualJournal)) return;
    setBusy(true);
    setNotice("");
    try {
      if (report !== null && report !== draftReport) {
        await saveMeetingReport({
          projectSlug: meeting.projectSlug,
          meetingDirName: meeting.meetingDirName,
          content: draftReport
        })
        setReport(draftReport);
      }
      await validateMeeting({
        projectSlug: meeting.projectSlug,
        meetingDirName: meeting.meetingDirName
      });
      setNotice("Journal validé dans la mémoire locale.");
      onChanged?.();
      setReport(null);
      setDraftReport("");
      setReportType("");
    } catch (error) {
      setNotice(error.message || "Impossible de valider le journal.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <article ref={cardRef} tabIndex={-1} className={"generic-card meeting-card" + (autoStart ? " latest-meeting" : "")}>
      <small>{meeting.projectName}</small>
      <h3>{meeting.title}</h3>
      <p className="meeting-date">{formatDate(meeting.date)} · {meeting.meetingType || "Escale"}</p>
      <p>{meeting.status}</p>
      <div className="meeting-flags">
        {meeting.hasAudio ? <span>Audio</span> : null}
        {meeting.hasTranscription ? <span>Transcription</span> : null}
        {meeting.hasReport ? <span>Journal</span> : null}
        {meeting.hasValidatedReport ? <span>Validé</span> : null}
      </div>
      {meeting.hasAudio ? (
        <div className="meeting-playback">
          <audio
            ref={audioRef}
            controls
            preload="metadata"
            src={meetingAudioUrl({
              projectSlug: meeting.projectSlug,
              meetingDirName: meeting.meetingDirName
            })}
            aria-label={`Enregistrement de l'escale ${meeting.title}`}
          />
          {Array.isArray(meeting.markers) && meeting.markers.length ? (
            <div className="meeting-actions" aria-label="Marqueurs audio">
              {meeting.markers
                .filter((marker) => Number.isFinite(marker.timeSeconds) && marker.timeSeconds >= 0)
                .map((marker) => (
                  <button key={marker.id} type="button" onClick={() => jumpToMarker(marker.timeSeconds)}>
                    {Math.floor(marker.timeSeconds / 60).toString().padStart(2, "0")}:
                    {Math.floor(marker.timeSeconds % 60).toString().padStart(2, "0")}
                    {" · "}{marker.type}
                  </button>
                ))}
            </div>
          ) : null}
        </div>
      ) : null}
      {meeting.hasAudio ? <MeetingWorkflow meeting={meeting} autoStart={autoStart} onComplete={workflowFinished} onBusyChange={setWorkflowBusy} blocked={busy || savingReport || (report !== null && draftReport !== report)} /> : null}
      {meeting.hasReport || meeting.hasAudio ? (
        <div className="meeting-actions">
          {meeting.hasReport ? <button type="button" onClick={toggleReport} disabled={busy || savingReport || workflowBusy}>
            {busy ? "Chargement…" : report !== null ? "Masquer le journal" : "Lire le journal"}
          </button> : null}
          {meeting.hasAudio ? (
            busy || savingReport || workflowBusy
              ? <span>Patientez jusqu’à la fin du traitement du journal.</span>
              : report !== null && draftReport !== report
                ? <span>Enregistrez les corrections avant de transcrire cette escale.</span>
              : <a href={transcriptionHref(meeting)}>Ouvrir les outils de transcription</a>
          ) : null}
        </div>
      ) : null}
      {notice ? <p className="meeting-notice">{notice}</p> : null}
      {report !== null ? (
        <div className="meeting-report">
          <small>Version {reportType === "valide" ? "validée" : "exportée"}</small>
          {reportType === "valide" ? <ReadableSource content={readableReport(report)} /> : (
            <>
              {editing ? (
              <textarea
                aria-label="Journal de bord modifiable"
                disabled={busy || savingReport || workflowBusy}
                value={draftReport}
                onChange={(event) => setDraftReport(event.target.value)}
                rows={18}
              />
              ) : <><ReadableSource content={readableReport(report)} /><button type="button" className="edit-report-button" onClick={() => setEditing(true)} disabled={busy || savingReport || workflowBusy}>Corriger le journal</button></>}
              {needsTranscription ? (
                <div className="meeting-notice">
                  Un audio est disponible sans transcription. Transcrivez-le avant de figer le journal pour l'y inclure.
                  <details><summary>Journal rédigé manuellement</summary><label><input type="checkbox" checked={manualJournal} onChange={(event) => setManualJournal(event.target.checked)} disabled={busy || savingReport || workflowBusy} /> J’ai relu un journal manuel et je souhaite le valider sans attendre la transcription.</label></details>
                </div>
              ) : null}
              {draftReport !== report ? (
                <div className="meeting-report-actions">
                  <button type="button" onClick={saveDraft} disabled={savingReport || busy || workflowBusy}>
                    {savingReport ? "Enregistrement…" : "Enregistrer les corrections"}
                  </button>
                  <span>La validation protègera cette version.</span>
                </div>
              ) : null}
              {!meeting.hasValidatedReport ? (
                <div className="meeting-report-actions">
                  <button type="button" onClick={validateReport} disabled={busy || savingReport || workflowBusy || !draftReport.trim() || (needsTranscription && !manualJournal)}>
                    {busy ? "Validation…" : "Valider le journal"}
                  </button>
                  <span>Relisez le contenu : la validation protège cette version.</span>
                </div>
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </article>
  );
}

export default function MeetingsView({ meetings, projects = [], loading, error, journalOnly = false, onSaved }) {
  const [latestId, setLatestId] = useState("");
  const visibleMeetings = journalOnly ? meetings.filter((meeting) => meeting.hasReport) : meetings;
  const latest = !journalOnly ? visibleMeetings.find((meeting) => meeting.projectSlug + "/" + meeting.meetingDirName === latestId) : null;
  const otherMeetings = latest ? visibleMeetings.filter((meeting) => meeting !== latest) : visibleMeetings;
  function handleRecorded(session) {
    if (session?.projectSlug && session?.meetingDirName) setLatestId(session.projectSlug + "/" + session.meetingDirName);
    onSaved?.();
  }

  return (
    <section className="generic-view meetings-view">
      <div className="data-toolbar">
        <div>
          <p className="data-kicker">Mémoire locale</p>
          <h3>{journalOnly ? "Journaux de bord" : "Escales enregistrées"}</h3>
          <p>Écoutez l’audio, transcrivez si nécessaire, puis relisez et validez le journal.</p>
        </div>
        <span className="data-count">{visibleMeetings.length}</span>
      </div>
      {loading ? <p className="data-state">Lecture des escales locales…</p> : null}
      {error ? <p className="data-state error">{error}</p> : null}
      {latest ? <MeetingJournalCard key={latestId} meeting={latest} onChanged={onSaved} autoStart /> : null}
      {!journalOnly ? <MeetingModePanel projects={projects} onSaved={handleRecorded} /> : null}
      {!loading && !error && !visibleMeetings.length ? (
        <div className="data-empty">
          <h3>{journalOnly ? "Aucun journal exporté" : "Aucune escale enregistrée"}</h3>
          <p>Les données réelles apparaîtront ici dès qu’une escale sera créée.</p>
        </div>
      ) : null}
      <div className="meeting-list">
        {otherMeetings.map((meeting) => (
          <MeetingJournalCard
            key={`${meeting.projectSlug}/${meeting.meetingDirName}`}
            meeting={meeting}
            onChanged={onSaved}
          />
        ))}
      </div>
    </section>
  );
}
