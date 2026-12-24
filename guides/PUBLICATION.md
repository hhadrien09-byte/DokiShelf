# Windows release process

The project maintainer reviews releases before publication. Only publish the public edition. The Windows installer is currently unsigned. The update channel has its own publisher key and signature. See [policy](https://hhadrien09-byte.github.io/DokiShelf/policy.html#signing).

1. Update version identifiers, check third-party notices and run the Windows tests. Keep personal profiles, signing keys and local build caches outside this checkout.
2. Run windows/manifest.py with the output path of a temporary update package. Use windows/makefeed.py on the publisher machine to create the signed channel in docs/updates. Never replace the public verification key without planning migration for existing clients.
3. Build the installer and portable distribution per BUILD.md. Refresh the accepted edition manifests in FullSetup.cs. Rebuild the setup wrapper after any MSI change and regenerate docs/downloads/SHA256SUMS.txt.
4. Verify the signed package with windows/check_release.py. Refresh the Windows runner hashes in Check-Hosted.ps1. Test clean installation, repair and removal on a disposable Windows machine. Test upgrading from the preceding release separately.
5. Keep the signed package available before updating release.json. Check the HTTPS endpoint without redirects. Verify both automatic installation and manual reminders on a test profile.
6. Changes to the embedded Python runtime and native Windows shell require an updated installer.

## Windows build evidence

[Build Windows from source](../.github/workflows/build-windows.yml) compiles the main branch on GitHub-hosted Windows after launcher, packaging or workflow changes. It also supports manual runs on main. The job has read-only repository access. It does not use publisher keys. Its unsigned test artifact expires after seven days. The Microsoft bootstrapper can change independently and its hash is recorded for each run.

For a signing review, record the run URL, commit and artifact digest. Check BUILD.txt and SHA256SUMS.txt against the run. Review any changes to build scripts, dependencies and workflow permissions. A separate [Windows checks](../.github/workflows/windows.yml) job exercises upgrades using the installers already in docs/downloads. Those tests do not establish that a new candidate has been installed.

Before enabling a signing provider, confirm account MFA, validate all dependency licenses and agree the signing scope. Only submit DokiShelf binaries. Preserve Microsoft and Python signatures. Sign the launcher and desktop host before packaging, the MSI before wrapping it, then the final installer. Verify the signer, timestamp and product metadata at each stage. Regenerate checksums and test the final signed packages on a clean Windows machine. Never label an unsigned candidate as signed.
