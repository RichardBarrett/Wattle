#!/usr/bin/env bash
# Install the built RPM payload without sudo, matching Wattle's user-local layout.
set -euo pipefail
project_dir=$(cd -- "$(dirname -- "$0")/.." && pwd)
data_dir=${XDG_DATA_HOME:-"$HOME/.local/share"}
version=$(node -p "require(process.argv[1]).version" "$project_dir/package.json")
package_file="$project_dir/release/wattle-${version}-1.x86_64.rpm"
stage_dir=$(mktemp -d)
trap 'rm -rf -- "$stage_dir"' EXIT
(cd "$stage_dir"; rpm2cpio "$package_file" | cpio -idm --quiet)
# The caller must quit Wattle before replacing its executable.
if pgrep -f "^$data_dir/wattle/wattle( |$)" >/dev/null; then
  echo 'Quit Wattle before installing.' >&2
  exit 1
fi
mkdir -p "$data_dir/wattle" "$data_dir/applications" "$data_dir/icons/hicolor" "$HOME/.local/bin"
cp -a "$stage_dir/opt/wattle/." "$data_dir/wattle/"
cp -a "$stage_dir/usr/share/icons/hicolor/." "$data_dir/icons/hicolor/"
python3 - "$stage_dir/usr/share/applications/io.github.richardbarrett.Wattle.desktop" "$data_dir" <<'PY'
from pathlib import Path
import sys
source, data = Path(sys.argv[1]), Path(sys.argv[2])
exe = str(data / 'wattle/wattle')
exe = exe.replace('\\', '\\\\').replace('"', '\\"').replace('`', '\\`').replace('$', '\\$').replace('%','%%').replace('\\','\\\\')
text = source.read_text().replace('Exec=wattle\n', f'Exec="{exe}"\n')
(data / 'applications/io.github.richardbarrett.Wattle.desktop').write_text(text)
PY
ln -sfn "$data_dir/wattle/wattle" "$HOME/.local/bin/wattle"
update-desktop-database "$data_dir/applications"
gtk-update-icon-cache --force --ignore-theme-index "$data_dir/icons/hicolor"
desktop-file-validate "$data_dir/applications/io.github.richardbarrett.Wattle.desktop"
