# Équipe locale et préparation des participants

Dans Escales, ouvrir **Gérer l’équipe locale**. Une ligne correspond à un membre :
`Nom | Fonction facultative`. Enregistrer la liste, puis cocher les personnes
prévues. Les membres de l'équipe sont proposés aux nouvelles réunions.
Le champ Participants reste modifiable ; un champ distinct reçoit les invités
ajoutés avant le démarrage. Les noms sont dédoublonnés avant l'export de l'escale.

Le bouton Kiwika prépare une liste de départ issue du [site public](https://www.kiwika.com/),
consulté le 29 novembre 2026 : six associés, pas toute l'équipe. Il complète le
texte en cours sans retirer les lignes déjà présentes ; il faut ensuite enregistrer.
Aucune requête réseau vers Kiwika ni aucun téléchargement de photo n'est effectué
par ce bouton. Les recettes utilisent exclusivement des membres et voix fictifs.

La liste est dans `VOGUE-MERRY-DONNEES/equipage.json`, hors du dépôt, et fait
partie de la mémoire à sauvegarder. Avec Docker, elle est dans le volume de
données existant. Elle contient noms et fonctions, pas de clé de service.
Les réunions déjà exportées gardent leur propre liste de participants ; modifier
l'équipe ne réécrit ni leurs métadonnées ni leurs audios.

Chaque sauvegarde demande la révision chargée. Si un autre onglet a changé
l'équipe, le serveur refuse l'ancienne révision au lieu d'écraser la nouvelle
liste. Le texte en cours reste affiché. Le bouton Recharger reprend la version
enregistrée ; il remplace le texte du formulaire. Cette cohérence suppose une
seule façade 8010 par mémoire locale, comme l'installation proposée.
Un fichier corrompu ou lié n'est jamais assimilé à une équipe vide.

Pendant l'enregistrement, les participants de l'escale sont figés. Les invités
arrivés après le démarrage et la correction explicite d'une voix absente de cette
liste restent un travail distinct : ne pas attribuer automatiquement une voix
par ordre d'apparition ou simple présence dans l'équipe.
