import { Anchor, Bell, BookOpen, ClipboardList, ChevronLeft, ChevronRight, Compass, FolderOpen, Map, Mic, PanelLeftClose, PanelLeftOpen, Sailboat, Settings, ShipWheel, Telescope } from "lucide-react";
import { NAVIGATION_ITEMS, navigationItem, dailyNeighbours } from "./navigation-model.js";

const ICONS = { Anchor, Bell, BookOpen, ClipboardList, Compass, FolderOpen, Map, Sailboat, ShipWheel, Telescope };
export function Sidebar({ active, onChange, projectCount, meetingCount, journalCount }) {
  const counts = { iles: projectCount, escales: meetingCount, journal: journalCount };
  return (
    <aside className="sidebar" id="workspace-sidebar" aria-label="Navigation principale">
      <div className="brand">
        <div className="brand-rose"><Compass size={34} /></div>
        <h1>Vogue Marry</h1>
        <p>Le journal de bord qui garde le cap sur vos projets.</p>
      </div>
      <nav className="side-nav" aria-label="Rubriques">
        {NAVIGATION_ITEMS.map(({ id, label, subtitle, icon }) => {
          const Icon = ICONS[icon];
          return <button type="button" key={id} className={active === id ? "active" : ""} aria-current={active === id ? "page" : undefined} onClick={() => onChange(id)}>
            <span className="nav-icon"><Icon size={23} /></span>
            <span className="nav-label"><strong>{label}</strong><span>{subtitle}</span></span>
            {counts[id] ? <span className="nav-count">{counts[id]}</span> : null}
          </button>;
        })}
        <a className="transcription-shortcut" href="/transcription" aria-label="Ouvrir la transcription des réunions"><Mic size={20} /><span>Transcrire une escale</span></a>
      </nav>
      <div className="captain-card">
        <Compass size={24} aria-hidden="true" />
        <div><strong>Mémoire locale</strong><span>Données sur cet ordinateur</span></div>
      </div>
      <div className="sidebar-tools">
        <button type="button" aria-label="Réglages" onClick={() => onChange("reglages")}><Settings size={21} /></button>
        <button type="button" aria-label="Alertes" onClick={() => onChange("vigie")}><Bell size={21} /></button>
        <button type="button" aria-label="Aide" onClick={() => onChange("aide")}><Compass size={21} /></button>
      </div>
    </aside>
  );
}
export function StageHeader({ active, project, sidebarCollapsed = false, onToggleSidebar, onChange }) {
  const current = navigationItem(active);
  const { previous, next } = dailyNeighbours(active);
  const ToggleIcon = sidebarCollapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <header className={`stage-header${project ? " project-mode" : ""}`}>
      <div className="workspace-header-top">
        <button type="button" className="sidebar-toggle" onClick={onToggleSidebar} aria-label={sidebarCollapsed ? "Afficher le menu" : "Masquer le menu"} aria-expanded={!sidebarCollapsed} aria-controls="workspace-sidebar"><ToggleIcon size={23} /></button>
        <div className="header-title">
          <p>Vogue Marry · {project ? "Carte de l’île" : current.label}</p>
          <h2>{project ? project.name : current.title}</h2>
          <span>{project ? project.detail : current.subtitle}</span>
        </div>
        <div className="header-tools">
          <button type="button" aria-label="Notifications" onClick={() => onChange("vigie")}><Bell size={20} /></button>
          <button type="button" aria-label="Paramètres" onClick={() => onChange("reglages")}><Settings size={20} /></button>
        </div>
      </div>
      <nav className="daily-navigation" aria-label="Parcours quotidien">
        <button type="button" disabled={!previous} aria-label={previous ? `Précédent : ${previous.label}` : "Précédent"} onClick={() => previous && onChange(previous.id)}><ChevronLeft size={17} /><span>{previous ? previous.label : "Précédent"}</span></button>
        <label>Aller à une rubrique
          <select value={active} onChange={(event) => onChange(event.target.value)}>
            {NAVIGATION_ITEMS.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            <option value="reglages">Paramètres</option><option value="aide">Aide</option>
          </select>
        </label>
        <button type="button" disabled={!next} aria-label={next ? `Suivant : ${next.label}` : "Suivant"} onClick={() => next && onChange(next.id)}><span>{next ? next.label : "Suivant"}</span><ChevronRight size={17} /></button>
      </nav>
    </header>
  );
}
