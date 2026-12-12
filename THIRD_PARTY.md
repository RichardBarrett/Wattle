# Third-party components

The Wattle application and its original artwork use the repository MIT licence. Dependencies keep their own terms.

## Browser

Packages use unmodified [Electron 45.7.0](https://github.com/electron/electron/releases/tag/v45.7.0). The executable folder includes its MIT LICENSE and LICENSES.chromium.html covering Chromium and its other components. Wattle-browser-sources.tar.gz accompanies public installer releases. It contains Electron's sources and patches, the matching Chromium FFmpeg codec sources and Chromium build scripts. Its README identifies the source revisions and build instructions. scripts/browser-sources.mjs verifies the source contents before archiving them.

## Media converter

Public installer candidates use FFmpeg revision af226e2171027c5a85ea64a3f5e5f315307a54eb built with x264, LAME, dav1d and zimg. FFmpeg's resulting binary is GPL-3.0-or-later. Sources, original licence texts and an offline build script are provided together as Wattle-codec-sources.tar.gz. Pins are in codecs/sources.json. All component sources are unmodified. The package copies their licence texts and the FFmpeg build configuration into resources/app/assets. FFmpeg and FFprobe run as separate processes.

The older development fixture tools downloaded by npm run codecs come from the FFmpeg-Builds project. They are used to generate test inputs with additional encoders. They are not included in the source-built public installer candidates. Ordinary npm run package still supports the older codec bundle for local use; use WATTLE_BUILT_CODECS_DIR to select the source-built tools for redistribution.

## Packaging helpers

The portable package uses [AppImage type 2 runtime 20251108](https://github.com/AppImage/type2-runtime/releases/tag/20251108). Its MIT licence is included as assets/AppImage-LICENSE.txt. The browser source bundle also contains the runtime source, its libfuse patch, and the libfuse and squashfuse sources pinned by its build script. Native packages are built with [nFPM 2.49.2](https://github.com/goreleaser/nfpm/releases/tag/v2.49.2), which is a build-only helper. Binary packaging retains Electron's own third-party notices. Source archive download links must remain beside installer downloads.

## WhatsApp

WhatsApp and the WhatsApp Web interface belong to their respective owners. The website loads from https://web.whatsapp.com. Wattle is independent of WhatsApp and Meta and does not bundle a copy of the site.
