import { useCallback, useEffect, useState } from "react";
import { depositDocument, loadDocuments, validateDocument } from "../../lib/local-api.js";

function formatDate(value) {
  if (!value) return "Date à confirmer";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(date);
}

function DocumentCard({ document, projects, selectedProject, onProjectChange, onValidate, busy }) {
  const pending = document.reviewStatus === "à valider";
  const analysis = document.analysis;

  return (
    <article className="generic-card document-card">
      <div className="document-card-heading">
        <div>
          <small>{document.source}</small>
          <h3>{document.fileName}</h3>
        </div>
        <span className={`document-status${pending ? " pending" : ""}`}>{pending ? "À classer" : "Classé"}</span>
      </div>
      <p className="document-meta">{document.category} · {document.size} · {formatDate(document.modifiedAt)}</p>
      {document.projectName ? <p className="document-project">Île liée : <strong>{document.projectName}</strong></p> : null}
      <details className="source-file-details"><summary>Informations du fichier</summary><p className="document-path">Mémoire locale · {document.relativePath}</p></details>

      {pending ? (
        <div className="document-review">
          <div>
            <strong>Proposition de classement</strong>
            <span>{analysis?.category || "Document"} · {analysis?.project || "Île à choisir"}</span>
            {analysis?.reason ? <span>{analysis.reason}</span> : null}
          </div>
          {analysis?.warnings?.length ? (
            <ul>
              {analysis.warnings.map((warning) => <li key={warning}>{warning}</li>)}
            </ul>
          ) : <p className="document-clear">Aucun avertissement détecté.</p>}
          <div className="document-review-actions">
            <label>
              Valider dans l’île
              <select aria-label={`Île de classement pour ${document.fileName}`} value={selectedProject} onChange={(event) => onProjectChange(document.id, event.target.value)} disabled={busy}>
                <option value="">Choisir une île</option>
                {projects.map((project) => <option value={project.slug} key={project.slug}>{project.name}</option>)}
              </select>
            </label>
            <button type="button" onClick={() => onValidate(document)} disabled={busy || !selectedProject}>
              {busy ? "Classement…" : "Valider le classement"}
            </button>
          </div>
        </div>
      ) : null}
    </article>
  );
}

export default function DocumentsView({ projects = [], initialProjectFilter = "" }) {
  const [documents, setDocuments] = useState([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [projectFilter, setProjectFilter] = useState(initialProjectFilter);
  const [selectedProjects, setSelectedProjects] = useState({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [dragging, setDragging] = useState(false);

  const refreshDocuments = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const payload = await loadDocuments();
      setDocuments(payload.documents);
      setPendingCount(payload.pendingCount);
    } catch (requestError) {
      setError(requestError.message || "Le Coffre local est indisponible.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshDocuments();
  }, [refreshDocuments]);

  async function depositFiles(files) {
    const selected = Array.from(files || []);
    if (!selected.length || busy) return;
    setBusy("upload");
    setError("");
    setNotice("");
    let completed = 0;
    const failures = [];
    try {
      for (const file of selected) {
        try {
          await depositDocument(file);
          completed += 1;
        } catch (requestError) {
          failures.push(`${file.name} : ${requestError.message || "dépôt impossible"}`);
        }
      }
      if (completed) setNotice(`${completed} document${completed > 1 ? "s" : ""} déposé${completed > 1 ? "s" : ""} dans l’entrée « À classer ». Choisissez une île puis validez le classement.`);
      if (failures.length) setError(`${failures.length} échec(s) : ${failures.join(" ; ")}`);
      if (completed) await refreshDocuments();
    } finally {
      setBusy("");
    }
  }

  function handleDeposit(event) {
    const selected = Array.from(event.target.files || []);
    event.target.value = "";
    void depositFiles(selected);
  }

  function handleDrop(event) {
    event.preventDefault();
    setDragging(false);
    if (busy || !event.dataTransfer.files?.length) return;
    void depositFiles(event.dataTransfer.files);
  }

  function chooseProject(documentId, projectSlug) {
    setSelectedProjects((current) => ({ ...current, [documentId]: projectSlug }));
  }

  async function handleValidate(document) {
    const projectSlug = selectedProjects[document.id] ?? projectFilter;
    if (!projectSlug) return;

    setBusy(document.id);
    setError("");
    setNotice("");
    try {
      await validateDocument({ sourceId: document.id, projectSlug });
      setNotice(`${document.fileName} est maintenant rangé dans le Coffre de l’île.`);
      await refreshDocuments();
    } catch (requestError) {
      setError(requestError.message || "Impossible de valider ce classement.");
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="generic-view documents-view">
      <div className="data-toolbar">
        <div>
          <p className="data-kicker">Coffre au trésor</p>
          <h3>Le Coffre aux trésors</h3>
          <p>Les fichiers restent sur cet ordinateur. Le classement proposé est toujours validé par vous.</p>
        </div>
        <div className="treasure-heading"><div className="treasure-chest" aria-hidden="true"><div className="treasure-chest-lid" /><div className="treasure-chest-body"><span className="treasure-chest-lock" /></div></div><span className="data-count">{pendingCount ? `${pendingCount} à valider` : documents.length}</span></div>
      </div>

      <div className={`treasure-dropzone${dragging ? " is-dragging" : ""}`}
        onDragOver={(event) => { if (!busy) { event.preventDefault(); setDragging(true); } }}
        onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
        onDrop={handleDrop}>
        <strong>Déposez les documents à classer dans une île</strong>
        <span>Ou utilisez le bouton « Déposer des documents » ci-dessous. Plusieurs fichiers possibles.</span>
      </div>

      <div className="documents-toolbar">
        <label>
          Filtrer par île
          <select aria-label="Filtrer par île" value={projectFilter} onChange={(event) => setProjectFilter(event.target.value)} disabled={busy === "upload"}>
            <option value="">Toutes les îles</option>
            {projects.map((project) => <option value={project.slug} key={project.slug}>{project.name}</option>)}
          </select>
        </label>
        <label className="document-upload-button">
          <span>{busy === "upload" ? "Dépôt…" : "Déposer des documents"}</span>
          <input type="file" multiple onChange={handleDeposit} disabled={busy === "upload"} />
        </label>
      </div>

      {notice ? <p className="meeting-notice" role="status">{notice}</p> : null}
      {error ? <p className="data-state error" role="alert">{error}</p> : null}
      {loading ? <p className="data-state">Lecture des documents locaux…</p> : null}
      {!loading && !error ? <>
        <section aria-label="Documents à classer">
          <h3>À classer</h3><p>Les dépôts restent ici jusqu’à votre validation, quel que soit le filtre de l’île.</p>
          <div className="document-list">
            {documents.filter((document) => document.reviewStatus === "à valider").map((document) => <DocumentCard key={document.id} document={document} projects={projects} selectedProject={selectedProjects[document.id] ?? projectFilter} onProjectChange={chooseProject} onValidate={handleValidate} busy={Boolean(busy)} />)}
          </div>
          {!documents.some((document) => document.reviewStatus === "à valider") ? <p>Aucun dépôt en attente de classement.</p> : null}
        </section>
        <section aria-label="Documents classés dans le Coffre">
          <h3>Documents classés</h3>
          <div className="document-list">{documents.filter((document) => document.reviewStatus !== "à valider" && (!projectFilter || document.projectSlug === projectFilter)).map((document) => <DocumentCard key={document.id} document={document} projects={projects} busy={false} />)}</div>
          {!documents.some((document) => document.reviewStatus !== "à valider" && (!projectFilter || document.projectSlug === projectFilter)) ? <p>Aucun document classé{projectFilter ? " dans cette île" : ""}. Les dépôts à vérifier apparaissent ci-dessus.</p> : null}
        </section>
      </> : null}
    </section>
  );
}
