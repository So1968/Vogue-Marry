export function transcriptionHref(meeting) {
  const id = `${meeting.projectSlug}/${meeting.meetingDirName}`;
  return `/transcription?${new URLSearchParams({ meeting: id })}`;
}

export function linkedMeetingId(search) {
  const value = new URLSearchParams(search || "").get("meeting") || "";
  return value.length <= 1024 ? value : "";
}

// Une réponse réseau tardive ne remplace jamais un choix déjà fait à l'écran.
export function initialLinkedMeeting(search, escales, selectionChanged = false) {
  if (selectionChanged) return "";
  const id = linkedMeetingId(search);
  return id && escales.some((escale) => escale.id === id) ? id : "";
}
