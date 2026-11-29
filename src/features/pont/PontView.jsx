import { useEffect, useState } from "react";
import { Bell, Compass, MapPin } from "lucide-react";
import navigationChart from "../../assets/carte-navigation.svg";
import { loadKnowledge } from "../../lib/local-api.js";
import { rankProjects } from "../projects/project-ranking.js";

function SeaMap({ projects, onOpenProject, onCreateProject }) {
  return (
    <section className="sea-map framed-sea-map" aria-label="Vue d’ensemble des îles">
      <header className="framed-map-heading"><Compass size={23} aria-hidden="true" /><div><h3>Vue d’ensemble des îles</h3><p>Choisissez une île pour retrouver le fil du projet.</p></div></header>
      <div className="sea-map-canvas" style={{ backgroundImage: `url("${navigationChart}")` }}>
        {projects.length ? <nav className="island-map-links" aria-label="Îles de la mémoire locale">
          {projects.map((project) => <button type="button" className="island-map-link" key={project.slug} onClick={() => onOpenProject(project)}>
            <MapPin size={26} aria-hidden="true" /><strong>{project.name}</strong>
            <span>{project.detail}</span><small>{project.status}</small>
          </button>)}
        </nav> : <div className="map-welcome"><h3>Votre prochaine aventure commence ici</h3><p>Une île conserve le contexte, les réunions et les documents d’un projet.</p><button type="button" onClick={onCreateProject}>Commencer une mémoire projet</button></div>}
      </div>
      <p className="map-caption">{projects.length} île{projects.length > 1 ? "s" : ""} dans la mémoire locale</p>
    </section>
  );
}

function PriorityBoard({ projects, actions, loading, error, onOpenProject }) {
  // Classement transparent des projets à partir des actions reconnues.
  const priorities = rankProjects(projects, actions);
  const [showAll, setShowAll] = useState(false);
  const [filter, setFilter] = useState("all");
  const alerts = priorities.filter((project) => project.overdue > 0 || project.pending > 0 || project.upcoming > 0);
  const displayed = priorities.filter((project) => filter === "all" || (filter === "alerts" && (project.overdue > 0 || project.pending > 0 || project.upcoming > 0)));

  return (
    <section className="priorities-board" aria-label="Classement des îles">
      <div className="priorities-heading">
        <strong>À reprendre ensuite</strong>
        <span>Actions en retard, validations attendues, actions ouvertes, puis échéance</span>
      </div>
      {loading ? <p className="data-state">Chargement des priorités…</p> : null}
      {error ? <p className="data-state error">{error}</p> : null}
      <details className="priority-details"><summary>{alerts.length ? `${alerts.length} île(s) à surveiller · afficher les priorités` : "Consulter le classement et le répertoire"}</summary>
      {!loading && !error && alerts.length ? <div className="pont-alerts" role="status"><Bell size={17} /><div><strong>{alerts.length} île{alerts.length > 1 ? "s" : ""} à surveiller</strong><div className="pont-alert-links">{alerts.map((project) => <button key={project.slug} type="button" onClick={() => onOpenProject(project)}>{project.name} · {project.overdue ? `${project.overdue} en retard` : project.upcoming ? `${project.upcoming} échéance(s) proche(s)` : `${project.pending} à valider`}</button>)}</div></div></div> : null}
      {!loading && !error ? <div className="priorities-grid">
        {priorities.slice(0, 3).map((project, index) => (
          <article className={`priority-card ${project.tone}`} key={project.slug}>
            <span className="priority-rank">{index + 1}</span>
            <div>
              <small>{project.overdue} en retard · {project.upcoming} à échéance proche · {project.pending} à valider · {project.activeCount} ouvertes</small>
              <strong>{project.name}</strong>
              <p>{project.nearest ? `Prochaine échéance : ${project.nearest}` : project.next}</p>
              <button type="button" onClick={() => onOpenProject(project)}>Ouvrir cette île →</button>
            </div>
          </article>
        ))}
        {!priorities.length ? <p className="data-state">Aucune île enregistrée pour le moment.</p> : null}
      </div> : null}
      {!loading && !error ? <div className="pont-island-list">
        <div className="pont-island-list-heading"><strong>Répertoire des îles</strong><button type="button" onClick={() => setShowAll((previous) => !previous)} aria-expanded={showAll}>{showAll ? "Masquer la liste" : `Voir les ${priorities.length} îles`}</button></div>
        {showAll ? <>
          <label>Afficher <select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">Toutes les îles</option><option value="alerts">Îles avec alertes</option></select></label>
          <ul className="pont-island-directory">{displayed.map((project) => <li key={project.slug}><button type="button" onClick={() => onOpenProject(project)}><span>{priorities.indexOf(project) + 1}. {project.name}</span><small>{project.overdue ? `${project.overdue} en retard · ` : ""}{project.pending ? `${project.pending} à valider · ` : ""}{project.upcoming ? `${project.upcoming} bientôt · ` : ""}{project.activeCount} actions ouvertes</small></button></li>)}</ul>
          {!displayed.length ? <p>Aucune île avec alerte.</p> : null}
        </> : null}
      </div> : null}
      </details>
    </section>
  );
}

export default function PontView({ projects, onOpenProject, onCreateProject }) {
  const [actions, setActions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    loadKnowledge("action").then(({ items }) => { if (active) setActions(items); })
      .catch((problem) => { if (active) setError(problem.message || "Actions indisponibles."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  return (
    <section className="pont-view">
      <SeaMap projects={projects} onOpenProject={onOpenProject} onCreateProject={onCreateProject} />
      <PriorityBoard projects={projects} actions={actions} loading={loading} error={error} onOpenProject={onOpenProject} />
    </section>
  );
}

