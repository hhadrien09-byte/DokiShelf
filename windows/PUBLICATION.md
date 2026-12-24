# Windows release process

The project maintainer reviews releases before publication. Only publish the public edition. The Windows installer is currently unsigned. The update channel has its own publisher key and signature. See [policy](https://hhadrien09-byte.github.io/DokiShelf/policy.html#signing).

1. Update version identifiers, check third-party notices and run the Windows tests. Keep personal profiles, signing keys and local build caches outside this checkout.
2. Run windows/manifest.py with the output path of a temporary update package. Use windows/makefeed.py on the publisher machine to create the signed channel in docs/updates. Never replace the public verification key without planning migration for existing clients.
3. Build the installer and portable distribution per BUILD.md. Refresh the accepted edition manifests in FullSetup.cs. Rebuild the setup wrapper after any MSI change and regenerate docs/downloads/SHA256SUMS.txt.
4. Verify the signed package with windows/check_release.py. Refresh the Windows runner hashes in Check-Hosted.ps1. Test clean installation, repair and removal on a disposable Windows machine. Test upgrading from the preceding release separately.
5. Keep the signed package available before updating release.json. Check the HTTPS endpoint without redirects. Verify both automatic installation and manual reminders on a test profile.
6. Changes to the embedded Python runtime and native Windows shell require an updated installer.
