import { useEffect, useState } from "react";
import { MapPin } from "lucide-react";
import { loadKnowledge, loadLogPose } from "../../lib/local-api.js";
import LogPoseView from "../log-pose/LogPoseView.jsx";

export default function IslandProjectView({ project, onBack, initialSection = "carte", onPositionChange, onOpenManoeuvres, onOpenDocuments }) {
  const allowed = ["carte", "position", "cap", "reprise", "journal", "manoeuvres", "arsenal"];
  const [section, setSection] = useState(allowed.includes(initialSection) ? initialSection : "carte");
  const [projectActions, setProjectActions] = useState([]);
  const [logPose, setLogPose] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => { onPositionChange?.(project.slug, section); }, [onPositionChange, project.slug, section]);
  useEffect(() => {
    let active = true;
    Promise.all([loadKnowledge("action", project.slug), loadLogPose(project.slug)])
      .then(([knowledge, memory]) => { if (active) { setProjectActions(knowledge.items); setLogPose(memory); } })
      .catch((problem) => { if (active) setError(problem.message || "La reprise de contexte est indisponible."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [project.slug]);
  const latest = project.meetings?.[0];
  const decision = logPose?.lastDecision;
  const sections = {
    position: { label: "Dernière position", subtitle: "Le contexte connu du projet", items: [
      ["État", logPose?.position || project.status],
      ["À retenir", logPose?.whatToRemember || project.description || project.detail],
      ["Dernière escale", latest?.title || "Aucune escale enregistrée"],
    ] },
    cap: { label: "Cap validé", subtitle: "Une décision confirmée, distincte du compte rendu et des tâches", items: [
      ["Décision", decision?.decision || "Aucune décision validée pour cette île"],
      ["Date", decision?.date || "À confirmer"],
      ["Reprise", logPose?.nextDirection || project.next],
    ] },
    reprise: { label: "Reprendre ici", subtitle: "Le prochain pas pour poursuivre le fil", items: [
      ["Prochaine direction", logPose?.nextDirection || project.next],
      ["Questions ouvertes", logPose?.openQuestions?.join(" · ") || "Aucune question ouverte enregistrée"],
      ["Documents à retrouver", logPose?.documentsToFind?.join(" · ") || "Aucun document à retrouver enregistré"],
    ] },
    journal: { label: "Journal de bord", subtitle: "Le récit des réunions et leur contexte, à relire avant validation", items:
      project.meetings?.length ? project.meetings.map((meeting) => [meeting.title, `${meeting.date || "Date à confirmer"} · ${meeting.status}`])
        : [["Aucune escale", "Préparer une première réunion pour commencer le journal."]] },
    manoeuvres: { label: "Manœuvres", subtitle: "Les tâches à réaliser, leur responsable et leur avancement", items:
      projectActions.length ? projectActions.map((action) => [action.action || "Action à préciser", `${action.reviewStatus === "à valider" ? "À valider" : action.statut || "Validée"} · ${action.responsable || "Responsable à préciser"} · ${action.echeance || "Sans échéance"}`])
        : [["Aucune action enregistrée", "Relire les journaux puis confirmer séparément les actions à suivre."]] },
    arsenal: { label: "Coffre et sources", subtitle: "Les traces conservées pour ce projet", items: [
      ["Escales", String(project.meetings?.length || 0)],
      ["Audios", String(project.meetings?.filter((meeting) => meeting.hasAudio).length || 0)],
      ["Journaux", String(project.meetings?.filter((meeting) => meeting.hasReport).length || 0)],
    ] },
  };
  const branches = [
    ["position", "Dernière position", logPose?.position || project.status],
    ["cap", "Cap validé", decision?.decision || "Aucune décision validée"],
    ["reprise", "Reprendre ici", logPose?.nextDirection || project.next],
    ["journal", "Journal", `${project.meetings?.length || 0} escale(s) · contexte et comptes rendus`],
    ["manoeuvres", "Manœuvres", `${projectActions.length} action(s) · tâches et suivi`],
    ["arsenal", "Coffre", "Documents et sources du projet"],
  ];
  const current = sections[section];
  return <section className="project-world-view">
    <div className="project-world-top">
      <button type="button" className="back-to-islands" onClick={section === "carte" ? onBack : () => setSection("carte")}>{section === "carte" ? "← Mes îles" : "← Carte de l’île"}</button>
      <span className="world-kicker">{section === "carte" ? "Un projet, ses repères, puis le prochain pas" : current.label}</span>
    </div>
    {error ? <p className="data-state error" role="alert">{error}</p> : null}
    {loading ? <p className="data-state" role="status">Lecture de la mémoire du projet…</p> : null}
    {section === "carte" ? <>
      <section className="island-mindmap" aria-label="Carte mentale du projet">
        <header><h3>Carte de l’île</h3><p>Choisissez une branche pour entrer dans le projet.</p></header>
        <div className="island-mindmap-grid">
          <article className="island-mindmap-center"><MapPin size={30} aria-hidden="true" /><small>Île · Mémoire projet</small><h3>{project.name}</h3><p>{project.description || project.detail}</p></article>
          {branches.map(([id, label, text], index) => <button type="button" key={id} className={`island-mindmap-branch branch-${index}`} onClick={() => id === "arsenal" && onOpenDocuments ? onOpenDocuments(project.slug) : setSection(id)}><strong>{label}</strong><span>{text}</span></button>)}
        </div>
      </section>
      <details className="log-pose-details"><summary>Log Pose · Déplier la mémoire de l’île</summary><LogPoseView key={project.slug} projectSlug={project.slug} onNavigate={setSection} /></details>
    </> : <article className="world-section">
      <div className="world-section-header"><h3>{current.label}</h3><p>{current.subtitle}</p></div>
      {section === "manoeuvres" ? <button type="button" className="project-open-button" onClick={() => onOpenManoeuvres(project.slug)}>Gérer et valider les manœuvres →</button> : null}
      <div className="world-items">{current.items.map(([title, text], index) => <div className="world-item" key={index}><strong>{title}</strong><span>{text}</span></div>)}</div>
    </article>}
  </section>;
}
