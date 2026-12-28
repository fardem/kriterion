# Third-party software in the Docker image

Kriterion itself is under the MIT licence (`LICENSE`). The Docker image
`fardem/kriterion` also contains the software below. ffmpeg runs as a program
of its own and is not linked into Kriterion.

| Software | Licence | Licence text in the image | Source code |
|---|---|---|---|
| ffmpeg 9.0.2, built with `--enable-gpl` | GPL-2.0-or-later | `/usr/share/doc/ffmpeg/` | <https://ffmpeg.org/releases/ffmpeg-9.0.2.tar.xz>, unchanged; build options in the [`Dockerfile`](https://github.com/fardem/kriterion/blob/main/Dockerfile) |
| libx264, Debian package `libx264-164` | GPL-2.0-or-later | `/usr/share/doc/libx264-164/copyright` | <https://sources.debian.org/src/x264/> |
| libvips and the libraries built into it, npm package `@img/sharp-libvips-linux-*` | LGPL-3.0-or-later, some parts MIT, BSD or MPL | `/usr/share/common-licenses/LGPL-3`; list in the `README.md` of the package | <https://github.com/lovell/sharp-libvips> |
| SQLite3 Multiple Ciphers, built into `better-sqlite3-multiple-ciphers` | MIT, Copyright (c) 2006-2025 Ulrich Telle | same wording as `LICENSE` | <https://github.com/utelle/SQLite3MultipleCiphers> |
| other npm packages | MIT, Apache-2.0, BSD, ISC | `/app/node_modules/<package>/` | <https://www.npmjs.com> |
| Node.js | MIT | `/usr/local/LICENSE` | <https://github.com/nodejs/node> |
| other Debian packages | see there | `/usr/share/doc/<package>/copyright` | <https://sources.debian.org> |
