import { useCallback, useEffect, useRef, useState } from "react";
import { localApi } from "../../lib/local-api.js";
import { crewDraft, parseCrewDraft, participantNames, mergeParticipants } from "./crew-model.js";
import "./crew-selector.css";

// Point de départ public, consulté le 29/11/2026 : les six associés, pas un annuaire exhaustif.
// Ce préréglage n'est jamais enregistré ni sélectionné automatiquement et n'est pas une fixture de test.
const KIWIKA_ASSOCIATES = ["Alban", "Sébastien", "Jérôme", "Nicolas", "Matéo", "Anthony"].map((name) => ({ name, role: "Associé" }));


export default function CrewSelector({ value, onChange, onDefaultMembers, disabled }) {
  const [members, setMembers] = useState([]);
  const [draft, setDraft] = useState("");
  const [revision, setRevision] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const callbacks = useRef({ onChange, onDefaultMembers });
  useEffect(() => { callbacks.current = { onChange, onDefaultMembers }; }, [onChange, onDefaultMembers]);
  const mounted = useRef(true);
  const requestRef = useRef(0);
  const readCrew = useCallback(async (prefill = false) => {
    const request = ++requestRef.current;
    setLoading(true); setError("");
    try {
      const data = await localApi("/api/crew", { signal: AbortSignal.timeout(15000) });
      if (!Array.isArray(data.members) || typeof data.revision !== "string") throw new Error("La liste de l’équipe n’a pas pu être vérifiée.");
      if (!mounted.current || request !== requestRef.current) return;
      setMembers(data.members); setDraft(crewDraft(data.members)); setRevision(data.revision);
      callbacks.current.onDefaultMembers(data.members.map((member) => member.name), prefill);
    } catch (problem) {
      if (mounted.current && request === requestRef.current) setError(problem.message || "L’équipe locale est indisponible. Les participants peuvent être saisis manuellement.");
    } finally { if (mounted.current && request === requestRef.current) setLoading(false); }
  }, []);
  useEffect(() => {
    mounted.current = true;
    void readCrew(true);
    return () => { mounted.current = false; requestRef.current++; };
  }, [readCrew]);
  async function save() {
    const request = ++requestRef.current;
    setSaving(true); setError(""); setNotice("");
    try {
      const data = await localApi("/api/crew", { method: "POST", body: JSON.stringify({ members: parseCrewDraft(draft), revision }), signal: AbortSignal.timeout(15000) });
      if (!Array.isArray(data.members) || typeof data.revision !== "string") throw new Error("L’enregistrement de l’équipe n’a pas pu être vérifié.");
      if (!mounted.current || request !== requestRef.current) return;
      setMembers(data.members); setDraft(crewDraft(data.members)); setRevision(data.revision);
      callbacks.current.onDefaultMembers(data.members.map((member) => member.name), true);
      setNotice("Équipe enregistrée dans la mémoire locale. Les anciennes escales gardent leurs participants.");
    } catch (problem) {
      if (mounted.current && request === requestRef.current) setError(problem.message || "Impossible d’enregistrer l’équipe.");
    } finally { if (mounted.current && request === requestRef.current) setSaving(false); }
  }
  const selected = new Set(participantNames(value).map((name) => name.toLocaleLowerCase("fr")));
  function toggle(name, checked) {
    onChange(checked ? mergeParticipants(value, name) : participantNames(value).filter((item) => item.toLocaleLowerCase("fr") !== name.toLocaleLowerCase("fr")).join(", "));
  }
  return <section className="crew-selector" aria-label="Équipe et invités">
    <h4>Participants de l’équipe</h4>
    <p>Les membres sont proposés pour une nouvelle escale. Décochez les absents et ajoutez les invités avant de démarrer.</p>
    {loading ? <p role="status">Lecture de l’équipe…</p> : null}
    {members.length ? <fieldset disabled={disabled || saving || loading}><legend>Membres prévus</legend><div className="crew-members">{members.map((member) => <label key={member.name}><input type="checkbox" checked={selected.has(member.name.toLocaleLowerCase("fr"))} onChange={(event) => toggle(member.name, event.target.checked)} /><span>{member.name}{member.role ? <small>{member.role}</small> : null}</span></label>)}</div><button type="button" onClick={() => onChange(mergeParticipants(value, members.map((member) => member.name).join(", ")))}>Ajouter toute l’équipe</button></fieldset> : !loading ? <p>Aucune équipe enregistrée. Ouvrez « Gérer l’équipe » pour conserver la liste.</p> : null}
    <details><summary>Gérer l’équipe locale</summary>
      <p>Un membre par ligne : Nom | Fonction facultative. Cette liste sert aux prochaines réunions.</p>
      <p><button type="button" disabled={disabled || saving || loading} onClick={() => setDraft(crewDraft([...parseCrewDraft(draft), ...KIWIKA_ASSOCIATES].filter((member, index, all) => all.findIndex((item) => item.name.normalize("NFC").trim().toLocaleLowerCase("fr") === member.name.normalize("NFC").trim().toLocaleLowerCase("fr")) === index)))}>Ajouter la liste publique Kiwika</button> <a href="https://www.kiwika.com/" target="_blank" rel="noopener noreferrer">Voir la source Kiwika</a></p>
      <p>Point de départ : les six associés présentés sur le site au 29 novembre 2026. Complétez les autres membres avant d’enregistrer.</p>
      <label>Liste de l’équipe<textarea value={draft} onChange={(event) => setDraft(event.target.value)} disabled={disabled || saving || loading} rows={6} placeholder="Membre de l’équipe | Fonction" /></label>
      <div className="crew-actions"><button type="button" disabled={disabled || saving || loading || revision === null} onClick={save}>{saving ? "Enregistrement…" : "Enregistrer l’équipe"}</button><button type="button" disabled={disabled || saving || loading} onClick={() => readCrew(false)}>Recharger l’équipe enregistrée</button></div>
    </details>
    {notice ? <p role="status">{notice}</p> : null}
    {error ? <p role="alert">{error}</p> : null}
  </section>;
}
