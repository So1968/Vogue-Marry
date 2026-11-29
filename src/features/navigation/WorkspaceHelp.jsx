import { useState } from "react";
import { localApi } from "../../lib/local-api.js";

export default function WorkspaceHelp({ kind, sidebarCollapsed, onMenuChange, onNavigate }) {
  const [checking, setChecking] = useState(false);
  const [diagnostic, setDiagnostic] = useState("");
  async function checkServices() {
    setChecking(true); setDiagnostic("");
    try {
      const [api, engine] = await Promise.all([
        localApi("/api/health", { signal: AbortSignal.timeout(20000) }),
        localApi("/api/transcription/health", { signal: AbortSignal.timeout(20000) }),
      ]);
      if (api.status !== "ok" || api.service !== "vogue-marry-local-backend" ||
          engine.status !== "ok" || engine.service !== "vogue-marry-transcription") {
        throw new Error("La réponse ne correspond pas aux services Vogue Marry.");
      }
      setDiagnostic(engine.localEngineReady ? "Services accessibles et prérequis de transcription disponibles. Le microphone et les modèles restent à essayer sur un audio fictif." : "Services accessibles. Les prérequis de transcription sont à vérifier dans l’espace de transcription.");
    } catch (error) {
      setDiagnostic(error.message || "Les services locaux ne répondent pas.");
    } finally { setChecking(false); }
  }
  if (kind === "reglages") return <section className="workspace-guide" aria-label="Paramètres de l’espace de travail">
    <h3>Paramètres</h3>
    <p>Les projets et leurs sources restent dans la mémoire locale. Aucun réglage ci-dessous ne supprime de données.</p>
    <fieldset><legend>Affichage</legend><label><input type="checkbox" checked={sidebarCollapsed} onChange={(event) => onMenuChange(event.target.checked)} /> Replier le menu pour agrandir la carte</label></fieldset>
    <fieldset><legend>Services locaux</legend><p>Contrôler les prérequis avant un enregistrement important.</p><button type="button" disabled={checking} onClick={checkServices}>{checking ? "Vérification…" : "Vérifier les services"}</button>{diagnostic ? <p role="status">{diagnostic}</p> : null}<a href="/transcription">Ouvrir les réglages de transcription</a></fieldset>
  </section>;
  return <section className="workspace-guide" aria-label="Guide de Vogue Marry">
    <h3>Prendre en main Vogue Marry</h3>
    <ol>
      <li><strong>Îles :</strong> commencer une mémoire projet et son contexte.</li>
      <li><strong>Escales :</strong> préparer les participants, enregistrer et poser les marqueurs.</li>
      <li><strong>Transcription :</strong> transformer l’audio en texte, puis corriger les voix et les passages incertains.</li>
      <li><strong>Journal de bord :</strong> relire et compléter le compte rendu avant de le valider.</li>
      <li><strong>Besoins :</strong> préciser ce qui manque au projet.</li>
      <li><strong>Manœuvres :</strong> suivre les tâches à réaliser, leur responsable et leur état.</li>
      <li><strong>Caps validés :</strong> retrouver les décisions confirmées. Le Log Pose aide à reprendre le fil.</li>
    </ol>
    <p>Une transcription est du texte reconnu. Elle demande une relecture ; les décisions et actions doivent être précisées puis validées séparément.</p>
    <button type="button" onClick={() => onNavigate("iles")}>Commencer une mémoire projet</button>
    <button type="button" onClick={() => onNavigate("escales")}>Préparer une escale</button>
  </section>;
}
