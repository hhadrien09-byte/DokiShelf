# DokiShelf for iPhone • native prototype

Standalone development branch for iOS 15+ on arm64. The native UIKit library imports your original PC DDLC ZIP and a trusted Ren’Py 7 mod ZIP through Files. Select a title to start the embedded player. Save before closing the app and reopen it to change games. Saves are separated by installation in Documents/Saves. Removing the app can remove all local data. Browser data is separate.

This is an experimental unsigned build for personal device tests. A successful build does not verify game compatibility. Mods can execute Python with access to the entire app container. Only install trusted archives. No DDLC game files, mods, signing identities or account data are included. Not affiliated with Team Salvato.

Run python -m unittest, install Pillow 11.3.0 and run python assemble.py from this folder on macOS. The workflow shows the full Xcode command and generates the IPA. Upstream SDKs are verified against fixed hashes. The player uses Ren’Py 7.8.7 and legacy Python 2.7 for compatibility. Changes to the engine and instructions for rebuilding with modified libraries are in assemble.py and the workflow. Upstream sources are available at https://www.renpy.org/release/7.8.7 and https://github.com/renpy/renpy-build.

This program contains free software licensed under a number of licenses, including the GNU Lesser General Public License. A complete list of software is available at https://www.renpy.org/l/license/. See also base/LICENSE.txt in the application. Third-party components and artwork remain the property of their respective owners.

