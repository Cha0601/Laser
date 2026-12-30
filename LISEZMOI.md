# Éclat V2.0.0 · mise à jour de ton application IPL

**Projet GitHub : `laser`. Même application, même adresse, même base IndexedDB `eclat-ipl`.**

## Avant toute chose : protéger tes données
1. Sur ton iPad, ouvre **Éclat V1 depuis son icône sur l'écran d'accueil**.
2. Va dans **Réglages → Sauvegarder (fichier JSON)**.
3. Choisis **Enregistrer dans Fichiers**, idéalement dans iCloud Drive, et vérifie que le fichier existe.
4. **Ne supprime pas l'icône Éclat et ne crée pas un nouveau dépôt GitHub.**

## Installer V2 depuis l'iPad
1. Télécharge `laser-v2.0.0.zip` et touche-le dans l'app **Fichiers** pour le décompresser.
2. Ouvre ton dépôt GitHub **laser** dans Safari.
3. Touche **Add file → Upload files** et sélectionne **tous les fichiers à l'intérieur du dossier `laser`**. Ils doivent arriver à la racine du dépôt, au même niveau que `index.html`.
4. Touche **Commit changes**. Les fichiers existants sont remplacés, les nouveaux fichiers `corps-face.png` et `corps-dos.png` sont ajoutés.
5. Attends la coche verte dans **Actions**. Dans Safari, ouvre l'adresse habituelle de ton appli suivie de `/version.json` : elle doit afficher **2.0.0**.
6. Ouvre **Éclat depuis l'icône existante** sur l'écran d'accueil. Si un bandeau **« Nouvelle version prête »** apparaît, touche **Mettre à jour**. Sinon, ferme complètement l'appli puis rouvre-la.
7. Dans **Réglages**, vérifie **Version installée : 2.0.0** et **Version des données : 2**.
8. Ouvre **Page de tests** : tu dois obtenir **51 / 51 tests réussis**. Vérifie tes anciennes séances et ton rappel à 18 h.

**Publication ≠ installation** : la coche verte GitHub prouve seulement que le site est publié. La version affichée dans Réglages confirme que ton iPad a chargé la nouvelle version. La mise à jour ne remplace pas la base de données locale. Une migration V1→V2 ajoute la gestion des événements et conserve zones, séances, réglages et historiques.

## Nouveautés V2
- **Mon corps** : illustration anatomique de face et de dos, points interactifs par zone, couleurs du programme ou des observations de repousse. Les points ouvrent les fiches des zones. Il s'agit d'une visualisation indicative, pas d'un diagnostic.
- **Calendrier enrichi** : bouton **＋ Événement**, catégories indisponibilité, soleil, plage/vacances, bronzage, autre. Les événements se modifient et se suppriment en touchant leur date dans le calendrier.
- **Indisponibilité complète** : toutes les zones sont décalées au prochain jour disponible ; les phases ne sont pas mises en pause. Aucun rattrapage en double. Les dates futures de l'export .ics tiennent compte des indisponibilités.
- **Soleil** : avertissements pour les 48 h après une séance et pour le bronzage. Les événements soleil/plage ne bloquent pas automatiquement les séances : vérifie la notice et reporte manuellement si la peau n'est pas adaptée.
- **Bilan de fin de séance** : résumé du niveau, de la douleur, de la réaction, de la recommandation et de la prochaine date. Tu peux toujours modifier ou supprimer une séance depuis **Zones → zone → Historique**.
- **Règle de rougeur** : légère rougeur passagère = maintien du niveau, pas de hausse automatique.
- **Logo** : éclat plus fin dans les tons caramel de Tricot. Le nom reste Éclat.

## Sauvegarde / restauration
- **Réglages → Sauvegarder** : le JSON V2 contient aussi les événements.
- **Réglages → Restaurer** : accepte les sauvegardes V1 et V2. Une sauvegarde V1 est migrée automatiquement vers le format V2.
- La restauration **remplace** les données en cours. Sauvegarde avant de restaurer.
- Les données sont uniquement dans l'application de l'écran d'accueil de ton iPad. Ne supprime pas l'application ou les données de Safari sans une sauvegarde JSON vérifiée.

## Export Calendrier
1. Réglages → **Exporter mes prochaines séances**.
2. Enregistre `seances-ipl.ics` dans Fichiers, puis importe-le dans l'app Calendrier (ou ouvre-le depuis Mail si nécessaire).
3. **Refais l'export quand une séance ou une indisponibilité change.** Pour éviter les doublons, utilise un calendrier IPL dédié et remplace les anciens événements.
4. Ton heure de rappel personnalisée (18 h) est conservée dans les réglages existants.

## Sécurité
Les conseils sont issus des informations publiques d'Ulike et ne remplacent jamais la notice officielle de ton Air 2. L'application n'est pas un dispositif médical. Ne traite pas une peau bronzée, brûlée ou irritée. Pour une réaction importante ou persistante, arrête et demande un avis médical.

## Tests effectués
- 51 tests automatisés dans Chromium (dont stockage dans une base de test séparée) : dates, phases, adaptation, sauvegarde/restauration, migration V1→V2, événements, indisponibilités, export .ics.
- Parcours navigateur : ouverture de Mon corps, changement face/dos, ajout d'une indisponibilité, conservation après rechargement, sauvegarde JSON.
- **Non testé sur un véritable iPad** : Safari iPadOS, installation depuis GitHub Pages, partage natif JSON/.ics, comportement de l'icône après publication. À valider sur ton appareil.

## Sources des visuels
Visual in this file was generated with Microsoft Copilot. Les illustrations de face et de dos et le motif du logo sont des visuels synthétiques, non des photographies.

## Historique
- V1.0.0 : première application.
- V2.0.0 : corps interactif, calendrier enrichi, indisponibilités, bilan amélioré, migration des données.
