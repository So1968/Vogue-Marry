# Une réunion : enregistrer, transcrire, ranger

Dans **Escales**, choisissez l’île qui recevra la réunion. Le titre est facultatif :
un titre daté est proposé au démarrage s’il est vide.

Le bloc **Participants** contient deux onglets. **Équipe** permet de choisir des
personnes dans l’annuaire local ; **Invités** ajoute un nom avec Entrée ou Ajouter.
Les étiquettes affichent les personnes prévues et leur croix permet un retrait.
Une personne invitée n’est pas automatiquement inscrite dans l’annuaire. La
présence se choisit pour chaque réunion ; Ajouter toute l’équipe reste disponible.
Les participants ne sont pas obligatoires pour enregistrer.

Au premier lancement, Gérer l’équipe locale permet de conserver sa liste.
Utiliser l’équipe publique Kiwika est une action explicite : elle propose les six
associés présentés sur le site public, à compléter, sans téléchargement de photo.
Les essais automatisés utilisent exclusivement des membres fictifs.

Après Arrêter la réunion, la carte de cette escale apparaît en haut :
1. **Audio sauvegardé** : l’original est finalisé et conservé.
2. **Transcription locale** : le moteur utilise la source déjà sauvegardée.
3. **Document rangé** : la transcription est attachée à la même île et son texte
   est affiché pour relecture.

Le premier traitement peut nécessiter le téléchargement des poids publics du
modèle. La transcription est calculée sur l’ordinateur ; ce parcours n’active pas
le mode cloud. Si le moteur, le téléchargement ou le rangement échoue, l’audio
reste conservé et Reprendre la transcription permet de réessayer. Après
actualisation, une tâche existante est retrouvée sans la relancer aveuglément.

Le texte et les voix restent à confirmer. Le journal se lit comme un document ;
Corriger le journal ouvre son édition. La validation humaine reste distincte du
rangement. Un journal déjà validé est conservé séparément : une transcription
ultérieure ne remplace pas cette version.

Avec Docker, conserver le volume de données et utiliser l’adresse locale
http://127.0.0.1:5173. Le raccourci Ctrl+0 rétablit le zoom normal du navigateur.
