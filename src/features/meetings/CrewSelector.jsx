import { useCallback, useEffect, useId, useRef, useState } from "react";
import { localApi } from "../../lib/local-api.js";
import { crewDraft, parseCrewDraft, participantNames, mergeParticipants } from "./crew-model.js";
import "./crew-selector.css";

// Point de départ public, consulté le 29/11/2026 : les six associés, pas un annuaire exhaustif.
// Ce préréglage n'est enregistré que par une action explicite ; il n'est pas une fixture de test.
const KIWIKA_ASSOCIATES = ["Alban", "Sébastien", "Jérôme", "Nicolas", "Matéo", "Anthony"].map((name) => ({ name, role: "Associé" }));

export default function CrewSelector({ value, onChange, guestValue = "", onGuestChange, disabled }) {
  const [members, setMembers] = useState([]);
  const [draft, setDraft] = useState("");
  const [revision, setRevision] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [activeTab, setActiveTab] = useState("team");
  const componentId = useId();
  const teamTabId = componentId + "-team-tab";
  const guestTabId = componentId + "-guest-tab";
  const teamPanelId = componentId + "-team-panel";
  const guestPanelId = componentId + "-guest-panel";
  const guestHelpId = componentId + "-guest-help";
  const tabRefs = useRef({ team: null, guests: null });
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
      if (mounted.current && request === requestRef.current) setError(problem.message || "L’équipe locale est indisponible. Vous pouvez ajouter des personnes dans l’onglet Invités.");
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
    setDraft(crewDraft(combined));
    void save(combined);
  }

  const chosenNames = participantNames(value);
  const selected = new Set(chosenNames.map((name) => name.toLocaleLowerCase("fr")));
  const allSelected = members.length > 0 && members.every((member) => selected.has(member.name.toLocaleLowerCase("fr")));
  const registryDisabled = disabled || saving || loading;

  function addMember(name) {
    if (registryDisabled || !members.some((member) => member.name === name) || selected.has(name.toLocaleLowerCase("fr"))) return;
    onChange(mergeParticipants(value, name));
  }

  function removeMember(name) {
    if (disabled) return;
    onChange(chosenNames.filter((item) => item.toLocaleLowerCase("fr") !== name.toLocaleLowerCase("fr")).join(", "));
  }

  function addGuest() {
    if (disabled || !guestValue.trim()) return;
    onChange(mergeParticipants(value, guestValue));
    onGuestChange("");
  }

  function handleTabKey(event, current) {
    let next;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") next = current === "team" ? "guests" : "team";
    else if (event.key === "Home") next = "team";
    else if (event.key === "End") next = "guests";
    else return;
    event.preventDefault();
    setActiveTab(next);
    tabRefs.current[next]?.focus();
  }

  return <section className="crew-selector" aria-label="Équipe et invités">
    <h4>Participants</h4>
    <p>Choisissez les personnes présentes dans l’équipe ou ajoutez un invité.</p>

    <p className="crew-chosen-title">Participants prévus</p>
    <ul className="crew-selected-list" role="list" aria-label="Participants prévus">
      {chosenNames.map((name) => <li key={name.toLocaleLowerCase("fr")}>
        <span>{name}</span>
        <button type="button" disabled={disabled} aria-label={"Retirer " + name} onClick={() => removeMember(name)}><span aria-hidden="true">×</span></button>
      </li>)}
    </ul>
    {!chosenNames.length ? <p>Aucun intervenant ajouté pour cette réunion.</p> : null}

    <div className="crew-tabs" role="tablist" aria-label="Choix des participants">
      <button type="button" role="tab" id={teamTabId} ref={(node) => { tabRefs.current.team = node; }} aria-selected={activeTab === "team"} aria-controls={teamPanelId} tabIndex={activeTab === "team" ? 0 : -1} onClick={() => setActiveTab("team")} onKeyDown={(event) => handleTabKey(event, "team")}>Équipe</button>
      <button type="button" role="tab" id={guestTabId} ref={(node) => { tabRefs.current.guests = node; }} aria-selected={activeTab === "guests"} aria-controls={guestPanelId} tabIndex={activeTab === "guests" ? 0 : -1} onClick={() => setActiveTab("guests")} onKeyDown={(event) => handleTabKey(event, "guests")}>Invités</button>
    </div>

    <div className="crew-tab-panel" id={teamPanelId} role="tabpanel" aria-labelledby={teamTabId} hidden={activeTab !== "team"}>
      {loading ? <p role="status">Lecture de l’équipe…</p> : null}
      <label className="crew-add-member">Ajouter un intervenant
        <select value="" disabled={registryDisabled || !members.length} onChange={(event) => addMember(event.target.value)}>
          <option value="">{loading ? "Lecture de l’équipe…" : !members.length ? "Enregistrez d’abord l’équipe" : allSelected ? "Toute l’équipe est déjà prévue" : "Choisir dans l’équipe"}</option>
          {members.map((member) => <option key={member.name} value={member.name} disabled={selected.has(member.name.toLocaleLowerCase("fr"))}>{member.name}{member.role ? " — " + member.role : ""}</option>)}
        </select>
      </label>
      {members.length ? <button type="button" disabled={registryDisabled || allSelected} onClick={() => onChange(mergeParticipants(value, members.map((member) => member.name).join(", ")))}>Ajouter toute l’équipe</button> : !loading ? <div className="crew-empty-state">
        <p>Aucune équipe enregistrée. Préparez la liste ci-dessous ou utilisez la liste publique Kiwika, puis choisissez les personnes présentes.</p>
        <button type="button" disabled={registryDisabled || revision === null} onClick={usePublicCrew}>Utiliser l’équipe publique Kiwika</button>
        <p>Point de départ : les six associés du site public au 29 novembre 2026, à compléter avec votre équipe.</p>
      </div> : null}
    </div>

    <div className="crew-tab-panel" id={guestPanelId} role="tabpanel" aria-labelledby={guestTabId} hidden={activeTab !== "guests"}>
      <div className="crew-invite-entry">
        <label>Nom de l’invité
          <input type="text" value={guestValue} disabled={disabled} autoComplete="off" placeholder="Nom de la personne" aria-describedby={guestHelpId} onChange={(event) => onGuestChange(event.target.value)} onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); addGuest(); }
          }} />
        </label>
        <button type="button" disabled={disabled || !guestValue.trim()} onClick={addGuest}>Ajouter</button>
      </div>
      <p id={guestHelpId}>Appuyez sur Entrée ou cliquez sur Ajouter. L’invité est ajouté à cette réunion, sans modifier l’annuaire.</p>
    </div>

    <details><summary>Gérer l’équipe locale</summary>
      <p>Un membre par ligne : Nom | Fonction facultative. L’annuaire est conservé ; la présence se choisit pour chaque réunion.</p>
      <p><button type="button" disabled={registryDisabled} onClick={() => setDraft(crewDraft(withPublicCrew())))}>Ajouter la liste publique Kiwika au brouillon</button> <a href="https://www.kiwika.com/" target="_blank" rel="noopener noreferrer">Voir la source Kiwika</a></p>
      <p>Ce point de départ présente six associés ; il ne constitue pas un annuaire exhaustif.</p>
      <label>Liste de l’équipe<textarea value={draft} onChange={(event) => setDraft(event.target.value)} disabled={registryDisabled} rows={6} placeholder="Membre de l’équipe | Fonction" /></label>
      <div className="crew-actions"><button type="button" disabled={registryDisabled || revision === null} onClick={() => save()}>{saving ? "Enregistrement…" : "Enregistrer l’équipe"}</button><button type="button" disabled={registryDisabled} onClick={readCrew}>Recharger l’équipe enregistrée</button></div>
    </details>
    {notice ? <p role="status">{notice}</p> : null}
    {error ? <p role="alert">{error}</p> : null}
  </section>;
}
