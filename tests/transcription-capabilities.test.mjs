import test from "node:test";
import assert from "node:assert/strict";
import { localTranscriptionCapabilities } from "../src/lib/transcription-capabilities.js";

test("capacités locales : une configuration absente ou des prérequis indisponibles ne nomment aucun modèle prêt", () => {
  for (const health of [null, undefined, { localEngineReady: false, localModel: "modele_fictif" }]) {
    assert.deepEqual(localTranscriptionCapabilities(health), {
      prerequisitesAvailable: false, model: null, diarizationConfigured: false,
    });
  }
});

test("capacités locales : reprendre le modèle réellement configuré sans valeur de modèle inventée", () => {
  assert.deepEqual(localTranscriptionCapabilities({ localEngineReady: true, localModel: " base " }), {
    prerequisitesAvailable: true, model: "base", diarizationConfigured: false,
  });
  assert.equal(localTranscriptionCapabilities({ localEngineReady: true }).model, null);
});

test("capacités locales : un jeton seul ou un booléen de disponibilité isolé ne configure pas le repérage", () => {
  for (const health of [
    { huggingFaceConfigured: true },
    { localDiarizationReady: true },
    { pyannoteInstalled: true, localDiarizationReady: true },
    { huggingFaceConfigured: true, localDiarizationReady: true },
  ]) {
    assert.equal(localTranscriptionCapabilities({ localEngineReady: true, ...health }).diarizationConfigured, false);
  }
});

test("capacités locales : dépendances et jeton indiquent uniquement une configuration, sans preuve d'inférence", () => {
  const health = {
    localEngineReady: true, localModel: "modele_fictif",
    pyannoteInstalled: true, huggingFaceConfigured: true, localDiarizationReady: true,
    modelsTested: false, modelAccessVerified: false, microphoneTested: false,
  };
  assert.deepEqual(localTranscriptionCapabilities(health), {
    prerequisitesAvailable: true, model: "modele_fictif", diarizationConfigured: true,
  });
  assert.equal(localTranscriptionCapabilities({ ...health, localEngineReady: false }).diarizationConfigured, false);
});
