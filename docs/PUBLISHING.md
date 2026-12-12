# Publication status

Updated 13 December 2026. The public project is https://github.com/RichardBarrett/Wattle. The source is MIT licensed by Richard Barrett. Version 1.0.1 includes the desktop icon and launcher fixes.

## Source release

Publish only the Git-tracked source. The source-release script checks tracked paths and creates an archive from Git, so private browser profiles, linked devices, build caches and media do not become part of the download. Run `node scripts/source-release.mjs` from a clean committed checkout. GitHub also provides source archives for tags.

CI compiles TypeScript, verifies the downloaded codec tools, runs the tests and validates the desktop metadata. It does not publish binaries. There are no repository secrets required for the test workflow.

## Public binary release

Do not publish the current bundled RPM, DEB or AppImage until the corresponding-source requirements for the bundled FFmpeg build and its enabled libraries are satisfied. THIRD_PARTY.md identifies the build. Upstream source hyperlinks alone do not establish a complete corresponding-source distribution. A practical next step is a smaller codec build made from pinned sources, with all sources, patches, build scripts and notices archived beside its binaries. Check the obligations for Electron/Chromium components too.

The existing package script remains available for local builds. It is not an automatic public release workflow. The installed user application has not been replaced as part of publication preparation.

## Flathub

Wattle has not been submitted and has no Flathub manifest. Under the requirements checked on 13 December 2026, Flathub prohibits AI-generated or AI-assisted manifests. A human must independently write and review that file. AI agents must also not author the submission commit messages, submission description, or review responses. This project contains extensive AI-generated material in its application code, tests, icon, documentation and packaging tooling. A human submitter must disclose the affected parts and approximate extent in their own words.

The project is very new. Flathub generally expects a meaningful development history, real use and a commitment to maintenance. No acceptance date is promised. Keep real history and user reports as the project matures.

A human packager should read Flathub's current requirements directly and arrange an offline build from source using a current runtime. Do not reuse the native package's precompiled codec payload as a substitute for the source build required by Flathub. Test the actual Flatpak's file selection, media preparation, drag-and-drop, camera, microphone, notifications, sandbox permissions and desktop integration. Autostart also needs a portal implementation rather than writing outside the sandbox. Current source code writes an XDG autostart entry and therefore still needs adaptation for a Flatpak.

The public application ID is `io.github.richardbarrett.Wattle`. The previous private build used `au.wattle.Desktop`. Standard packages continue to use the existing Wattle profile by application name. A Flatpak will have a separate profile. Account data must not be shipped with it.

AppStream metadata is in data/. Store screenshots still need to be captured from a clean account-free profile, checked for private content, uploaded to stable public URLs and added to that metadata.

Official references are https://docs.flathub.org/docs/for-app-authors/requirements and https://docs.flathub.org/docs/for-app-authors/submission.


## Codec source build preparation

The codecs/ directory pins FFmpeg and its four added libraries by source URL and SHA-256. scripts/build-codecs.mjs assembles all five archives and the offline build script into Wattle-codec-sources.tar.gz. The build uses H.264 encoding, MP3 encoding, AV1 decoding and HDR tone mapping. HEVC decoding comes from FFmpeg itself. It excludes the many additional libraries in the previous external bundle. This is preparation for a future public binary release and does not by itself certify all binary redistribution requirements.

Run node scripts/build-codecs.mjs to download, verify and build on x86-64 Linux. See the generated archive README for build dependencies. Test the converter using WATTLE_TEST_CODECS_DIR=/absolute/path/to/.cache/built-codecs/bin npm test. npm run codecs supplies the separate fixture generators used by the tests. The fixture tools are not part of the smaller converter build.
