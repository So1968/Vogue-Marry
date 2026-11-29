# Équipe locale et participants d’une réunion

Le bloc Participants est décrit dans [le parcours réunion](PARCOURS_REUNION.md).
L’annuaire local et la présence à une réunion sont distincts : enregistrer ou
recharger l’équipe ne sélectionne personne automatiquement.

Dans Équipe, choisir un nom dans Ajouter un intervenant ou utiliser Ajouter toute
l’équipe. Dans Invités, saisir un nom puis appuyer sur Entrée ou Ajouter.
Les étiquettes se retirent avec leur croix. Les invités restent propres à la
réunion, sans modifier l’annuaire. Une saisie invitée encore en cours est aussi
prise en compte au démarrage pour ne pas perdre un nom.

Gérer l’équipe locale conserve une ligne par membre : Nom | Fonction facultative.
La sauvegarde exige la révision chargée ; un conflit d’onglets est refusé et le
brouillon reste affiché. Recharger l’équipe enregistrée remplace ce brouillon.
Cette cohérence suppose une seule façade principale par mémoire locale.

Utiliser l’équipe publique Kiwika enregistre explicitement une liste de départ
issue du [site public](https://www.kiwika.com/), consulté le 29 novembre 2026 :
six associés, pas toute l’équipe. Le bouton fusionne un éventuel brouillon
existant. Aucune requête vers Kiwika ni photo n’est téléchargée par l’application.
Les recettes utilisent des membres fictifs et ne cliquent pas ce préréglage réel.

Le fichier VOGUE-MERRY-DONNEES/equipage.json est hors du dépôt et compris dans la
mémoire à sauvegarder. Docker le conserve dans le volume de données existant.
Un fichier corrompu ou lié n’est jamais assimilé à une équipe vide. Modifier
l’annuaire ne réécrit ni les participants ni les audios des anciennes escales.

Pendant l’enregistrement, les participants de cette escale restent figés.
L’arrivée d’une personne après le démarrage et la confirmation d’une nouvelle
voix absente de la liste restent un travail distinct. Une voix n’est jamais
attribuée par simple présence dans l’équipe ou ordre d’apparition.
