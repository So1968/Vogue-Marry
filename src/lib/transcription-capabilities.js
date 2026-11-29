// La santé décrit une configuration, jamais une recette de modèle ou de microphone.
export function localTranscriptionCapabilities(health) {
  const prerequisitesAvailable = health?.localEngineReady === true;
  const configuredModel = typeof health?.localModel === "string" ? health.localModel.trim() : "";
  return {
    prerequisitesAvailable,
    model: prerequisitesAvailable && configuredModel ? configuredModel : null,
    diarizationConfigured: prerequisitesAvailable
      && health?.pyannoteInstalled === true
      && health?.huggingFaceConfigured === true
      && health?.localDiarizationReady === true,
  };
}
