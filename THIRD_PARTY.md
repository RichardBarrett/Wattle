# Third-party components

- [Electron 45.7.0](https://github.com/electron/electron/releases/tag/v45.7.0) ships with its MIT licence and a Chromium notices file in the executable directory, named `LICENSE` and `LICENSES.chromium.html`.
- The local converter invokes the standalone [FFmpeg and FFprobe build N-129876-gaf226e2171](https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/tag/autobuild-2026-12-11-12-45). Its GPL version 3 licence is included at [assets/FFmpeg-LICENSE.txt](assets/FFmpeg-LICENSE.txt). See the [FFmpeg source revision](https://github.com/FFmpeg/FFmpeg/tree/af226e2171) and [build recipes](https://github.com/FFmpeg-Builds/FFmpeg-Builds). The command-line tools are separate processes. Run `ffmpeg -buildconf` against the bundled executable for build options.
- The portable package uses [AppImage type 2 runtime 20251108](https://github.com/AppImage/type2-runtime/releases/tag/20251108). The native packages are built with [nFPM 2.49.2](https://github.com/goreleaser/nfpm/releases/tag/v2.49.2).
- WhatsApp and the WhatsApp Web interface belong to their respective owners. The website is loaded from [web.whatsapp.com](https://web.whatsapp.com/). Wattle does not bundle a copy of that site.

## Binary distribution status

Public releases currently provide Wattle source only. The local packaging script bundles a GPL-enabled FFmpeg build with many libraries. Before redistributing those binaries, assemble and host the complete corresponding sources, applicable notices, patches and build instructions for the build and its enabled libraries. Merely linking to upstream repositories is insufficient. These requirements also apply if the application wrapper is MIT licensed. See https://ffmpeg.org/legal.html and docs/PUBLISHING.md.

The original Wattle icon, source, tests and documentation use the repository MIT licence. Third-party software and trademarks remain under their respective terms.
