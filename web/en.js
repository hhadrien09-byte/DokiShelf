'use strict';
// Local UI strings only. Keep the model, option values, user input and catalog intact.
(() => {
 const table = new Map(`
Vérifie la source avant de continuer. L’archive sera importée sans lancer le jeu.|Check the source first. The archive will be imported without starting the game.
Marque-page|Bookmark
Ajouter trois souhaits|Add three mods to your wishlist
Archiviste|Archivist
Étiqueter dix fiches|Tag ten listings
Importer ZIP / RAR|Import ZIP / RAR
Toutes les pages|All pages
Mon profil|My profile
Entretien|Maintenance
Ce soir|Tonight
Cercle|Circle
Cinéma|Cinema
Fiche du catalogue|Listing
Mon espace|My space
Personnaliser|Customize
Accueil|Home
Mes listes|My lists
Calendrier|Calendar
Coffre|Vault
Bibliothèque|Library
Activité|Activity
Mon espace|My space
Découvrir|Discover
Paramètres|Settings
Fermer le lanceur|Quit launcher
Navigation DokiShelf|DokiShelf navigation
Dépose tes archives ZIP ou RAR|Drop ZIP or RAR archives here
Les mods seront extraits dans des dossiers séparés.|Mods will be extracted into separate folders.
Importation du mod…|Importing mod…
Préparation des fichiers|Preparing files
Le lanceur ne répond plus. Relance-le.|The launcher stopped responding. Restart it.
Erreur inattendue.|Unexpected error.
Dernière mise à jour installée :|Last update installed
Dernière mise à jour interrompue :|Last update interrupted
Utilise uniquement une archive DokiShelf provenant d’une source de confiance. Ferme les mods et attends la fin des téléchargements avant d’installer.|Only use DokiShelf packages from a trusted source. Close all mods and let downloads finish first.
↑ Importer le ZIP de mise à jour|↑ Import update ZIP
Réinstaller DokiShelf|Reinstall DokiShelf
Mettre à jour DokiShelf|Update DokiShelf
Le launcher redémarrera automatiquement. Le contrôle des fichiers ne certifie pas l’auteur du ZIP : n’installe que les versions que tu connais.|The launcher will restart automatically. File checks cannot certify the ZIP creator. Install only trusted releases.
Annuler|Cancel
Installer et redémarrer|Install and restart
Choisis un ZIP de mise à jour.|Choose an update ZIP.
Vérification de la mise à jour…|Checking update…
Installation de DokiShelf|Installing DokiShelf
Le launcher va redémarrer. Ne ferme pas la fenêtre de commande.|The launcher will restart. Keep the command window open.
Logo de l’application Discord|Discord app logo
Image personnalisée|Custom image
Clé d’asset ou URL HTTPS|Asset key or HTTPS URL
Les images locales de tes mods ne sont pas envoyées sur Internet. Pour utiliser ton propre logo, ajoute-le aux assets de ton application Discord ou renseigne une URL publique.|Local mod images stay on your device. Add your logo to your Discord application assets or use a public URL.
Temps de jeu total|Total playtime
Chronomètre de la session|Session timer
Bouton vers la page de téléchargement|Download page button
Texte du bouton|Button text
Une illustration publique est associée à ce mod.|This mod has public artwork.
Aucune illustration publique enregistrée : le launcher tentera de la trouver depuis sa page. Sinon, l’image par défaut sera utilisée.|No public artwork saved. The launcher will check the mod page and use the default image if needed.
Par défaut : page source du mod|Defaults to the mod source page
Voir l’image publique ↗|View public image ↗
Écart|Difference
Genres|Genres
Personnages|Characters
Durées|Lengths
Développeurs|Developers
Évalue des mods et renseigne leurs métadonnées.|Rate mods and fill in their metadata.
Les moyennes basées sur un ou deux mods sont peu fiables. Un mod peut appartenir à plusieurs catégories.|Averages based on one or two mods are unreliable. Mods may belong to multiple categories.
Prédictions évolutives|Prediction history
Première estimation enregistrée avant ton évaluation. Les prochaines recommandations s’adaptent à tes retours.|First estimate saved before your rating. Future recommendations adapt to your feedback.
Écart moyen absolu|Mean absolute error
Estimations enregistrées|Saved predictions
Prédit|Predicted
Ta note|Your rating
Note sur 10 un mod pour lequel DokiShelf avait enregistré une prédiction. Les notes anciennes ne sont pas comparées rétroactivement.|Rate a mod with an existing prediction out of 10. Previous ratings are excluded.
Très court|Very short
Court|Short
Moyen|Medium
Très long|Very long
Complet|Full release
Démo|Demo
En développement|In development
Annulé|Cancelled
Démo abandonnée|Discontinued demo
Indisponible|Unavailable
Durée inconnue|Unknown length
Estimation|Estimate
Terminé|Completed
Fiche personnelle et métadonnées|Personal details and metadata
Les informations manquantes restent modifiables.|You can add missing details at any time.
Auteur|Author
Inconnu|Unknown
Inconnue|Unknown
Facultatif|Optional
Indique une durée ou une catégorie.|Enter a length or a category.
Complet, démo…|Full release, demo…
Page officielle / source|Official page / source
Suivi manuel sans spoiler. Aucun script du jeu n’est modifié.|Manual spoiler-free tracking. Game scripts stay unchanged.
+ Autre fin|+ Another ending
Indique un entier positif.|Enter a positive whole number.
Nombre de mods par note entière|Mods per whole-number rating
Le plus joué|Most played
À venir|Upcoming
À déterminer|To be announced
Sortie|Release
Port Android|Android port
Référencé|Listed
Non renseigné|Unspecified
Notes supplémentaires|Additional notes
Texte du catalogue communautaire, dans sa langue d’origine.|Original text from the community catalog.
Consulter la ligne du tableau ↗|View spreadsheet row ↗
Date de sortie|Release date
Statut|Status
Durée|Length
Personnages / focus|Characters / focus
Téléchargement PC|PC download
Auteur inconnu|Unknown author
Page du mod ↗|Mod page ↗
‹ Précédent|‹ Previous
Suivant ›|Next ›
Aucun résultat|No results
Ajoute une fiche à partir d’une page DokiMods ou DDMC ou cherche sur le catalogue en ligne.|Add a DokiMods or DDMC page or search the online catalog.
Téléchargements|Downloads
Les archives ZIP et RAR sont automatiquement importées, jamais lancées.|ZIP and RAR archives are imported automatically. Games only run when you launch them.
+ Ajouter un lien|+ Add link
En attente|Queued
Téléchargement|Downloading
Extraction et import|Extracting and importing
Importé|Imported
Erreur|Error
Confirmation nécessaire|Confirmation required
Ouvrir le lien ↗|Open link ↗
Importer ZIP / RAR|Import ZIP / RAR
Aucun téléchargement en cours.|No downloads in progress.
Liste complète ↗|Full list ↗
Titre, auteur, personnage…|Title, author, character…
Personnage|Character
Tous les personnages|All characters
Tous les genres|All genres
Tous les statuts|All statuses
Tri|Sort
Recommandés|Recommended
Nom A–Z|Name A–Z
Chercher le titre en ligne|Search title online
Masquer importés|Hide imported mods
Ajouter une fiche par URL|Add a mod by URL
Récupérer|Fetch
Catalogue|Catalog
Recherche des sources de téléchargement…|Looking for download sources…
Lien HTTPS du fichier|HTTPS file URL
Lien ZIP/RAR, MediaFire, Google Drive…|ZIP/RAR link, MediaFire, Google Drive…
Un lien nécessitant une identification ou une confirmation doit être ouvert dans le navigateur.|Links requiring sign-in or confirmation must be opened in your browser.
Télécharger et importer|Download and import
Ouvrir pour télécharger ↗|Open download page ↗
Importer le ZIP / RAR téléchargé|Import downloaded ZIP / RAR
Lien|Link
Téléchargement dans le navigateur|Browser download
Import automatique disponible|Automatic import available
Aucun lien exploitable détecté. Ouvre la page du mod ou colle un lien direct.|No usable links. Open the mod page or paste a direct link.
Dossier Drive|Drive folder
Télécharger le dossier et importer|Download and import folder
Télécharger la version choisie|Download selected version
‹ Retour|‹ Back
PC probable|Likely PC
Plateforme non précisée|Platform unknown
Mobile probable|Likely mobile
Autre plateforme|Other platform
Dossier|Folder
Choisis une archive ZIP/RAR ou ouvre un sous-dossier PC.|Choose a ZIP/RAR archive or open a PC subfolder.
Impossible de lire ce dossier.|Cannot read this folder.
Choisis la version PC directement dans le dossier public.|Select the PC version from the public folder.
Dossier principal|Root folder
Ce site utilise son propre téléchargement. Ouvre le lien, puis importe le ZIP ou RAR obtenu.|This site handles downloads directly. Open the link, then import the downloaded ZIP or RAR.
Télécharge une archive publique ZIP ou RAR. Une confirmation de l’hébergeur peut être nécessaire.|Download a public ZIP or RAR. The host may require confirmation.
Scénario|Story
Musique|Music
Graphismes|Visuals
Émotions|Emotional impact
Qualité de la fin|Ending quality
Rythme|Pacing
Notes détaillées|Detailed ratings
Chaque critère est facultatif. Moyenne indépendante de la tier list.|Every category is optional. This average is independent of the tier list.
Utiliser la moyenne comme note globale|Use average as overall rating
Chaque note détaillée doit être entre 0 et 10.|Each rating must be between 0 and 10.
Nouveau membre|New member
XP historiques|Lifetime XP
Tous|All
Débloqués|Unlocked
À obtenir|Locked
Épique|Epic
Légendaire|Legendary
Commun|Common
Aucun succès dans cette catégorie.|No achievements in this category.
Analyse|Analysis
Carte des routes|Route map
Galerie CG|CG gallery
Musiques|Soundtrack
Communauté|Community
Durée de lecture|Reading time
Chapitres identifiés|Chapters identified
Non identifiés|Unknown
Menus de choix|Choice menus
Réponses possibles|Possible answers
Fins potentielles|Possible endings
Non identifiées|Unknown
Dialogues détectés|Dialogue lines found
Illustrations CG|CG artwork
Pistes audio|Audio tracks
Protection anti-spoiler activée|Spoiler protection enabled
Ordre des fichiers, pas forcément celui de l’histoire.|File order may differ from story order.
Début du mod|Start of mod
Étape masquée|Hidden step
Contenu non découvert|Undiscovered content
Masquer|Hide
Marquer découverte|Mark as discovered
← Précédent|← Previous
Suivant →|Next →
Grille|Grid
Piste|Track
Choisis une piste|Select a track
Liste des pistes|Track list
Analyse impossible|Analysis failed
Explorateur du mod|Mod explorer
↻ Réanalyser|↻ Rescan
Impossible de lire ce format ou ce fichier avec ton navigateur.|Your browser cannot play this file or format.
Noël|Christmas
Saint-Valentin|Valentine’s Day
Thèmes saisonniers automatiques|Automatic seasonal themes
Noël, Halloween et Saint-Valentin selon le calendrier.|Christmas, Halloween and Valentine’s Day based on the date.
Animations du launcher|Launcher animations
Signature, transitions et apparition des cartes.|Signature, transitions and card animations.
Page actualisée|Page refreshed
Relevé enregistré|Saved result
Dernière lecture de la page|Last page check
Moyenne Backloggd|Backloggd average
Même note|Same rating
Petit échantillon : interprète cette moyenne avec prudence.|Small sample. Treat this average with caution.
Voir la fiche source ↗|View source page ↗
Ce mod ne possède pas encore de note vérifiée dans DokiShelf. Les absences de données ne sont pas remplacées par une estimation.|This mod has no verified rating yet. Missing ratings are left blank.
Fiche Backloggd exacte du mod|Exact Backloggd mod URL
Le titre, la moyenne et le nombre de votes doivent être identifiables.|The title, average and vote count must be identifiable.
Rechercher sur Backloggd ↗|Search Backloggd ↗
À faire|Backlog
En cours|In progress
Terminés|Completed
Ma progression|My progress
Fins|Endings
Archivé|Archived
DDLC requis|DDLC required
Autonome|Standalone
DDLC prêt|DDLC ready
Temps de jeu|Playtime
DDLC de base requis|Base DDLC required
Certains mods nécessitent une copie originale.|Some mods require an original copy.
Configurer|Set up
Trier la collection|Sort collection
Ordre initial|Original order
Derniers imports|Recent imports
Meilleures notes|Highest rated
Vue en liste|List view
Vue en grille|Grid view
Gérer les logos, métadonnées et scripts|Manage logos, metadata and scripts
Gérer|Manage
Clique sur un mod pour ouvrir sa fiche.|Select a mod to view its details.
Durée restante et recommandations|Remaining time and recommendations
Ta collection commence ici|Start your collection
Dépose tes archives ZIP ou RAR ici ou utilise « Importer ZIP / RAR » en haut de la fenêtre.|Drop ZIP or RAR archives here or use “Import ZIP / RAR” at the top.
Glisse les logos ou double-clique sur un mod pour ouvrir sa fiche.|Drag logos or double-click a mod to open its details.
⚙ Modifier les tiers|⚙ Edit tiers
↓ Exporter en PNG|↓ Export PNG
Déposer ici|Drop here
Rechercher les logos|Find logos
Relance la détection pour tous les mods. Les logos manuels sont conservés.|Scan all mods again. Manually selected logos are preserved.
Actualiser les métadonnées|Refresh metadata
Complète les fiches avec les informations connues.|Fill in missing details using known information.
Analyser les scripts|Analyze scripts
Actualise les durées, choix, routes et médias détectés.|Refresh detected lengths, choices, routes and media.
Lancer|Launch
DDLC de base|Base game
Les mods complets démarrent directement. Les autres, même avec leur propre moteur Ren’Py, utilisent les fichiers originaux de DDLC manquants, sans modifier Steam.|Complete mods launch directly. Other mods use original DDLC files as needed, even if they have their own Ren’Py engine. Your Steam copy stays unchanged.
⇧ Importer le ZIP original|⇧ Import original ZIP
Obtenir DDLC gratuitement|Get DDLC free
Ou dossier DDLC propre sur ton PC|Or a clean DDLC folder on your PC
Utiliser|Use
Utilise une installation originale et non modifiée. Le lanceur en crée sa propre copie.|Choose an unmodified original installation. The launcher creates its own copy.
Stockage|Storage
La bibliothèque, les ZIP extraits, les logos et les classements sont conservés dans le dossier suivant.|The following folder contains the library, extracted ZIPs, logos and rankings.
Ouvrir le dossier|Open folder
Tu peux sauvegarder ce dossier entier pour transférer ta collection sur un autre PC. Ne déplace pas les mods pendant qu'ils sont ouverts.|Back up this entire folder to move your collection to another PC. Close running mods before moving them.
Importation|Import
Formats : fichiers ZIP contenant un mod DDLC Windows autonome, un dossier|Supported ZIP contents include a standalone Windows DDLC mod, a folder
Le lanceur ne lance aucune application pendant l'importation. N'ouvre que les mods dont tu connais la provenance.|Imports never start applications. Only open mods from trusted sources.
Apparence|Appearance
Jeux et stockage|Games and storage
Discord et intégrations|Discord and integrations
Maintenance et mise à jour|Maintenance and updates
Rapports de plantage|Crash reports
Copie locale des nouveaux journaux d’erreur.|Local copies of new error logs.
Partage le nom du mod et le temps de session sur Discord.|Share the mod name and session time on Discord.
Fonctions du lanceur|Launcher features
Aucun script ajouté en jeu. Les mods conservent leurs menus et sauvegardes d’origine.|No in-game scripts added. Mods keep their original menus and saves.
Crée une application nommée DokiShelf dans le|Create an app named DokiShelf in the
portail Discord|Discord portal
Identifiant de ton application|Your application ID
Historique et succès toujours locaux. Les anciens ajouts en jeu sont retirés automatiquement au démarrage du lanceur.|History and achievements stay local. Legacy in-game additions are removed automatically on startup.
Enregistrer les réglages|Save settings
Vérifier et retirer les anciens scripts|Check and remove legacy scripts
Fonctions du lanceur pour ce mod|Launcher features for this mod
À appliquer au prochain lancement. Par défaut : réglages globaux.|Applies on next launch. Uses global settings by default.
Réglages globaux|Global settings
Activé|Enabled
Désactivé|Disabled
Démarrage|Starting
En jeu|Playing
Fermé|Closed
Interrompu|Interrupted
Mes sessions|My sessions
Aucun temps de jeu enregistré.|No recorded playtime.
Diagnostic|Diagnostics
Tes prochaines sessions apparaîtront ici, même si tu fermes le launcher pendant une partie.|Your next sessions will appear here even if you close the launcher while playing.
Vue d’ensemble|Overview
Mes goûts|My preferences
Succès|Achievements
Historique|History
Diagnostic du mod|Mod diagnostics
Journal local. Il peut contenir des chemins personnels et des éléments de l’histoire.|Local log. May contain personal file paths and spoilers.
Exporter le rapport|Export report
Détails|Details
À classer|Unranked
Ton avis|Your review
Tes impressions, points forts, fin…|Your impressions, highlights, ending…
Exécutable|Executable
Général|General
Infos et fins|Details and endings
Monter|Move up
Descendre|Move down
Supprimer|Delete
+ Ajouter|+ Add
Enregistrer|Save
Erreur de transfert.|Transfer error.
Réponse illisible.|Invalid response.
Transfert interrompu.|Transfer interrupted.
Sélectionne un fichier ZIP.|Choose a ZIP file.
Sélectionne une archive ZIP ou RAR.|Choose a ZIP or RAR archive.
Configuration de DDLC…|Setting up DDLC…
DDLC de base prêt.|Base game ready.
Configure une copie propre de DDLC avant de lancer ce mod.|Set up a clean copy of DDLC before launching this mod.
Lancement du mod…|Launching mod…
La tier list est trop grande pour une seule image.|The tier list is too large for one image.
Export impossible.|Export failed.
Importe un mod pour commencer.|Import a mod to start.
Recherche des logos…|Finding logos…
Préparation|Preparing
Recherche…|Searching…
Aucun autre logo identifiable. Tu peux importer une image manuellement.|No other logos found. You can import an image manually.
Logo sélectionné et protégé des réanalyses automatiques.|Selected logo protected from automatic rescans.
Indique le lien de la fiche Backloggd.|Enter the Backloggd URL.
Note communautaire actualisée.|Community rating updated.
Actualiser|Refresh
Ouvrir les outils sans enregistrer tes modifications ?|Open tools without saving changes?
Renseigne au moins un critère.|Rate at least one category.
Tu as déjà découvert ce contenu ? Son nom ou le texte du choix pourra être révélé.|Already discovered this content? Its name or choice text may be revealed.
Écris le titre exact du mod dans la recherche.|Enter the exact mod title in the search box.
Fiche trouvée.|Mod found.
Colle la page DokiMods.|Paste the DokiMods URL.
Fiche ajoutée au catalogue.|Added to catalog.
Indique le lien de téléchargement.|Enter the download URL.
Choisis la version à télécharger.|Select a version to download.
Google Drive indique ne pas pouvoir analyser un ou plusieurs gros fichiers. Continue uniquement si tu fais confiance à leur provenance. Aucun fichier ne sera lancé automatiquement. Continuer ?|Google Drive cannot scan one or more large files. Only proceed if you trust their source. No files will run automatically. Continue?
Réglages enregistrés. Appliqués au prochain lancement.|Settings saved. They will apply on next launch.
Fermer sans enregistrer les modifications ?|Close without saving changes?
Ferme les mods encore lancés.|Close all running mods.
Utiliser le logo du tableau à la place du logo local ?|Replace the local logo with the catalog logo?
Logo du catalogue sélectionné.|Catalog logo selected.
Entre un nom de mod.|Enter a mod name.
Entre une note entre 0 et 10.|Enter a rating between 0 and 10.
Mod enregistré.|Mod saved.
Mod supprimé.|Mod deleted.
Indique le dossier de DDLC.|Enter the DDLC folder.
Copie de DDLC…|Copying DDLC…
Préparation du jeu de base|Preparing base game
Les mods de cette ligne retourneront dans « À classer ». Continuer ?|Mods in this tier will return to Unranked. Continue?
Tier list mise à jour.|Tier list updated.
Image exportée.|Image exported.
Logo mis à jour.|Logo updated.
Fermer DokiShelf ? Les mods ouverts continueront à fonctionner.|Quit DokiShelf? Running mods will stay open.
Autres|Other
Choisir un mod|Select a mod
Choisir un mod…|Select a mod…
Rien pour le moment.|Nothing yet.
Mes collections|My collections
Créer|Create
Ajouter|Add
À jouer ensuite|Up next
Retirer|Remove
Roulette des mods|Mod roulette
Tirer un mod au hasard|Pick a random mod
Retirer de la file|Remove from queue
Ajouter à la file|Add to queue
Jouer|Play
Note globale|Overall rating
Sélectionne deux mods différents.|Select two different mods.
Comparer deux mods|Compare two mods
Tournoi de tes favoris|Favorites tournament
Choisis un vainqueur à chaque duel. Le résultat ne modifie pas ta tier list.|Choose a winner in each duel. Your tier list stays unchanged.
Démarrer un tournoi de mods terminés|Start a tournament of completed mods
Nouveau tournoi|New tournament
Passer au tour suivant|Next round
Recommencer|Start over
Tier list par personnage|Tier list by character
Top 10 par note|Top 10 by rating
Historique des classements|Ranking history
Calendrier de lecture|Reading calendar
Moins|Less
Plus|More
365 derniers jours · temps des sessions enregistrées et manuelles.|Last 365 days · recorded and manual session time.
Récap annuel|Year in review
Records personnels|Personal records
Évolution des notes|Rating history
Souvenirs de lecture|Reading memories
Corriger le temps de jeu|Adjust playtime
Ajoute les minutes non comptées. Les sessions manuelles peuvent être supprimées.|Add missing minutes. Manual sessions can be deleted.
Importer une bannière|Import banner
Retirer la bannière|Remove banner
Vérification indisponible.|Check unavailable.
Version du mod|Mod version
Vérifier la page source|Check source page
Restaurer|Restore
Compresser ce mod|Compress mod
Désactiver|Disable
Activer|Enable
Gestion d’un mod|Manage a mod
Mises à jour disponibles|Available updates
Vérifier|Check
Doublons possibles|Possible duplicates
Sauvegarde globale|Full backup
Créer une sauvegarde ZIP|Create backup ZIP
Ouvrir la bibliothèque|Open library
Le ZIP est créé dans Bibliotheque/backups. Le dossier AppData/RenPy peut contenir les sauvegardes d’autres jeux : coche uniquement si tu souhaites aussi les sauvegarder localement.|The ZIP is created in Bibliotheque/backups. AppData/RenPy may contain saves from other games. Select this only if you want to back them up locally too.
Cache des téléchargements|Download cache
Vider le cache|Clear cache
Prête à réimporter|Ready to reimport
Reprise possible|Can resume
Réimporter|Reimport
Reprendre|Resume
Organisation|Organization
Comparaisons|Comparisons
Classements|Rankings
Statistiques|Statistics
Outils|Tools
Aucun mod non terminé.|No unfinished mods.
Bannière enregistrée.|Banner saved.
Nouveau nom|New name
Supprimer uniquement cette collection ? Les mods restent installés.|Delete this collection only? Mods will stay installed.
Retirer cette session ajoutée manuellement ?|Remove this manual session?
Une version plus récente a été détectée.|A newer version was found.
Version comparée : à jour.|Version checked and up to date.
La page ne fournit pas de version comparable.|The page has no comparable version.
Il faut deux mods terminés.|Two completed mods are required.
Recommencer le tournoi ?|Restart tournament?
Créer et vérifier une archive locale, puis retirer les fichiers extraits ? Le mod sera restauré au lancement.|Create and verify a local archive, then remove extracted files? The mod will be restored on launch.
Restaurer les fichiers extraits du mod ?|Restore extracted mod files?
Créer une copie ZIP locale de la bibliothèque ? Cela peut prendre plusieurs minutes et beaucoup de place.|Create a local ZIP of the library? This may take several minutes and substantial disk space.
Supprimer les téléchargements mis en cache ? Les mods installés restent intacts.|Clear cached downloads? Installed mods will stay intact.
Retirer uniquement la bannière ?|Remove only the banner?
Opération en cours|Working
Ne ferme pas DokiShelf pendant la vérification des fichiers.|Keep DokiShelf open while files are checked.
Enregistré.|Saved.
`.trim().split('\n').map(line=>line.split('|')));
 for(const line of `
Mise à jour de DokiShelf|DokiShelf update
Installe les prochains ZIP du launcher directement ici.|Install future launcher ZIPs here.
✓ Bibliothèque préservée|✓ Library preserved
✓ Vérification du ZIP|✓ ZIP verification
✓ Copie de secours des fichiers|✓ File backup
Le ZIP a passé les contrôles d’intégrité.|The ZIP passed integrity checks.
Relance DokiShelf|Restart DokiShelf
Si la nouvelle fenêtre ne s’est pas ouverte, relance Lancer DokiShelf.cmd. Ne supprime pas Bibliotheque.|If the new window did not open, run Lancer DokiShelf.cmd again. Keep the Bibliotheque folder.
Personnaliser Rich Presence|Customize Rich Presence
Grande image|Large image
Image personnalisée / de secours|Custom / fallback image
Ligne principale|Primary line
Ligne secondaire|Secondary line
Variables :|Variables
. Le compteur de session utilise l’horodatage Discord.|. The session timer uses Discord timestamps.
Image et lien Discord de ce mod|Discord image and link for this mod
Prédiction initiale|Initial prediction
Analyse de tes goûts|Taste analysis
Selon les genres, personnages et notes de tes mods déjà évalués.|Based on genres, characters and your previous ratings.
Temps restant dans ta bibliothèque|Remaining library playtime
Informations du catalogue communautaire|Community catalog information
Catégorie de durée|Length category
État du projet|Project status
Fins obtenues|Endings reached
Date de fin|Completion date
Moments et musiques préférés|Favorite moments and music
Points forts et points faibles|Strengths and weaknesses
Répartition des notes|Rating distribution
Récapitulatif mensuel|Monthly recap
Ton activité du mois|Your month in review
Les dates de fin et sessions déjà enregistrées sont prises en compte ; les anciennes dates inconnues ne sont pas inventées.|Based on recorded completion dates and sessions. Unknown dates are left blank.
Description et notes du tableau|Spreadsheet description and notes
spoilers possibles|possible spoilers
Confirmer le téléchargement|Confirm download
Ouvrir dans le navigateur ↗|Open in browser ↗
L’archive ZIP ou RAR sera ajoutée à ta bibliothèque sans lancer le jeu.|The ZIP or RAR will be added to your library without starting the game.
Si le site bloque le téléchargement intégré :|If the site blocks in-app downloads
Sources disponibles|Available sources
Choisir|Select
Ouvrir ↗|Open ↗
Versions du dossier Drive|Drive folder versions
Lecture du dossier public…|Reading public folder…
Réessayer|Retry
Ouvrir Drive ↗|Open Drive ↗
Ouvrir ›|Open ›
Dossier volumineux : seules les entrées visibles peuvent être choisies. L’import du dossier entier est désactivé.|Large folder. Only visible entries can be selected. Full folder import is disabled.
Aucun fichier accessible.|No accessible files.
✓ Sélection :|✓ Selected
Détail des XP|XP breakdown
XP unique par progression : 100 XP par mod terminé, 5 XP toutes les 6 min de jeu, 15 XP par note globale, 25 XP par fiche complète, 10 XP par fin renseignée et les XP historiques déjà acquis restent conservés.|Earn 100 XP per completed mod, 5 XP per 6 minutes played, 15 XP per rating, 25 XP per completed entry and 10 XP per recorded ending. Previously earned XP is preserved.
Succès personnels|Personal achievements
Analyse en cours…|Analyzing…
Pas encore de résultats|No results yet
L’analyse est en lecture seule et ne nécessite pas de lancer le jeu.|Read-only analysis. No need to launch the game.
Aucune route lisible|No readable routes
Les scripts peuvent être compilés dans un format non pris en charge, ou ne pas avoir de labels identifiables.|Scripts may use an unsupported format or have no identifiable labels.
Les noms et textes de choix sont cachés. Marque uniquement les étapes et réponses déjà rencontrées. Les liens correspondent aux sauts explicites détectés, pas à une simulation du jeu.|Names and choices are hidden. Mark only steps and answers you have seen. Links represent explicit jumps found in the scripts.
Galerie verrouillée|Gallery locked
Marque le mod comme Terminé dans sa fiche pour accéder aux CG. Cela évite de découvrir des illustrations avant la fin.|Mark the mod as Completed to reveal artwork after you finish playing.
Aucune CG repérée|No artwork found
Les illustrations sont détectées par les noms et dossiers caractéristiques. Certains mods utilisent d’autres conventions.|Artwork is identified using typical names and folders. Some mods use different conventions.
Certaines peuvent venir de routes que tu n’as pas encore jouées.|Some artwork may come from routes you have not played.
Afficher les CG|Show artwork
Aucune piste compatible détectée|No compatible tracks found
Formats recherchés : OGG, OPUS, MP3, WAV, FLAC, M4A et AAC.|Supported formats include OGG, OPUS, MP3, WAV, FLAC, M4A and AAC.
Analyse locale en cours…|Analyzing locally…
Les archives et scripts sont inspectés en arrière-plan.|Archives and scripts are checked in the background.
Fichiers locaux · aucune modification du jeu|Local files · game unchanged
Personnalise le launcher, pas les jeux.|Customize the launcher. Your games stay unchanged.
Notes de la communauté|Community ratings
Comparaison avec les votes publics sur Backloggd.|Compared with public Backloggd ratings.
Aucun mod ne correspond à ta recherche.|No matching mods.
Effacer les filtres|Clear filters
Joué|Played
Note|Rating
Entretien de la collection|Collection maintenance
Anciens ajouts en jeu|Legacy in-game additions
Mes mods les plus joués|Most played mods
Historique des sessions|Session history
Nom du mod|Mod name
Progression|Progress
Logo local|Local logo
Importer une image|Import image
Rechercher dans le mod|Search mod
Utiliser le logo du tableau|Use catalog logo
Fichiers locaux|Local files
Supprimer le mod|Delete mod
▤ Explorer le mod|▤ Explore mod
Renomme, réordonne ou personnalise les couleurs.|Rename, reorder or customize colors.
Choisis le vrai logo parmi les images détectées :|Select the correct logo from these images.
DokiShelf est fermé|DokiShelf is closed
Tu peux fermer cette fenêtre.|You can close this window.
Choisir ce mod|Choose this mod
Plus longue session|Longest session
Mod le plus joué|Most played mod
Compatibilité|Compatibility
Consulter la source ↗|View source ↗
Disponible pour les mods terminés.|Available for completed mods.
Captures automatiques|Automatic screenshots
Copie ZIP vérifiée de la bibliothèque, des fichiers locaux des mods, des sessions et des sauvegardes qui se trouvent dans ces dossiers.|Verified ZIP of the library, local mod files, sessions and saves inside these folders.
Organise, compare et retrouve tes lectures.|Organize, compare and revisit your reading.
Ces images peuvent révéler des éléments de l’histoire.|These images may reveal story details.
Le lanceur ne répond pas|Launcher unresponsive
Rechercher|Search
Fermer|Close
Installer|Install
Aucun|None
Niveau|Level
Langue|Language
Français|French
Anglais|English
Jouer maintenant|Play now
Rechercher un mod…|Search mods…
Rechercher dans la bibliothèque…|Search library…
Importer|Import
Trier|Sort
Modifier|Edit
Renommer|Rename
Ouvrir|Open
Enregistrer les modifications|Save changes
Réinitialiser|Reset
Oui|Yes
Non|No
Aucun fichier à sauvegarder / No files to back up|No files to back up
Aucun fichier à sauvegarder.|No files to back up.
Ferme les jeux concernés et attends la fin des imports.|Close running games and wait for imports to finish.
Attends la fin de l’analyse des scripts.|Wait for script analysis to finish.
Attends la fin des téléchargements.|Wait for downloads to finish.
`.trim().split('\n')){const [key,value]=line.split('|');table.set(key,value)}
 for(const line of `Contraste +|High contrast
Le thème sélectionné reste actif.|The selected theme stays active.
Thème saisonnier prioritaire durant les périodes concernées.|Seasonal themes take priority on the relevant dates.
DDLC de base configuré|Base game configured
DDLC de base non configuré|Base game not set up
ou des fichiers Ren'Py. Si un logo identifiable est inclus dans le ZIP ou une archive RPA prise en charge, il est récupéré automatiquement. Tu peux toujours sélectionner une autre image depuis la fiche du mod.|or Ren’Py files. DokiShelf automatically looks for a logo in the ZIP and supported RPA archives. You can choose a different image on the mod page.
, puis colle son Application ID (pas un token ni un secret). Discord Desktop doit être ouvert. Le nom du mod et l’heure de début seront transmis à Discord uniquement si activé.|, then paste its Application ID. Never enter a token or secret. Discord Desktop must be running. The mod name and start time are shared only when this feature is enabled.
Logo public du mod (automatique)|Public mod logo (automatic)
Petite image (facultatif)|Small image (optional)
↻ Lancer|↻ Run
▤ Lancer|▤ Run
Mods terminés|Completed mods
Notes globales|Overall ratings
Fins renseignées|Recorded endings
Chaque colonne regroupe les notes de n à n,9 (10 à part). Les tiers seuls ne sont pas des notes.|Each bar covers a whole point up to the next integer. A rating of 10 stands alone. Tiers without ratings are excluded.
Mods joués|Mods played
Sessions en erreur|Failed sessions
Premier chapitre|First chapter
Collectionneur|Collector
Grand lecteur|Avid reader
Vétéran du club|Club veteran
Légende du club|Club legend
Une belle aventure|A beautiful adventure
Passionné|Enthusiast
Cent heures de littérature|A hundred hours of literature
Habitué du club|Club regular
Lecteur assidu|Dedicated reader
Critique littéraire|Literary critic
Élite du club|Club elite
La perfection|Perfection
Attribuer une note de 10/10|Give a 10/10 rating
Succès secret|Secret achievement
Condition cachée|Hidden requirement
À découvrir|Undiscovered
Cœur brisé|Heartbroken
Terminer 10 mods étiquetés tragédie|Complete 10 mods tagged as tragedy
Mois|Month
Crée une collection pour regrouper tes mods.|Create a collection to organize your mods.
Nom de la collection|Collection name
Ajoute des mods à cette collection.|Add mods to this collection.
Ta liste d’attente est vide.|Your queue is empty.
Note des mods pour créer ton top 10.|Rate mods to build your top 10.
Les prochains changements de note et de tier apparaîtront ici.|Future rating and tier changes will appear here.
Temps|Time
Évolution à partir des prochaines notes.|Your next ratings will appear here.
Les premiers mods terminés de ta bibliothèque.|The first mods you completed in your library.
Tes anciens mods terminés apparaîtront ici.|Past completions will appear here.
Comparaison des versions disponibles dans les métadonnées du catalogue ; aucun remplacement automatique.|Checks versions listed in the catalog. No files are replaced automatically.
Aucune version plus récente identifiée.|No newer versions found.
Comparaison du titre et de l’identifiant catalogue. Aucun fichier supprimé automatiquement.|Matches titles and catalog IDs. No files are deleted automatically.
Aucun doublon évident.|No obvious duplicates.
Inclure aussi AppData/RenPy (tous les jeux Ren’Py)|Include AppData/RenPy (all Ren’Py games)
Les archives complètes dont l’import échoue restent disponibles pour réessayer. Les téléchargements interrompus reprennent si le serveur le permet.|Completed archives stay available if an import fails. Interrupted downloads can resume when supported by the server.
Nom (A–Z)|Name (A–Z)
Filtrer par statut|Filter by status
Statut inconnu|Unknown status
Colle sa page DokiMods ou DDMC (PC) pour essayer de récupérer ses métadonnées publiques, puis lance le téléchargement.|Paste its DokiMods or DDMC (PC) page to retrieve public metadata, then start the download.
Importe un ZIP pour ajouter un logo ici|Import a ZIP to add a logo here
Tous tes mods sont classés|All your mods are ranked
Durée estimée|Estimated length
Note /10 (facultative)|Rating out of 10 (optional)
Nom (facultatif)|Name (optional)
Personnages (séparés par virgule)|Characters (comma-separated)
Genres (séparés par virgule)|Genres (comma-separated)
Durée précise estimée (min)|Estimated time (minutes)
Nombre total de fins (facultatif)|Total endings (optional)
Si le nombre est inconnu, renseigne uniquement les fins déjà obtenues.|If the total is unknown, record only the endings you have reached.
Ce que tu veux retenir de ce mod…|What you want to remember about this mod…
Bannière du mod|Mod banner
Logo du mod|Mod logo
Durée renseignée|Entered length
Ordre de grandeur du catalogue|Catalog estimate
Structure reconnue ; vérification statique uniquement.|Structure recognized. Static checks only.
Fichiers du mod absents.|Mod files missing.
Exécutable absent.|Executable missing.
Importe une base DDLC Windows propre.|Import a clean Windows copy of DDLC.
Archive locale : restauration automatique au lancement.|Local archive. Automatically restored on launch.
Aucun mod Ren'Py détecté. Le ZIP doit contenir game/, des fichiers .rpa/.rpyc ou un jeu autonome.|No Ren’Py mod found. The ZIP must contain game/, .rpa or .rpyc files, or a standalone game.
Chemin d’archive trop long.|Archive path too long.
Archive trop volumineuse (limite 80 000 entrées).|Too many archive entries (80,000 maximum).
L’extracteur RAR du système est introuvable. Mets Windows à jour ou convertis ce RAR en ZIP avec 7-Zip.|System RAR extractor missing. Update Windows or convert the RAR into a ZIP using 7-Zip.
Impossible d’initialiser l’extracteur RAR.|Cannot initialize the RAR extractor.
Titre introuvable par recherche directe. Ouvre DokiMods ou DDMC, puis colle la page du mod.|No title found. Open DokiMods or DDMC and paste the mod page.
Mod introuvable.|Mod not found.
Compression ZIP non prise en charge.|Unsupported ZIP compression.
Les ZIP protégés par un mot de passe ne sont pas pris en charge.|Password-protected ZIP files are unsupported.
Ce fichier n'est pas un ZIP valide ou il est endommagé.|Invalid or damaged ZIP file.
Indique le titre du mod.|Enter the mod title.
Identifiant invalide.|Invalid ID.
Session invalide.|Invalid session.
Aucun rapport disponible.|No report available.
Garde entre 1 et 15 tiers.|Keep between 1 and 15 tiers.
Image non valide. Formats pris en charge : PNG, JPG, WEBP.|Invalid image. Supported formats include PNG, JPG and WEBP.
Le dossier importé est introuvable.|Imported folder missing.
Cette proposition n'est plus disponible. Relance la recherche.|This suggestion is no longer available. Search again.
Importe d'abord une copie propre de DDLC dans Paramètres.|Import a clean DDLC copy in Settings first.
Mise à jour en cours.|Update in progress.
Le lancement des jeux est disponible sur Windows.|Game launching is available on Windows.
Accès refusé.|Access denied.
Origine refusée.|Origin rejected.
Fichier trop volumineux.|File too large.
Archive vide ou trop volumineuse (limite 12 Go).|Empty archive or larger than 12 GB.
Pas assez de place sur le disque.|Not enough disk space.
Archive trop volumineuse (limite 30 Go décompressés).|Archive exceeds 30 GB when extracted.
Pas assez d'espace disque pour décompresser ce ZIP.|Not enough disk space to extract this ZIP.
Liens et fichiers spéciaux refusés dans le RAR.|Links and special files are not allowed in RAR archives.
Fichiers en double dans l'archive.|Duplicate archive entries.
Pas assez de place pour décompresser le RAR.|Not enough disk space to extract the RAR.
Bibliothèque incompatible.|Incompatible library.
Ce mod nécessite des fichiers du DDLC original. Configure une copie propre et complète de DDLC (ZIP PC officiel) dans Paramètres.|This mod requires original DDLC files. Set up a clean, complete copy from the official PC ZIP in Settings.
Tier inconnu.|Unknown tier.
Tier non valide.|Invalid tier.
L'exécutable est introuvable. Réimporte le ZIP.|Executable missing. Reimport the ZIP.
Ce mod est déjà lancé.|This mod is already running.
Impossible de retirer l'ancien ajout DokiShelf. Ferme le mod puis réessaie.|Could not remove the legacy DokiShelf integration. Close the mod and try again.
Dossier de jeu hors du profil.|Game folder outside this profile.
Taille de requête invalide.|Invalid request size.
Requête non valide.|Invalid request.
Taille non valide.|Invalid size.
Taille d'un fichier RAR incohérente.|Inconsistent RAR file size.
Application ID Discord invalide.|Invalid Discord application ID.
DDLC.exe est introuvable. Utilise le jeu original Windows.|DDLC.exe missing. Use the original Windows game.
Le nom du mod est vide.|Mod name is empty.
Statut inconnu.|Unknown status.
La note doit être entre 0 et 10.|The rating must be between 0 and 10.
Exécutable inconnu.|Unknown executable.
Réglages invalides.|Invalid settings.
Impossible de préparer le jeu.|Cannot prepare the game.
Bannière absente.|Banner missing.
Image absente.|Image missing.
Choisis un fichier ZIP ou RAR.|Choose a ZIP or RAR.
Choisis une image PNG, JPG ou WEBP.|Choose a PNG, JPG or WEBP image.
Mod inconnu.|Unknown mod.
Aucune page de catalogue associée.|No linked catalog page.
Action invalide.|Invalid action.
Indique la fiche Backloggd de ce mod.|Enter the Backloggd page for this mod.
Page indisponible. La dernière note connue est conservée.|Page unavailable. The last known rating is preserved.
Le nom du mod a changé. Réessaie.|The mod name changed. Try again.
Restaure d’abord le mod archivé.|Restore the archived mod first.
Onglet inconnu.|Unknown tab.
Fiche introuvable.|Entry not found.
Aucun logo du catalogue associé à ce mod.|No catalog logo linked to this mod.
Cette fonction est disponible sur Windows.|This feature is available on Windows.
Dossier introuvable.|Folder not found.
Une erreur inattendue s'est produite. Consulte DokiShelf.log dans le dossier du lanceur.|An unexpected error occurred. Check DokiShelf.log in the launcher folder.
Erreur inconnue.|Unknown error.
Option inconnue|Unknown option
Limite atteinte|Limit reached
Valeur invalide|Invalid value
Clé refusée|Key rejected
500 Ko maximum|500 KB maximum
5 Mo maximum|5 MB maximum
Impossible de résoudre le lien d’archive. Utilise le navigateur.|Cannot resolve the archive link. Use your browser.
Illustration introuvable.|Artwork missing.
Illustration invalide.|Invalid artwork.
Métadonnées invalides.|Invalid metadata.
Fiche personnelle invalide.|Invalid personal entry.
Utilise un lien HTTPS public.|Use a public HTTPS link.
Les liens locaux sont refusés.|Local links are blocked.
Les adresses privées ou locales sont refusées.|Private and local addresses are blocked.
Port ou interface non autorisé.|Port or interface not allowed.
Lien invalide ou format non pris en charge (ZIP ou RAR uniquement).|Invalid link or unsupported format (ZIP and RAR only).
Cette page doit être ouverte dans le navigateur. Télécharge l’archive ZIP ou RAR, puis importe-la dans DokiShelf.|Open this page in your browser. Download the ZIP or RAR, then import it in DokiShelf.
Lien de dossier Google Drive invalide.|Invalid Google Drive folder link.
Aucun fichier trouvé dans ce dossier Drive.|No files found in this Drive folder.
Ce dossier contient plusieurs archives ou versions. Choisis le lien exact de la version PC.|This folder contains several archives or versions. Choose the exact PC version.
Plusieurs installations du jeu dans le dossier Drive. Choisis le dossier PC exact.|Several installations found in Drive. Select the exact PC folder.
Aucun fichier de mod Ren’Py trouvé dans ce dossier public.|No Ren’Py mod files found in this public folder.
Espace disque insuffisant.|Insufficient disk space.
Téléchargement Drive incomplet.|Incomplete Drive download.
Utilise une page de mod DokiMods ou DDMC (PC).|Use a DokiMods or DDMC (PC) mod page.
Utilise la page publique d’un mod DokiMods ou DDMC (PC).|Use a public DokiMods or DDMC (PC) mod page.
Cette page n’expose pas ses métadonnées. Utilise le catalogue ou renseigne-les manuellement.|This page does not expose its metadata. Use the catalog or enter it manually.
Fins invalides.|Invalid endings.
Le domaine est inaccessible.|Domain unreachable.
Page trop volumineuse.|Page too large.
Le dossier Drive n’est pas accessible publiquement.|This Drive folder is not publicly accessible.
Dossier trop volumineux (12 Go maximum).|Folder too large (12 GB maximum).
Colle un lien HTTPS de téléchargement.|Paste an HTTPS download link.
La page source ou l’image doit être une URL HTTPS valide.|Use a valid HTTPS URL for the source page or image.
Le fichier n’est pas une archive ZIP ou RAR. Vérifie le format et le lien.|This is not a ZIP or RAR. Check the file format and link.
Archive non reconnue.|Unrecognized archive.
Archive trop volumineuse.|Archive too large.
Ce téléchargement est déjà en cours.|Download already in progress.
Téléchargement introuvable.|Download not found.
Cette confirmation n’est plus disponible.|Confirmation no longer available.
Délai de connexion dépassé. Réessaie ou utilise le navigateur.|Connection timed out. Retry or use your browser.
Connexion au site impossible. Vérifie Internet ou utilise le navigateur.|Unable to connect. Check your connection or use your browser.
Mode hors ligne / Offline|Offline
Nom incompatible dans le dossier Drive ; import interrompu.|Import stopped because a file name in the Drive folder is incompatible.
Lien de dossier Google Drive public invalide.|Invalid public Google Drive folder link.
Un dossier Drive doit être téléchargé fichier par fichier.|Download the files in this Drive folder individually.
La page de téléchargement tourne en boucle. Utilise le navigateur.|The download page keeps redirecting. Open it in your browser.
L’hébergeur renvoie une page au lieu de l’archive. Ouvre le lien dans le navigateur, puis importe le ZIP ou RAR obtenu.|The host returned a web page instead of an archive. Open the link in your browser and import the downloaded ZIP or RAR.
La liste publique Drive est vide, inaccessible ou trop grande pour être vérifiée. Ouvre le dossier dans le navigateur.|The public Drive folder is empty, inaccessible or too large to check. Open it in your browser.
Liste Drive trop volumineuse.|Too many Drive entries to display.
Type de fichier Drive non reconnu ; import interrompu.|Import stopped because the Drive folder contains an unknown file type.
Noms de fichiers Drive en double.|Duplicate file names in the Drive folder.
Dossier Drive trop complexe ; import manuel nécessaire.|This Drive folder is too complex. Import the files manually.
Page de téléchargement trop volumineuse.|The download page is too large.
MediaFire ne fournit pas de lien d’archive accessible. Ouvre la page du fichier dans le navigateur.|MediaFire did not provide an accessible archive link. Open the file page in your browser.
Google Drive exige une permission ou une autre confirmation. Ouvre le lien dans le navigateur et importe l’archive obtenue.|Google Drive requires permission or another confirmation. Open the link in your browser and import the downloaded archive.
Le fichier reçu n’est pas un ZIP valide.|The downloaded file is not a valid ZIP archive.
Le fichier reçu n’est pas un RAR valide.|The downloaded file is not a valid RAR archive.
Durée ou nombre de fins invalide.|Invalid duration or ending count.
Date de fin invalide.|Invalid completion date.
Google Drive ne peut pas analyser ce gros fichier. Confirme seulement si tu fais confiance à l’auteur ; le fichier ne sera pas lancé automatiquement.|This file is too large for Google Drive to scan. Continue only if you trust the author. The file will not run automatically.
Trop de fichiers dans le dossier Drive.|Too many files in the Drive folder.
Archive trop volumineuse (12 Go maximum).|Archive exceeds the 12 GB limit.
Téléchargement incomplet.|Incomplete download.
Archive trop volumineuse ou taille incohérente.|Archive too large or size mismatch.
Version de mise à jour invalide.|Invalid update version.
ZIP de mise à jour trop volumineux.|Update ZIP too large.
Hôte de publication non autorisé.|Release host not allowed.
Descriptif de publication invalide.|Invalid release description.
Publication modifiée ou indisponible.|Release changed or unavailable.
Paquet de publication incohérent.|Release package mismatch.
Archive de mise à jour trop volumineuse.|Update archive too large.
Ce ZIP n'est pas une mise à jour DokiShelf compatible (manifest absent).|This ZIP lacks the manifest required for a DokiShelf update.
Manifest trop volumineux.|Manifest too large.
Manifest de mise à jour non reconnu.|Unrecognized update manifest.
Les anciennes versions ne peuvent pas être installées par le lanceur.|The launcher cannot install older versions.
La liste des fichiers du manifest ne correspond pas au ZIP.|The files in this ZIP do not match the manifest.
Dossier de mise à jour non valide.|Invalid update folder.
Fichier non géré.|Unsupported file.
Chemin de mise à jour non valide.|Invalid update path.
Espace disque insuffisant pour la copie de secours.|Not enough disk space for the backup.
Journal trop volumineux.|Log too large.
Identifiant de restauration incorrect.|Invalid restore ID.
Journal de restauration invalide.|Invalid restore log.
Copie de secours absente.|Backup missing.
Archive préparée non valide.|Invalid staged archive.
Le paquet a changé depuis sa validation.|The package changed after verification.
La version préparée a changé.|The staged version changed.
Réponse de publication inattendue.|Unexpected response from the release server.
Paquet de publication trop volumineux.|Release package too large.
Chemin interdit dans le ZIP de mise à jour.|Blocked path in the update ZIP.
Une autre mise à jour est en cours.|Another update is in progress.
Une mise à jour est déjà en cours.|An update is already in progress.
Mise à jour introuvable.|Update not found.
Dossier inconnu dans le ZIP de mise à jour.|Unknown folder in the update ZIP.
Empreinte invalide.|Invalid checksum.
Session expirée.|Session expired.
La bibliothèque est illisible. Sauvegarde library.json avant de la réparer.|Cannot read the library. Back up library.json before attempting a repair.
Le titre de la page ne correspond pas au mod.|The page title does not match the mod.
RAR incomplet ou endommagé.|Incomplete or damaged RAR archive.
Sauvegarde des données impossible.|Could not save your data.
Réglage invalide.|Invalid setting.
Ce ZIP n'est pas une copie Windows complète de DDLC.|This ZIP does not contain a complete Windows copy of DDLC.
Le dossier DDLC n'existe pas.|The DDLC folder does not exist.
Choisis un dossier DDLC Windows complet et non moddé.|Choose a complete, unmodified DDLC folder for Windows.
Restaure le mod depuis Mon espace avant de consulter ses fichiers.|Restore the archived mod before opening its files.
Ferme les mods et attends la fin des imports ou téléchargements avant la mise à jour.|Close running mods and wait for imports and downloads to finish before updating.
Le singleton.py de ta copie DDLC n'est pas compatible avec Python 3. Importe le ZIP PC original et réessaie.|The singleton.py file in this copy of DDLC is incompatible with Python 3. Import the original PC ZIP and try again.
Attends la fin des téléchargements ou annule-les.|Wait for downloads to finish or cancel them.
Failed to fetch|Unable to reach DokiShelf. Check that the launcher is running.`.split('\n')){const [key,value]=line.split('|');table.set(key,value)}
 const monthNames=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
 const englishMonths='January February March April May June July August September October November December'.split(' ');
 const shortMonths=['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];
 const genres=new Map(Object.entries({Autre:'Other',Aventure:'Adventure','Comédie':'Comedy',Drame:'Drama','Fêtes':'Holidays',Horreur:'Horror','Mystère':'Mystery',Parodie:'Parody','Vie quotidienne':'Slice of life'}));
 const patterns=[
  [/^(\d+) ancien\(s\) fichier\(s\) DokiShelf retiré\(s\)\.(?: (\d+) mod\(s\) en cours : ferme-les puis relance le nettoyage\.)?$/,(_,n,m)=>n+' legacy DokiShelf files removed.'+(m?' Close the '+m+' running mods and retry cleanup.':'')],
  [/^NIVEAU (\d+)$/,'LEVEL $1'],
  [/^(\d+) XP cumulés$/,'$1 total XP'],
  [/^(\d+) mod\(s\) noté\(s\) sur 10$/,'$1 mods rated out of 10'],
  [/^(\d+) comparée\(s\)$/,'$1 compared'],
  [/^(\d+) note\(s\) réelles · (\d+) classement\(s\) convertis en estimation sur 10$/,'$1 actual ratings · $2 tier rankings converted to estimates out of 10'],
  [/^(\d+ \/ \d+) débloqués$/,'$1 unlocked'],
  [/^Terminer 1 mod$/,'Complete 1 mod'],
  [/^Terminer (\d+) mods$/,'Complete $1 mods'],
  [/^Jouer (\d+) heures$/,'Play for $1 hours'],
  [/^Lancer (\d+) sessions$/,'Start $1 sessions'],
  [/^Atteindre le niveau (\d+)$/,'Reach level $1'],
  [/^Critique (\d+)$/,'Critic $1'],
  [/^Noter (\d+) mods$/,'Rate $1 mods'],
  [/^Œil critique (\d+)$/,'Critical eye $1'],
  [/^Remplir les 7 critères de (\d+) mod\(s\)$/,(_,n)=>'Rate all 7 criteria for '+n+(n==='1'?' mod':' mods')],
  [/^Toutes les possibilités (\d+)$/,'Every possibility $1'],
  [/^Renseigner (\d+) fins obtenues$/,'Record $1 unlocked endings'],
  [/^Completionniste (\d+)$/,'Completionist $1'],
  [/^Compléter toutes les fins renseignées de (\d+) mod\(s\)$/,(_,n)=>'Complete every known ending in '+n+(n==='1'?' mod':' mods')],
  [/^Petits cupcakes (\d+)$/,'Little cupcakes $1'],
  [/^Rayon de soleil (\d+)$/,'Sunshine $1'],
  [/^Encre et thé (\d+)$/,'Ink and tea $1'],
  [/^Présidente du club (\d+)$/,'Club president $1'],
  [/^Terminer (\d+) mods associés à (Monika|Natsuki|Yuri|Sayori)$/,'Complete $1 mods featuring $2'],
  [/^Classer (\d+) mods$/,'Rank $1 mods'],
  [/^Lecteur infatigable (\d+)$/,'Tireless reader $1'],
  [/^Fidèle au club (\d+)$/,'Club regular $1'],
  [/^(\d+) affichées$/,'$1 shown'],
  [/^(\d+) mod\(s\) non terminés$/,'$1 unfinished mods'],
  [/^(\d+) mod\(s\) identifié\(s\)\. Classement indépendant\.$/,'$1 matching mods. Independent ranking.'],
  [/^(\d+) mod\(s\)$/,(_,n)=>n+(n==='1'?' mod':' mods')],
  [/^(\d+) archive\(s\) · (.+) Mo$/,'$1 archives · $2 MB'],
  [/^Fins (\d+ \/ [?\d]+)$/,'Endings $1'],
  [/^Ouvrir la fiche de (.+)$/,'View details for $1'],
  [/^Classer (.+)$/,'Rank $1'],
  [/^Logo de (.+)$/,'Logo for $1'],
  [/^Télécharger (.+)$/,'Download $1'],
  [/^Installation de DokiShelf (.+)$/,'Installing DokiShelf $1'],
  [/^Importation (\d+\/\d+)$/,'Importing $1'],
  [/^(\d+) mod\(s\) ajouté\(s\) à la bibliothèque\.$/,(_,n)=>n+(n==='1'?' mod':' mods')+' added to your library.'],
  [/^Analyse de (\d+) mod\(s\) lancée en arrière-plan\.$/,'Background analysis started for $1 mods.'],
  [/^(\d+) fiche\(s\) enrichie\(s\)\.$/,'$1 entries updated.'],
  [/^(.+) · préparation du dossier indépendant$/,'$1 · preparing a separate folder'],
  [/^(À faire|En cours|Terminé|Archivé|Autonome) · (.+)$/,(_,k,v)=>table.get(k)+' · '+v],
  [/^Serveur indisponible \(HTTP (\d+)\)\. Réessaie plus tard\.$/,'Server unavailable (HTTP $1). Try again later.'],
  [/^Lien supprimé ou expiré \(HTTP (\d+)\)\. Cherche un autre lien sur la page du mod\.$/,'Link removed or expired (HTTP $1). Look for another link on the mod page.'],
  [/^Le site bloque ou limite le téléchargement intégré \(HTTP (\d+)\)\. Ouvre le lien dans le navigateur et importe le ZIP ou RAR\.$/,'In-app download blocked or limited (HTTP $1). Open the link in your browser and import the ZIP or RAR.'],
  [/^([a-zéû]+) (\d{4})$/, (s,m,y)=>monthNames.includes(m)?englishMonths[monthNames.indexOf(m)]+' '+y:s],
  [/^(\d{1,2}) ([a-zéû.]+) (\d{4})$/, (s,d,m,y)=>shortMonths.includes(m)?d+' '+englishMonths[shortMonths.indexOf(m)].slice(0,3)+' '+y:s],
  [/^Catalogue communautaire · (\d+) fiches$/, 'Community catalog · $1 entries'],
  [/^Niveau (\d+)$/, 'Level $1'],
  [/^(\d+) terminés?$/, '$1 completed'],
  [/^(\d+) en cours$/, '$1 in progress'],
  [/^(\d+) à faire$/, '$1 in backlog'],
  [/^(\d+) fiches?$/, '$1 entries'],
  [/^(\d+) fins?$/, '$1 endings'],
  [/^(\d+) succès$/, '$1 achievements'],
  [/^Fin (\d+)$/, 'Ending $1'],
  [/^(.+) est lancé\.$/, '$1 launched.'],
  [/^Sauvegarde créée : (.+)$/, 'Backup created · $1'],
  [/^Archive vérifiée. Gain estimé : (.+)$/, 'Archive verified. Estimated savings · $1'],
  [/^Supprimer (.+) \? Ses fichiers importés, son classement et les sauvegardes locales de son dossier seront supprimés\.$/, 'Delete $1? Imported files, rankings and local saves in its folder will be deleted.'],
  [/^Rechercher (.+) \?$/, 'Search $1?']
 ];
 const bilingual=new Map([
  ["Mode hors ligne / Offline",["Mode hors ligne","Offline"]],
  ...["Lien local refusé / Local URL blocked","Lien ou jonction refusé / Unsupported link","Action indisponible / Action unavailable","Fichier spécial ou lié / Special or linked file","Mod incomplet / Missing mod files","Déjà archivé / Already archived","Réinstallation indisponible / Cannot reinstall","Fichiers déjà présents / Existing installation detected","Installation incomplète / Incomplete installation","Fichiers en conflit / Conflicting filenames","Fichiers modifiés / Files changed","Nom réservé / Reserved name","Cache modifié / Cache changed","Échec de copie / Backup verification failed","Erreur de restauration / Restore failed","Commande inconnue / Unknown command","Partie terminée / Session ended","Réinstalle ce mod / Reinstall this mod","Limite invalide / Invalid limit"].map(key=>[key,key.split(" / ")]),
  ["Sauvegardes détectées dans une installation incomplète. Répare le mod dans Entretien. / Saves found in an incomplete installation. Use Maintenance.",["Sauvegardes détectées dans une installation incomplète. Répare le mod dans Entretien.","Saves found in an incomplete installation. Use Maintenance."]],
  ["File pleine / Queue full",["File pleine","Queue full"]],
  ["ID déjà présent / Duplicate ID",["ID déjà présent","Duplicate ID"]],
  ["Restauration impossible / Cannot restore",["Restauration impossible","Cannot restore"]],
  ["Chemin invalide / Invalid path",["Chemin invalide","Invalid path"]],
  ["Copie modifiée / Backup changed",["Copie modifiée","Backup changed"]],
  ["Restaure le mod archivé avant cette opération / Unarchive the mod first",["Restaure le mod archivé avant cette opération","Unarchive the mod first"]],
  ["Dossier local requis / Local folder required",["Dossier local requis","Local folder required"]],
  ["Choisis un dossier externe / Choose an external folder",["Choisis un dossier externe","Choose an external folder"]],
  ["Espace disque insuffisant / Not enough free space",["Espace disque insuffisant","Not enough free space"]],
  ["Copie déjà présente / Copy already exists",["Copie déjà présente","Copy already exists"]],
  ["Ferme la version en cours / Close the running version",["Ferme la version en cours","Close the running version"]],
  ["Erreur de copie / Copy failed",["Erreur de copie","Copy failed"]],
  ["Paramètres / Settings",["Paramètres","Settings"]],
  ["Action invalide / Invalid action",["Action invalide","Invalid action"]],
  ["Fichier apparu / File already exists",["Fichier apparu","File already exists"]],
  ["Tag invalide / Invalid tag",["Tag invalide","Invalid tag"]],
  ["CSV invalide / Invalid CSV",["CSV invalide","Invalid CSV"]],
  ["Colonnes inattendues / Unexpected columns",["Colonnes inattendues","Unexpected columns"]],
  ["Catalogue vide / Empty catalog",["Catalogue vide","Empty catalog"]],
  ["Profil ou mode modifié / Profile or mode changed",["Profil ou mode modifié","Profile or mode changed"]],
  ["CSV trop long / CSV too long",["CSV trop long","CSV too long"]],
  ["CSV incomplet / Incomplete CSV",["CSV incomplet","Incomplete CSV"]],
  ["CSV indisponible / CSV unavailable",["CSV indisponible","CSV unavailable"]],
  ["Lien ou jonction refusé / Links are not supported",["Lien ou jonction refusé","Links are not supported"]],
  ["Aucun fichier à sauvegarder / No files to back up",["Aucun fichier à sauvegarder","No files to back up"]],
  ["Espace disque insuffisant / Insufficient disk space",["Espace disque insuffisant","Insufficient disk space"]],
  ["Chemin absolu local requis / Enter an absolute local path",["Chemin absolu local requis","Enter an absolute local path"]],
  ["Fichiers modifiés durant la copie / Files changed during backup",["Fichiers modifiés durant la copie","Files changed during backup"]],
  ["Profil inconnu / Unknown profile",["Profil inconnu","Unknown profile"]],
  ["Identifiant invalide / Invalid ID",["Identifiant invalide","Invalid ID"]],
  ["Lance le mod une fois / Launch the mod first",["Lance le mod une fois","Launch the mod first"]],
  ["Archive modifiée / Archive integrity check failed",["Archive modifiée","Archive integrity check failed"]],
  ["Copie invalide / Invalid backup",["Copie invalide","Invalid backup"]],
  ["Copie illisible / Unreadable backup",["Copie illisible","Unreadable backup"]],
  ["Fichier spécial refusé / Unsupported special file",["Fichier spécial refusé","Unsupported special file"]],
  ["Contenu incohérent / Invalid backup contents",["Contenu incohérent","Invalid backup contents"]],
  ["Bibliothèque incompatible / Invalid library",["Bibliothèque incompatible","Invalid library"]],
  ["Copie absente ou endommagée / Missing or damaged backup",["Copie absente ou endommagée","Missing or damaged backup"]],
  ["Nom vide, trop long ou déjà pris / Invalid or duplicate name",["Nom vide, trop long ou déjà pris","Invalid or duplicate name"]],
  ["Dossier incompatible / Unsupported folder",["Dossier incompatible","Unsupported folder"]],
  ["Action inconnue / Unknown action",["Action inconnue","Unknown action"]]
 ]);
 table.set('Extraction et détection du logo…','Extracting and detecting logo…');
 table.set('C:\\Jeux\\DDLC','C:\\Games\\DDLC');
 patterns.push([/^Niveau (\d+) · (.+) XP$/,'Level $1 · $2 XP']);
 function translate(text){
  if(typeof text!=='string'||text.length>500)return text;
  const key=text.trim();
  if(!key)return text;
  let value=bilingual.get(key)?.[1]||table.get(key);
  if(!value)for(const [re,repl] of patterns){if(re.test(key)){value=key.replace(re,repl);break}}
  return value?text.replace(key,()=>value):text;
 }
 // Native prompts do not belong to the DOM. Translate the question only.
 for(const type of ['confirm','prompt','alert']){
  const original=window[type].bind(window);
  window[type]=(message,...rest)=>original(english()?translate(message):message,...rest);
 }
 const attrs=['title','aria-label','placeholder','aria-description','alt'];
 const skip='script,style,pre,code,kbd,svg,[contenteditable],[translate=no],.tier-name,.tier-label,.tier-tag,.mod-info h3,.catalog-art,.path,.mod-title,.mod-name,.catalog-title,.tier-edit-item strong,.sheet-story p,.studio-history strong,.running-game strong,.session-title strong,.ranking-info strong,.edit-identity h2,.catalog-detail-hero h2,.open3 strong,.row-name>strong,.cover31 strong,.local31 strong,.daily31 strong,.studio-identity strong,.download-row strong,.studio-duel-card strong,.studio-row strong,.studio-char-tier strong,[data-cmd=info],[data-resume316] small,#studio-collection,#edit-exe,#edit-tier option:not([value=""]),#smart31 option:is([value^="f:"],[value^="smart:"]),.details3 details p,[data-cmd=query],[data-do=edit3],#v-profile option:not([value=main]),#v-mid option:not([value=""]),.studio-tier-label,.studio-identity strong,.download-row small:first-of-type,.studio-mod strong';
 // Never infer the original language by inverting the dictionary. A single
 // English label can correspond to several French source strings.
 const originals=new WeakMap();
 function localize(node,field,source,element){
  const before=originals.get(node)?.[field];
  if(!on){
   if(before&&before.en===source)return before.fr;
   return element.id==='toast'?(bilingual.get(source)?.[0]||source):source;
  }
  if(before?.en===source)return source;
  let target=translate(source);
  if(element.id==='toast'&&/\.(zip|rar) : /i.test(source)){
   target=source.replace(/^(\d+) importé\(s\)\. /,'$1 imported. ').split(' · ').map(line=>{
    const i=line.search(/\.(zip|rar) : /i);
    return i<0?line:line.slice(0,i+7)+translate(line.slice(i+7));
   }).join(' · ');
  }
  if(element.matches('#catalog-genre option,.open3 small,.daily31 small,.why31,.catalog-facts strong')&&
     (!element.matches('.catalog-facts strong')||element.previousElementSibling?.textContent==='Genres')){
   target=target.split(/( · |, )/).map(x=>genres.get(x)||x).join('');
  }
  if(source!==target){
   if(!originals.has(node))originals.set(node,Object.create(null));
   originals.get(node)[field]={fr:bilingual.get(source)?.[0]||source,en:target};
  }
  return target;
 }
 function visit(node){
  if(node.nodeType===3){
   const el=node.parentElement;
   if(!el||!node.data.trim()||el.tagName==='TEXTAREA')return;
   if(el.closest(skip)&&!(el.matches('.studio-tier-label')&&['À classer','Unranked'].includes(node.data)&&!state.tiers?.some(t=>t.name===node.data)))return;
   if(el.matches('.profile-text strong')&&state.vault_profile?.id!=='main'&&el.textContent===state.vault_profile?.name)return;
   if(el.matches('.catalog-facts strong')&&['Author','Auteur','Focus','Personnages / focus','Characters / focus'].includes(el.previousElementSibling?.textContent)&&!['Non renseigné','Unspecified'].includes(node.data))return;
   if(el.matches('.catalog-detail-hero p')&&!['Auteur inconnu','Unknown author'].includes(node.data))return;
   if(el.tagName==='OPTION'&&/^[a-f0-9]{32}$/.test(el.value))return;
   const value=localize(node,'text',node.data,el);
   if(value===node.data)return;
   if(el.tagName==='OPTION'&&!el.hasAttribute('value'))el.setAttribute('value',el.value);
   node.data=value;
  }else if(node.nodeType===1){
   if(node.closest(skip))return;
   for(const name of attrs){
    const val=node.getAttribute(name);
    if(!val)continue;
    if(name==='title'&&node.matches('.open3,.tier-card,.running-game,[data-resume316],.studio-score-bars div,.studio-identity,[data-cmd=local]'))continue;
    const target=localize(node,name,val,node);
    if(target!==val)node.setAttribute(name,target);
   }
  }
 }
 function scan(node){
  visit(node);
  if(node.nodeType!==1)return;
  const it=document.createTreeWalker(node,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT);
  while(it.nextNode())visit(it.currentNode);
 }
 let on=english();
 const observer=new MutationObserver(records=>{
  const active=english();
  if(!active&&!on&&!records.some(r=>r.target.id==='toast'))return;
  observer.disconnect();
  try{
   if(active!==on){on=active;scan(document.body)}
   else for(const change of records){
    if(!active&&change.target.id!=='toast')continue;
    if(change.type==='childList'){for(const node of change.addedNodes)if(node.isConnected)scan(node)}
    else visit(change.target);
   }
  }finally{watch()}
 });
 function watch(){observer.observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:[...attrs,'lang']})}
 if(on)scan(document.body);
 watch();
})();
