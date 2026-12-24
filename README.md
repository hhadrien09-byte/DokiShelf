<p align="center">
  <img src="docs/DokiShelf.png" width="104" alt="">
</p>

<h1 align="center">DokiShelf</h1>
<p align="center">Find your next DDLC mod and pick up where you left off.</p>

<p align="center">
  <strong><a href="https://hhadrien09-byte.github.io/DokiShelf/#download">Download for Windows</a></strong>
  &nbsp; · &nbsp; <a href="https://hhadrien09-byte.github.io/DokiShelf/#catalog">Browse 926 mods</a>
  &nbsp; · &nbsp; <a href="https://discord.gg/T9FUtDyJav">Join Discord</a>
</p>

[![DokiShelf home screen on Windows](docs/home.png)](https://hhadrien09-byte.github.io/DokiShelf/)

## Start playing

1. Download the **Windows x64 installer** or extract the [portable edition](https://hhadrien09-byte.github.io/DokiShelf/#download) into a writable folder. Python is included. WebView2 may need an internet connection.
2. Keep a clean copy of [Doki Doki Literature Club](https://ddlc.moe/) for mods that require the original game. Finish the original story first.
3. Pick a mod in **Discover** and choose **Install in DokiShelf**. The installer registers website links and adds shortcuts to the desktop and Start menu.

> **Beta 15** · The Windows installer is unsigned. Keep Windows security protections enabled. Check the [file hashes](docs/downloads/SHA256SUMS.txt) and review a mod’s original release before running it. The launcher’s update signature covers DokiShelf updates only.

**Upgrading from beta 14?** Run the new installer with DokiShelf closed to get the round Windows icon and the Alt+Tab fix. In-app updates refresh the interface but cannot replace the Windows executables.

## Your library

- Filter by character, genre, language, length or release status. Save interesting mods for later and queue downloads.
- Launch a compatible mod inside DokiShelf. Press **F9** to switch between the game and your library, **F11** for fullscreen or **F12** for a screenshot.
- Back up saves, track playtime and rank finished mods. Uninstall game files while keeping a library entry and its ranking.

<details>
<summary>Updates, backups and uninstalling</summary>

Signed updates install on exit when the launcher is idle. Turn off automatic installation under **Settings → Maintenance and updates** to get a reminder on each launch instead. Offline mode suppresses update requests.

Back up the **Bibliotheque** folder and **%APPDATA%\RenPy** before changing installations. Close DokiShelf and any games, then use **Windows Settings → Apps → Installed apps → DokiShelf → Uninstall**. Keep the data folders if you plan to reinstall.

</details>

## Help and contributions

[Report a bug](https://github.com/hhadrien09-byte/DokiShelf/issues/new?template=bug.md) · [Correct a catalog entry](https://github.com/hhadrien09-byte/DokiShelf/issues/new?template=catalog.md) · [Report a security issue privately](.github/SECURITY.md)

| Folder | Contents |
| --- | --- |
| [launcher](launcher/) | Local service, catalog, game integration and [interface](launcher/web/) |
| [windows](windows/) | Native window, installer, build and signing tools |
| [tests](tests/) | Automated tests for the launcher and update recovery |
| [docs](docs/) | GitHub Pages website, downloads and signed update feed |
| [guides](guides/) | [Development](guides/DEVELOPMENT.md), [Windows build](guides/BUILD.md) and [release process](guides/PUBLICATION.md) |

[Windows checks](https://github.com/hhadrien09-byte/DokiShelf/actions/workflows/windows.yml) · [Privacy](guides/PRIVACY.md) · [Code signing policy](https://hhadrien09-byte.github.io/DokiShelf/policy.html#signing) · [Credits](guides/CREDITS.md)

DokiShelf is an independent fan project unaffiliated with Team Salvato. DDLC and mods are distributed separately. The [MIT license](LICENSE) covers original DokiShelf code and documentation. Game assets, third-party logos, descriptions, catalog data and bundled dependencies retain their own terms.
