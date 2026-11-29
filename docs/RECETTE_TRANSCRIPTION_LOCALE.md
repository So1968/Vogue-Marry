# Recette de transcription locale réelle

La recette Docker CI construit l’image CPU une seule fois. Le premier script
vérifie les accès, les plages audio et la persistance. Le second,
`scripts/validate-local-transcription.mjs`, vérifie une inférence Faster-Whisper
**base / CPU / int8**, comme le modèle par défaut de l’essai Docker.

Le runner produit un WAV français avec **espeak-ng** et un texte entièrement
fictif. Il ne lit aucun microphone, projet utilisateur ou fichier personnel.
Les noms de participants sont fictifs.

Les poids publics sont téléchargés dans un volume neuf **avant** l’introduction
du WAV. Le conteneur applicatif est ensuite démarré avec `--network none`,
aucun port publié et `HF_HUB_OFFLINE=1`. Un client HTTP lancé par `docker exec`
utilise uniquement le loopback du conteneur. L’audio de recette n’est donc pas
envoyé à un moteur distant.

La preuve suit l’ordre :

1. Créer une escale et sauvegarder ses fragments.
2. Refuser la transcription tant que l’original n’est pas finalisé.
3. Finaliser, puis transcrire par la vraie API locale.
4. Vérifier des segments non vides et plusieurs mots français attendus, sans
   exiger une transcription identique mot à mot.
5. Retrouver la transcription dans le journal du projet sélectionné, encore
   **à relire**, et vérifier le SHA-256 de l’audio original.
6. Recréer le conteneur sur ce seul volume de test, retrouver le job terminé
   et réutiliser le résultat en cache sans changer le journal ni l’audio.

La sortie `RESULTAT_INFERENCE_LOCALE` est produite seulement après ces
assertions. En cas d’échec, la CI échoue et les logs du conteneur fictif sont
affichés. Les conteneurs et le volume portent un identifiant unique créé
par le script ; ils sont nettoyés sans toucher à l’installation d’essai.

Cette recette ne valide pas le microphone Windows, Pyannote, la qualité
d’une réunion réelle, ni le mode cloud. Le diagnostic de prérequis de
l’application conserve ses propres indicateurs : une exécution CI ne
certifie pas automatiquement les modèles installés sur un autre ordinateur.

Pour la lancer sur un ordinateur de développement disposant de Docker, Node
et espeak-ng :

```sh
docker compose build
node scripts/validate-local-transcription.mjs
```

La première étape nécessite un accès au registre et aux paquets. Le script
nécessite ensuite un accès aux poids publics pour son conteneur de préparation ;
l’inférence elle-même est isolée du réseau.
