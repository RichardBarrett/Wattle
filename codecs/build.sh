#!/usr/bin/env bash
# Build only from the accompanying pinned archives. No network access needed.
set -euo pipefail
source_root=$(cd -- "$(dirname -- "$0")" && pwd)
build_root=${1:?Usage: build.sh ABSOLUTE_BUILD_DIRECTORY}
case "$build_root" in /*) ;; *) echo 'Use an absolute build directory' >&2; exit 1;; esac
jobs=${WATTLE_BUILD_JOBS:-4}
mkdir -p "$build_root" "$build_root/prefix" "$build_root/bin" "$build_root/licenses"
prefix="$build_root/prefix"
export PKG_CONFIG_PATH="$prefix/lib/pkgconfig"
export CFLAGS='-O2 -fPIC'
export CXXFLAGS='-O2 -fPIC'
export CPPFLAGS="-I$prefix/include"
export LDFLAGS="-L$prefix/lib"
(cd "$source_root/sources" && sha256sum --check ../SHA256SUMS)
for name in x264 lame dav1d zimg ffmpeg; do
  mkdir -p "$build_root/$name"
  case "$name" in lame) archive=lame-3.100.tar.gz;; *) archive="$name.tar.gz";; esac
  tar -xzf "$source_root/sources/$archive" --strip-components=1 -C "$build_root/$name"
done
cd "$build_root/x264"
./configure --prefix="$prefix" --enable-static --enable-pic --disable-cli --disable-opencl
make -j"$jobs"
make install
install -Dm644 COPYING "$build_root/licenses/x264/COPYING"
cd "$build_root/lame"
./configure --prefix="$prefix" --disable-shared --enable-static --disable-frontend
make -j"$jobs"
make install
install -Dm644 COPYING "$build_root/licenses/lame/COPYING"
cd "$build_root/dav1d"
meson setup build --prefix="$prefix" --libdir=lib --buildtype=release --default-library=static -Denable_tools=false -Denable_tests=false
ninja -C build -j"$jobs"
ninja -C build install
install -Dm644 COPYING "$build_root/licenses/dav1d/COPYING"
cd "$build_root/zimg"
./autogen.sh
./configure --prefix="$prefix" --disable-shared --enable-static
make -j"$jobs"
make install
install -Dm644 COPYING "$build_root/licenses/zimg/COPYING"
cd "$build_root/ffmpeg"
./configure --prefix="$prefix" --disable-autodetect --enable-gpl --enable-version3 --enable-static --disable-shared --disable-doc --disable-debug --disable-ffplay --disable-network --enable-zlib --enable-libx264 --enable-libmp3lame --enable-libdav1d --enable-libzimg --pkg-config-flags=--static --extra-libs="-lstdc++ -lm"
make -j"$jobs"
install -m755 ffmpeg ffprobe "$build_root/bin/"
install -Dm644 COPYING.GPLv3 "$build_root/licenses/ffmpeg/COPYING.GPLv3"
"$build_root/bin/ffmpeg" -buildconf > "$build_root/BUILD-CONFIG.txt" 2>&1
