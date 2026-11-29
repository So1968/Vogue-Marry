# Essai local avec Docker Desktop sous Windows

Cette installation est une option de recette, distincte de l'installation
Windows native. Docker Desktop doit être démarré avec son moteur Linux :
`docker ps` doit afficher un tableau, même vide. Sur un poste professionnel,
utiliser Docker et WSL uniquement dans le cadre des autorisations du poste.

## Télécharger et lancer

Dans PowerShell, télécharger une copie de travail si elle n'existe pas déjà :

```powershell
git clone https://github.com/So1968/Vogue-Marry.git "$HOME\Vogue-Marry-essai"
Set-Location "$HOME\Vogue-Marry-essai"
docker compose up --build -d
docker compose ps
```

Si la copie existe déjà, conserver ses fichiers. Depuis son dossier, vérifier
`git status --short --branch` ; si la branche est `main` et qu'aucune modification
locale n'est présente, exécuter `git pull --ff-only` avant les commandes Compose.
En cas de conflit, ne pas réinitialiser ni supprimer la copie.

La première construction télécharge les images et dépendances. Sa durée dépend
du réseau et du matériel. Lorsque le service est sain, ouvrir
**http://localhost:5173** dans le navigateur Windows. Le micro est celui du
navigateur : autoriser son accès pour cette adresse.

L'image contient Node, Python, FFmpeg et Faster-Whisper pour CPU/int8. Elle ne
requiert pas de FFmpeg natif Windows. Elle n'inclut pas Pyannote : l'attribution
automatique des voix n'est donc pas reçue par cet essai ; les corrections
humaines restent disponibles. L'installation native conserve sa configuration
complète. Le modèle Whisper `base` sert au premier essai ; sa qualité doit être
évaluée sur le texte fictif prononcé, pas assimilée à celle d'un modèle plus gros.

Les poids Whisper ne sont pas inclus dans l'image. La première transcription
locale peut les télécharger ; lancer cette étape avec une connexion autorisée.
Les audios sont traités localement. Aucun jeton ou service cloud n'est activé par
Compose. Un état sain vérifie les prérequis, pas la qualité de reconnaissance.

## Première recette

Créer une île fictive, une escale et un enregistrement de deux minutes avec trois
marqueurs. Écouter l'audio, puis transcrire en mode local. Vérifier corrections,
journal et validations avec la [fiche de réception](RECETTE_CADEAU_WINDOWS.md).
Tester seulement des données fictives jusqu'à la réception.

Cette recette Docker valide une application Linux utilisée depuis Windows.
Elle ne remplace pas une recette d'installation Windows native, ni un test
de longue réunion sur le futur matériel de destination.

## Arrêter et retrouver les données

```powershell
docker compose stop
docker compose start
```

Le volume nommé `vogue-marry-essai_donnees-essai` conserve les projets,
enregistrements, secrets internes et modèles sous le HOME Linux. Ces données
sont distinctes de celles d'une installation native Windows. Les fragments
encore en attente restent dans le profil du navigateur : conserver le même
profil et la même adresse pour leur récupération.

`docker compose down` retire les conteneurs en conservant le volume.
**Ne pas ajouter `-v` ou `--volumes` et ne pas supprimer ce volume dans Docker
Desktop si les données doivent être conservées.** Ce volume n'est pas une
sauvegarde indépendante : voir [la procédure de sauvegarde](SAUVEGARDES_SECURITE.md).
Ne pas déplacer les données actives pendant que les services tournent.

## Diagnostic

```powershell
docker compose ps
docker compose logs --tail 60
docker compose exec vogue-marry node docker/healthcheck.mjs
```

Le dernier contrôle est silencieux en cas de réussite, avec un code de sortie 0.
Avant de partager des journaux, retirer les chemins, noms et contenus privés.

Un seul port est publié, sur 127.0.0.1:5173. Les API 8010 et 8011 restent
internes ; le secret du moteur reste protégé dans le volume Linux. L'image ne
monte ni les dossiers Windows personnels ni le socket Docker. Si 5173 est occupé,
arrêter uniquement l'autre instance Vogue Marry connue avant de relancer ;
ne pas exposer l'application au réseau pour résoudre un conflit.

## Contrôle automatisé

La CI construit l'image puis exécute `node scripts/validate-docker.mjs` avec
un projet Compose et un volume fictifs dédiés. Elle vérifie la passerelle,
les refus d'accès, un WAV synthétique inchangé et lisible par plage, le refus
d'écrasement et la persistance après recréation du conteneur. Elle nettoie
uniquement son volume jetable. Elle ne télécharge aucun poids et ne valide
ni microphone ni transcription réelle.
