# Construction Windows x64

Depuis la racine du dépôt contenant le dossier launcher, sous Windows 10 ou 11 x64 avec
.NET Framework 4.8 (WPF et csc.exe) et Python 3.11+ pour le développement,
lancer dans PowerShell

    py -3 windows/build.py out cache

Seule la machine de compilation requiert Python. Le script télécharge dans
le cache les archives CPython embarqué, WebView2 et WiX Toolset SDK par HTTPS puis
vérifie leurs empreintes SHA-256 avant extraction. Pour une compilation
déconnectée, préremplir le cache avec les archives py314.zip, webview2.zip et wix.zip
dont les URL et empreintes figurent dans build.py. WiX sert à la fabrication
du MSI uniquement. Il ne fait pas partie du logiciel installé.

## Contrôles automatisés

* Générer update.json dans le répertoire temporaire, valider le ZIP en mémoire et vérifier à nouveau
  les empreintes des fichiers copiés. Déclarer les nouveaux éléments
  indispensables dans updater.REQUIRED avant la construction.
* Copier windows/DokiShelf.ico et vérifier les sept tailles PNG dans les exécutables. Utiliser le même logo rond pour docs/DokiShelf.png et launcher/web/logo.svg.
  accepte un PNG carré embarqué dans le SVG ou les tracés de la grille historique de 64 unités. Les sept PNG de l’ICO sont vérifiés dans les trois exécutables.
* Compiler le lanceur .NET, vérifier les imports CPython embarqués, produire
  le MSI, extraire sa charge utile pour la comparer octet par octet au
  dossier portable, puis créer le ZIP.
* Démarrer le lanceur du ZIP extrait dans un dossier de test avec accents
  et espaces, sans navigateur. Interroger la page d'accueil et l'API
  locale authentifiée. Charger la page dans une fenêtre WebView2 masquée, vérifier
  la présence de #app puis interrompre proprement le service. Le poste de build
  doit disposer du runtime WebView2 pour ce test. Les scénarios de choix
  de fenêtre sont testés à part avec des sous-processus simulés.
* Les fichiers de sortie sont copiés seulement après succès des contrôles.

## Avant une publication

Tester sur machines virtuelles vierges l'installation, la mise à niveau,
la relance native et le démarrage explicite avec --browser, les restrictions de compte,
la réparation et la désinstallation avec bibliothèque réelle sauvegardée.
Vérifier le maintien de cette bibliothèque et des sauvegardes Ren'Py.
La comparaison du MSI décompressé ne couvre pas ces scénarios.
Le MSI emploie la version numérique 4.6.0.15 et autorise la réinstallation
pour cette même version. Conserver UpgradeCode et augmenter la version MSI
pour les futures livraisons. Mettre à jour aussi Launcher.cs, build.py,
WINDOWS.txt et updater.VERSION. Auditer les droits de redistribution,
signer le lanceur et DokiWindow.exe puis le MSI avec le certificat de l'éditeur et recalculer
les empreintes finales après signature. Ne pas publier cette bêta telle quelle.

## Complément pour les mises à jour par ZIP

Desktop-Setup.exe ajoute l’hôte à une application déjà mise à jour. La boîte
de sélection du dossier doit pointer vers le répertoire contenant app.py.
La compilation contrôle automatiquement sur des dossiers de test le refus de
versions incompatibles, les versions 3.1.0-beta.7 à 9, 3.2.0 à 1, 3.3.0-beta.1, 3.4.0-beta.1, 3.5.0-beta.1, 3.6.0-beta.1, 4.0.0-beta.1, 4.1.0-beta.1, 4.1.0-beta.2, 4.1.0-beta.3, 4.1.0-beta.4, 4.1.0-beta.5, 4.1.0-beta.6, 4.1.0-beta.7, 4.1.0-beta.8, 4.1.0-beta.9, 4.2.0-beta.1 à 5, 4.3.0-beta.1 et 4.4.0-beta.1 à 2, le runtime incomplet, la collision desktop, l’ajout initial, la préservation des
fichiers existants et la conservation d’une bibliothèque témoin.
Le test WebView2 vérifie les commandes agrandir, restaurer, réduire et les dialogues natifs alert, confirm et prompt, puis appelle downloadBlob et contrôle les octets écrits
dans un répertoire temporaire. Le processus du moteur doit pouvoir y écrire.

## Hébergement de la fenêtre du jeu

GameOverlay.cs vérifie le PID et le chemin, refuse les fenêtres plein écran,
sans titre, suspendues ou déjà hébergées, puis utilise SetParent. GamePanel
autorise un sous-panneau Win32 avec le même contexte DPI que le jeu si
Windows le permet. En cas d’incompatibilité le jeu reste indépendant.
Ressources Microsoft
- https://learn.microsoft.com/windows/win32/api/winuser/nf-winuser-setparent
- https://learn.microsoft.com/windows/win32/api/winuser/nf-winuser-setthreaddpihostingbehavior

OverlayTest.exe est généré dans le dossier temporaire de compilation.
Il crée un processus factice pour chaque contexte DPI de test, vérifie
GetParent, le masquage, la minimisation, la reprise puis la restitution
des styles et des coordonnées. Les jeux réels restent à tester séparément.
La fermeture normale détache la fenêtre. Un arrêt brutal du launcher ou
un blocage du moteur peut empêcher cette restitution. Aucune injection.

## Validation de l’image administrative MSI

Pour vérifier l’image physique extraite par Windows Installer, activer
cette option dans le processus de compilation uniquement.

    $env:DOKISHELF_CHECK_MSI_IMAGE='1'
    py -3 windows/build.py out cache
    Remove-Item Env:DOKISHELF_CHECK_MSI_IMAGE

Le test exécute msiexec /a dans un dossier temporaire où une sauvegarde
témoin existe déjà. Il compare le contenu de l’image aux fichiers du
portable et contrôle le témoin. Il ne lance aucune installation sur le
poste. Cette option requiert l’accès au service Windows Installer.
Le MSI conserve son UpgradeCode et planifie le retrait de l’ancienne
version après InstallInitialize afin de l’inclure dans la transaction.
Le contrôle du MSI décompilé vérifie aussi le périmètre par utilisateur,
les deux raccourcis et l’absence de règle de suppression de fichiers.

- https://learn.microsoft.com/windows/win32/msi/administrative-installation
- https://docs.firegiant.com/wix/schema/wxs/majorupgrade/

Les essais avec fenêtre factice vérifient également la capture PNG sur les quatre modes DPI, le refus d’un PID distinct, le rejet des valeurs de volume hors limites et la transmission unique d’un identifiant de raccourci. Contrôler séparément sur une machine de test les jeux accélérés par GPU, le mélangeur audio et la barre des tâches.

Le test natif 4.2 vérifie le placement du mini-lecteur, la capture réduite en mémoire et la restauration du jeu. Une fenêtre factice de classe SDL_app est recréée avec le même PID, d’abord sans bordure puis maximisée. Le test vérifie l’exclusion du dialogue, le rattachement et la restitution de l’état maximisé. Un jeu lançant un processus différent doit rester indépendant tant que ce PID n’est pas validé par le service.

Les essais de volume emploient des sessions simulées. Ils vérifient l’absence de baisse pour les sessions partagées ou d’un autre PID, la restitution exacte du niveau et la priorité des réglages manuels. Sur un poste avec sortie multimédia par défaut, vérifier aussi les transitions avec un flux PCM silencieux dans un processus de test dédié. L’arrêt forcé du lanceur peut interrompre la restauration de sa dernière session audio.
