# DokiShelf

Independent Windows launcher for Doki Doki Literature Club mods. Unaffiliated with Team Salvato. The 4.6.0-beta.14 source tree contains neither DDLC nor any mods, player libraries, saves or compiled dependencies.

The website displays 620 mod illustrations and 685 descriptions across 926 listings. The public Windows package uses the book symbol and omits embedded third-party mod artwork, summaries and notes. See [credits and corrections](https://hhadrien09-byte.github.io/DokiShelf/policy.html#credits).

[Download DokiShelf](https://hhadrien09-byte.github.io/DokiShelf/#download) · [Discord support](https://discord.gg/T9FUtDyJav) · [Code signing policy](https://hhadrien09-byte.github.io/DokiShelf/policy.html#signing)

## Development

Use Windows x64 with Python 3.11 or newer. From a new checkout run

    py -3 -B windows/manifest.py
    py -3 -B app.py --data "../DokiShelf-test-data"

Use a separate test folder. Keep personal profiles outside the source tree. Do not apply a review build over your normal launcher.

## Tests

    py -3 -B -m unittest discover -s tests
    py -3 -B windows/test_startup.py

See [Windows builds](windows/BUILD.md) for MSI generation. Keep the output and download cache outside the checkout. The optional setup.ps1 wrapper also needs a Microsoft-signed WebView2 bootstrapper.

## Reporting issues

Use a bug report or a catalog correction. Never attach library.json, saves, tokens or unredacted logs. Contact the maintainer privately for security issues.

## Installation

The Windows x64 installer includes Python and creates Desktop and Start menu shortcuts. WebView2 may require a download from Microsoft. The installer registers the dokishelf:// protocol for links from Discover. To uninstall, close DokiShelf and all games, back up Bibliotheque and %APPDATA%\RenPy, then use Windows Settings → Apps → Installed apps → DokiShelf → Uninstall. Keep the data folders if you plan to reinstall.

## Code signing policy

Windows binaries are unsigned. The signed update feed verifies application packages independently. Updates are served from [GitHub Pages](https://hhadrien09-byte.github.io/DokiShelf/updates/release.json). See [security reports](SECURITY.md), [privacy](PRIVACY.md) and [release preparation](windows/PUBLICATION.md).

## License

The [MIT license](LICENSE) covers original DokiShelf source code and original documentation. It does not grant rights to the game, mods, names, trademarks, third-party illustrations, catalog data, bundled runtimes or libraries. Third-party notices and terms still apply. See [credits and sources](CREDITS.md).
