import { useCallback, useEffect, useRef, useState } from "react";
import { localApi } from "../../lib/local-api.js";
import { crewDraft, parseCrewDraft, participantNames, mergeParticipants } from "./crew-model.js";
import "./crew-selector.css";

// Point de départ public, consulté le 29/11/2026 : les six associés, pas un annuaire exhaustif.
// Ce préréglage n'est enregistré que par une action explicite ; il n'est pas une fixture de test.
const KIWIKA_ASSOCIATES = ["Alban", "Sébastien", "Jérôme", "Nicolas", "Matéo", "Anthony"].map((name) => ({ name, role: "Associé" }));

export default function CrewSelector({ value, onChange, disabled }) {
  const [members, setMembers] = useState([]);
  const [draft, setDraft] = useState("");
  const [revision, setRevision] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const mounted = useRef(true);
  const requestRef = useRef(0);

  const readCrew = useCallback(async () => {
    const request = ++requestRef.current;
    setLoading(true); setError(""); setNotice("");
    try {
      const data = await localApi("/api/crew", { signal: AbortSignal.timeout(15000) });
      if (!Array.isArray(data.members) || typeof data.revision !== "string") throw new Error("La liste de l’équipe n’a pas pu être vérifiée.");
      if (!mounted.current || request !== requestRef.current) return;
      setMembers(data.members); setDraft(crewDraft(data.members)); setRevision(data.revision);
    } catch (problem) {
      if (mounted.current && request === requestRef.current) setError(problem.message || "L’équipe locale est indisponible. Les participants peuvent être saisis manuellement.");
    } finally { if (mounted.current && request === requestRef.current) setLoading(false); }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void readCrew();
    return () => { mounted.current = false; requestRef.current++; };
  }, [readCrew]);

  async function save(membersToSave) {
    const request = ++requestRef.current;
    setSaving(true); setError(""); setNotice("");
    try {
      const data = await localApi("/api/crew", {
        method: "POST",
        body: JSON.stringify({ members: membersToSave ?? parseCrewDraft(draft), revision }),
        signal: AbortSignal.timeout(15000),
      });
      if (!Array.isArray(data.members) || typeof data.revision !== "string") throw new Error("L’enregistrement de l’équipe n’a pas pu être vérifié.");
      if (!mounted.current || request !== requestRef.current) return;
      setMembers(data.members); setDraft(crewDraft(data.members)); setRevision(data.revision);
      setNotice("Équipe enregistrée dans la mémoire locale. Choisissez les personnes présentes pour cette réunion. Les anciennes escales gardent leurs participants.");
    } catch (problem) {
      if (mounted.current && request === requestRef.current) setError(problem.message || "Impossible d’enregistrer l’équipe.");
    } finally { if (mounted.current && request === requestRef.current) setSaving(false); }
  }

  function withPublicCrew() {
    // Conserver toutes les lignes du brouillon, même invalides, afin de pouvoir les corriger.
    const combined = parseCrewDraft(draft);
    const seen = new Set(combined.map((member) => member.name.normalize("NFC").trim().toLocaleLowerCase("fr")));
    for (const member of KIWIKA_ASSOCIATES) {
      const key = member.name.toLocaleLowerCase("fr");
      if (!seen.has(key)) { combined.push(member); seen.add(key); }
    }
    return combined;
  }

  function usePublicCrew() {
    const combined = withPublicCrew();
    // La proposition reste dans l’éditeur si la publication est refusée ou interrompue.
    setDraft(crewDraft(combined));
    void save(combined);
  }

  const selected = new Set(participantNames(value).map((name) => name.toLocaleLowerCase("fr")));
  const allSelected = members.length > 0 && members.every((member) => selected.has(member.name.toLocaleLowerCase("fr")));

  function addMember(name) {
    if (!members.some((member) => member.name === name) || selected.has(name.toLocaleLowerCase("fr"))) return;
    onChange(mergeParticipants(value, name));
  }

  function toggle(name, checked) {
    onChange(checked ? mergeParticipants(value, name) : participantNames(value).filter((item) => item.toLocaleLowerCase("fr") !== name.toLocaleLowerCase("fr")).join(", "));
  }

  return <section className="crew-selector" aria-label="Équipe et invités">
    <h4>Participants de l’équipe</h4>
    <p>Choisissez les personnes présentes dans l’annuaire de l’équipe. Les absents restent décochés ; les invités peuvent être ajoutés avant de démarrer.</p>
    {loading ? <p role="status">Lecture de l’équipe…</p> : null}

    <label className="crew-add-member">Ajouter un intervenant
      <select value="" disabled={disabled || saving || loading || !members.length} onChange={(event) => addMember(event.target.value)}>
        <option value="">{loading ? "Lecture de l’équipe…" : !members.length ? "Enregistrez d’abord l’équipe" : allSelected ? "Toute l’équipe est déjà prévue" : "Choisir dans l’équipe"}</option>
        {members.map((member) => <option key={member.name} value={member.name} disabled={selected.has(member.name.toLocaleLowerCase("fr"))}>{member.name}{member.role ? " — " + member.role : ""}</option>)}
      </select>
    </label>

    {members.length ? <fieldset disabled={disabled || saving || loading}>
      <legend>Membres prévus</legend>
      <div className="crew-members">{members.map((member) => <label key={member.name}>
        <input type="checkbox" checked={selected.has(member.name.toLocaleLowerCase("fr"))} onChange={(event) => toggle(member.name, event.target.checked)} />
        <span>{member.name}{member.role ? <small>{member.role}</small> : null}</span>
      </label>)}</div>
      <button type="button" onClick={() => onChange(mergeParticipants(value, members.map((member) => member.name).join(", ")))}>Ajouter toute l’équipe</button>
    </fieldset> : !loading ? <div className="crew-empty-state">
      <p>Aucune équipe enregistrée. Préparez la liste ci-dessous ou utilisez la liste publique Kiwika, puis choisissez les personnes présentes.</p>
      <button type="button" disabled={disabled || saving || loading || revision === null} onClick={usePublicCrew}>Utiliser l’équipe publique Kiwika</button>
      <p>Point de départ : les six associés du site public au 29 novembre 2026, à compléter avec votre équipe.</p>
    </div> : null}

    <details><summary>Gérer l’équipe locale</summary>
      <p>Un membre par ligne : Nom | Fonction facultative. L’annuaire est conservé ; la présence se choisit pour chaque réunion.</p>
      <p><button type="button" disabled={disabled || saving || loading} onClick={() => setDraft(crewDraft(withPublicCrew())))}>Ajouter la liste publique Kiwika au brouillon</button> <a href="https://www.kiwika.com/" target="_blank" rel="noopener noreferrer">Voir la source Kiwika</a></p>
      <p>Ce point de départ présente six associés ; il ne constitue pas un annuaire exhaustif.</p>
      <label>Liste de l’équipe<textarea value={draft} onChange={(event) => setDraft(event.target.value)} disabled={disabled || saving || loading} rows={6} placeholder="Membre de l’équipe | Fonction" /></label>
      <div className="crew-actions"><button type="button" disabled={disabled || saving || loading || revision === null} onClick={() => save()}>{saving ? "Enregistrement…" : "Enregistrer l’équipe"}</button><button type="button" disabled={disabled || saving || loading} onClick={readCrew}>Recharger l’équipe enregistrée</button></div>
    </details>
    {notice ? <p role="status">{notice}</p> : null}
    {error ? <p role="alert">{error}</p> : null}
  </section>;
}
