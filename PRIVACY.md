# Privacy

Wattle loads the official WhatsApp Web service at https://web.whatsapp.com. WhatsApp handles your account, messages and synchronization under its own privacy policy. Wattle is independent of Meta and WhatsApp.

Wattle does not operate a server, collect analytics, send files to an AI service or charge for access. Electron and the WhatsApp website communicate with the services required by the website. Your linked account and browser storage stay in Wattle's local profile. The profile can contain sensitive information and should not be shared in bug reports.

Preparing media invokes FFmpeg and FFprobe on your computer. Selected files are never modified. Converted copies remain in a private folder in the profile until Wattle quits, or until its next launch after an abnormal shutdown. Only attaching and sending through WhatsApp uploads a file. Files you explicitly save elsewhere remain until you remove them.

Camera and microphone access for WhatsApp Web is enabled by default. Capture begins only when requested by WhatsApp, and operating-system permissions still apply. You can disable either device in Settings. Existing saved choices are preserved. Turning either off reloads the page to stop capture. The clipboard is accessed through explicit user interactions such as paste. External web links require confirmation before opening in your default browser.

Spelling is checked locally using Electron’s built-in dictionaries. Dictionary files are downloaded from Google’s CDN by default; typed words and messages are not sent there for spell-checking. Words you add to the dictionary stay in Wattle’s local profile.

Ordinary installations store the profile under $XDG_CONFIG_HOME/Wattle, typically ~/.config/Wattle. Uninstalling the executable does not erase that profile. Log out through WhatsApp or remove the linked device on your phone to revoke its access.

When you use GitHub to download releases, report issues or contribute, GitHub processes those interactions under its own policies. Avoid including messages, contact details, phone numbers, QR codes or your browser profile in public reports.
