import { useRef, useState } from "react";
import ReadableSource from "./ReadableSource.jsx";
import { sourceTitle } from "./readable-source.js";
import { readMemorySource, searchMemory } from "../../lib/local-api.js";

export default function SearchView({ projects = [], onOpenProject, initialProjectFilter = "" }) {
  const [query, setQuery] = useState("");
  const [projectFilter, setProjectFilter] = useState(initialProjectFilter);
  const sourceRequest = useRef(0);
  const [results, setResults] = useState([]);
  const [source, setSource] = useState(null);
  const [sourceBusy, setSourceBusy] = useState("");
  const [sourceError, setSourceError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    const value = query.trim();
    sourceRequest.current++;
    setSource(null);
    setSourceBusy("");
    setSourceError("");
    if (!value) {
      setResults([]);
      return;
    }
    setBusy(true);
    setError("");
    try {
      setResults(await searchMemory(value, projectFilter));
    } catch (requestError) {
      setError(requestError.message || "Recherche indisponible.");
    } finally {
      setBusy(false);
    }
  }

  async function handleReadSource(result) {
    const key = `${result.projectSlug}/${result.relativePath}`;
    const request = ++sourceRequest.current;
    if (source?.key === key) {
      setSource(null);
      setSourceBusy("");
      return;
    }
    setSourceBusy(key);
    setSourceError("");
    try {
      const payload = await readMemorySource(result.relativePath, result.projectSlug);
      if (request === sourceRequest.current) setSource({ ...payload, key });
    } catch (requestError) {
      if (request === sourceRequest.current) setSourceError(requestError.message || "Impossible de lire cette source.");
    } finally {
      if (request === sourceRequest.current) setSourceBusy("");
    }
  }

  return (
    <section className="generic-view search-view">
      <div className="data-toolbar">
        <div>
          <p className="data-kicker">Longue-vue</p>
          <h3>Rechercher dans la mémoire</h3>
          <p>La recherche parcourt les journaux, sources et notes enregistrés localement.</p>
        </div>
      </div>
      <section className="longuevue-islands" aria-label="Toutes les îles"><h3>Toutes les îles ({projects.length})</h3>{projects.length ? <div className="longuevue-links">{projects.map((project) => <button type="button" key={project.slug} onClick={() => onOpenProject?.(project)} disabled={!onOpenProject}>{project.name} →</button>)}</div> : <p>Aucune île enregistrée.</p>}</section>
      <form className="search-form" onSubmit={handleSubmit}>
        <label htmlFor="memory-search">Mot ou expression</label>
        <div>
          <input id="memory-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Ex. décision, réunion, personne…" />
          <select aria-label="Filtrer par île" value={projectFilter} onChange={(event) => setProjectFilter(event.target.value)}>
            <option value="">Toutes les îles</option>
            {projects.map((project) => <option key={project.slug} value={project.slug}>{project.name}</option>)}
          </select>
          <button type="submit" disabled={busy}>{busy ? "Recherche…" : "Chercher"}</button>
        </div>
      </form>
      {error ? <p className="data-state error">{error}</p> : null}
      {!busy && !error && query.trim() && !results.length ? <p className="data-state">Aucun résultat pour cette recherche.</p> : null}
      <div className="search-results">
        {results.map((result) => (
          <article className="generic-card search-result" key={`${result.projectSlug}/${result.relativePath}`}>
            <small>{projects.find((project) => project.slug === result.projectSlug)?.name || "Mémoire générale"}</small>
            <h3>{sourceTitle(result.fileName)}</h3>
            <p>{result.snippet}</p>
            <details className="source-file-details"><summary>Informations du fichier</summary><p>{result.fileName}</p><p>{result.relativePath}</p></details>
            <button type="button" className="search-read-button" onClick={() => handleReadSource(result)} disabled={sourceBusy === `${result.projectSlug}/${result.relativePath}`}>
              {sourceBusy === `${result.projectSlug}/${result.relativePath}` ? "Lecture…" : source?.key === `${result.projectSlug}/${result.relativePath}` ? "Fermer le document" : "Lire le document"}
            </button>
            {source?.key === `${result.projectSlug}/${result.relativePath}` ? (
              <div className="search-source">
                <small>{sourceTitle(source.fileName)}{source.truncated ? " · extrait limité" : ""}</small>
                <ReadableSource content={source.content} />
                <details className="source-file-details"><summary>Voir le texte source</summary><pre>{source.content}</pre></details>
              </div>
            ) : null}
          </article>
        ))}
      </div>
      {sourceError ? <p className="data-state error">{sourceError}</p> : null}
    </section>
  );
}
