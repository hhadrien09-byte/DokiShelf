# Running DokiShelf from source

Use Windows x64 and Python 3.11 or newer. Run these commands in PowerShell from the repository root.

    py -3 -B windows/manifest.py
    py -3 -B launcher/app.py --data ../DokiShelf-test-data

Keep test profiles outside the repository. Never import personal saves, credentials or signing keys into the checkout. The development launcher can register desktop links. Use a separate Windows test account if you have a personal installation.

## Check a change

    Push-Location launcher
    py -3 -B -m unittest discover -s ../tests
    Pop-Location
    py -3 -B windows/test_startup.py

The [native build](BUILD.md) also tests window attachment, simulated focus changes, scaling, fullscreen transitions and WebView2. Use a disposable Windows machine to test the installer.

## Check a release

    py -3 -B windows/manifest.py
    py -3 -B windows/check_release.py

This last check compares the signed public update and portable package with the launcher files. Run it on a release candidate after rebuilding its artifacts. Native shell changes require an updated native build. Folder names in the repository are independent of paths inside the installed application.

## Preview the website

Open [docs/index.html](../docs/index.html) locally. The illustrated web catalog and public Windows package use different assets. Keep relative URLs under docs so GitHub Pages can serve the site from the project path. See the [credits](CREDITS.md) before adding illustrations.
