# Wattle

![Wattle icon](assets/icons/128.png)

[Source](https://github.com/RichardBarrett/Wattle) · [Issues](https://github.com/RichardBarrett/Wattle/issues) · [Privacy](PRIVACY.md) · [MIT licence](LICENSE)

The current release is version 1.0.5, with updated toolbar controls, accent colours, stable panel layout and source-built codec tools. Download published versions from [GitHub Releases](https://github.com/RichardBarrett/Wattle/releases). Wattle is not yet listed on Flathub.

Wattle is an independent Linux desktop app for your existing WhatsApp account. It opens the official WhatsApp Web site inside Electron. A separate desktop panel prepares media on your computer. You can use Wattle without VS Code, Node, ChatGPT, a paid API or a separate FFmpeg installation.

## Local packages on Fedora

The following instructions apply to packages you build locally. They are not links to published installers.

From the folder containing the release files, install the **RPM** with the software installer or run the following command.

```bash
sudo dnf install ./wattle-1.0.5-1.x86_64.rpm
```

Open **Wattle** from Applications. The desktop packages install under `/opt/wattle` and provide the `wattle` command. They are unsigned local builds for x86-64. Use only one of the builds below.

| Alternative | How to start |
| --- | --- |
| AppImage | Keep it in a permanent location, allow execution and open it. In Settings, **Add to Applications** creates a menu shortcut for your user. |
| Debian or Ubuntu | Run `sudo apt install ./wattle_1.0.5-1_amd64.deb` in the release folder. |

For a portable launch from a terminal, use these commands.

```bash
chmod +x Wattle-1.0.5-x86_64.AppImage
./Wattle-1.0.5-x86_64.AppImage
```

If FUSE cannot mount the AppImage, run `./Wattle-1.0.5-x86_64.AppImage --appimage-extract-and-run`. This needs temporary disk space. If your distribution restricts unprivileged user namespaces, use the native DEB or RPM installed system-wide so Electron can use its root-owned sandbox helper. Do not disable the sandbox.

## Link your phone

1. Open Wattle and wait for the WhatsApp QR code.
2. On your phone, open WhatsApp → **Linked devices** → **Link a device**. Scan the code on your own screen. The web page can also offer phone-number linking.
3. Leave **Stay logged in** enabled for persistent sign-in. Give WhatsApp time to sync chats. WhatsApp determines which history is available and when to relink.
4. To disconnect, use WhatsApp Web’s **Log out** or remove the linked device on your phone. Quitting or uninstalling Wattle does not explicitly log you out.

Wattle uses its own browser profile. It does not import your ZapZap session. The WhatsApp page has no Node.js integration or local app bridge. Camera and microphone access are enabled by default for WhatsApp Web and can be disabled in Wattle settings. Operating-system permissions still apply. External web links ask before opening in the default browser. Wattle has no analytics, AI calls or automated message sending.

## Share a file

For an ordinary attachment, use WhatsApp’s **+** menu, drag the file into a chat, or paste an image with **Ctrl+V**. Use **Document** to send an original file without media conversion.

For files WhatsApp might reject, click the image-and-cog **Prepare media** icon in the title bar, or press **Ctrl+M**. Drop files on the panel or choose them with the file picker. Wattle checks them locally and converts when needed. Drag the ready file from the panel to the open chat. Review it and press **Send** in WhatsApp. You can instead **Save copy** and attach from disk, which also works when a desktop blocks cross-window dragging.

| What you select in Prepare media | What happens |
| --- | --- |
| MP4, MKV, AVI, MOV, WebM and other supported containers | Compatible H.264/AAC streams can be reused. H.265, VP9, AV1 and other incompatible video are converted to H.264 MP4 with AAC when audio is present. |
| FLAC, WAV, Ogg, Opus, M4A, AAC, MP3 | Compatible MP3 or AAC files pass through. Other supported audio becomes MP3. |
| JPEG, PNG, WebP, GIF, HEIC, AVIF, TIFF, BMP | Common images pass through. Other readable still images become JPEG or PNG. |
| Other files | Kept as documents. Use WhatsApp’s document picker if needed. |

**Always re-encode** applies to the next files you add. Use it if an apparently compatible file fails in WhatsApp. Re-encoding can reduce quality. Video re-encoding uses the first video and audio tracks, up to 1920 pixels on the long edge, with stereo audio. Subtitles, extra tracks and some metadata are omitted. Unknown formats, damaged files, protected content and unusual codecs may fail. WhatsApp still controls accepted media, inline playback, attachment sizes and compression. The panel cannot guarantee acceptance or shrink every video below a size limit.

The converter never edits selected inputs. Temporary copies live in the private Wattle profile until **Quit**, including after removal from the list so in-progress uploads can finish. Finish sending or save a copy before quitting. After an abnormal shutdown Wattle clears leftover conversions at the next launch.

## Desktop controls

| Action | Shortcut |
| --- | --- |
| Prepare media | Ctrl+M |
| Settings | Ctrl+, |
| Close side panel | Esc |
| Reload WhatsApp | Ctrl+R |
| Chat zoom | Ctrl++, Ctrl+− or Ctrl+0 |
| Close window | Ctrl+W |
| Quit, even if tray mode is on | Ctrl+Q |

**Start at login** launches Wattle automatically. Enable **Start minimised** to start with the window minimised on the taskbar. Open Wattle from Applications or its taskbar button to restore it.

Right-click an underlined misspelling in the message input for suggested corrections or **Add to dictionary**. Spell-checking uses your system language and checks words locally after its dictionary downloads.

Settings controls the light, dark or system theme and Wattle’s accent colour. The eight swatches show the current choice with an outline and checkmark. Opening a panel overlays the chat area without changing the chat-list width. Set WhatsApp’s theme to its system default if it overrides the desktop colour scheme. Enable notifications in WhatsApp and in your desktop’s notification settings. The unread count follows WhatsApp’s window title. The title bar and tray show unread activity even on desktops without launcher badges.

Tray behaviour and start at login are opt-in. Some GNOME sessions hide tray icons without an AppIndicator extension. Reopening Wattle restores the existing window. Moving a portable file requires re-adding the shortcut and re-enabling startup. Settings and sign-in state are under `$XDG_CONFIG_HOME/Wattle`, usually `~/.config/Wattle`. Keep this directory private.

## Build and edit

Open this folder in VS Code. Use Node.js 22.12 or later with npm, Git, curl, tar, xz, ImageMagick and squashfs-tools on x86-64 Linux. The first build needs network access. Development uses pinned dependencies and checksums for the bundled media and packaging tools.

```bash
npm ci
npm run codecs
npm test
npm start
```

Press **F5** after installing dependencies to launch the VS Code configuration with its own debug profile. Quit a running development instance before testing the packaged app. Run `npm run package` to create the AppImage, RPM and DEB under `release/`. The packaging script can also run a single target, for example `npm run build && node scripts/package.mjs rpm`. Keep Electron and the codec tools current when rebuilding. There is no background updater.

For the existing user-local Fedora layout, quit Wattle and run `scripts/install-local.sh` after building the RPM. It installs the RPM payload under `~/.local/share/wattle`, updates the launcher and icon caches, and leaves the private profile in place.

The scalable icon master is `assets/icon.svg`. `npm run icons` regenerates all transparent PNG sizes and the unread tray variant using ImageMagick; every build runs it automatically. Native packages include the scalable master and sizes from 16 to 512 pixels.

The TypeScript app is under `src/`, the local interface is under `ui/`, and packaging scripts are under `scripts/`. Run the tests after downloading the pinned codecs to exercise HEVC, HDR and HEIC. No account or real messages are needed for automated tests.

## Remove

Turn off startup at login and log out first. Use `sudo dnf remove wattle` on Fedora or `sudo apt remove wattle` on Debian. For a portable install, remove the AppImage and any Wattle-specific shortcut from your personal Applications folder. The AppImage shortcut is `io.github.richardbarrett.Wattle.desktop` under `$XDG_DATA_HOME/applications`, typically `~/.local/share/applications`. Removing the app leaves the private profile in place.

Wattle is unaffiliated with WhatsApp or Meta. Availability depends on the official web service. See [third-party components](THIRD_PARTY.md).


## Publication and licences

The Wattle source and original artwork are MIT licensed. Electron, Chromium, FFmpeg and other dependencies keep their own licences. See [third-party components](THIRD_PARTY.md) and [publication status](docs/PUBLISHING.md).

Wattle was developed with extensive OpenAI Codex assistance, including its application code, tests, artwork, documentation and packaging scripts. Richard Barrett has tested its main functionality locally. This is the project’s first public source release.
