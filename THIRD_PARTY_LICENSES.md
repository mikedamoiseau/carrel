# Third-Party Licenses

Carrel is released under the MIT License (see [`LICENSE`](./LICENSE)). It links
against, bundles or ships the following third-party components. Each entry below
credits the upstream project and states how Carrel uses it. Entries for native
libraries and the dictionary point at the canonical license text. Entries for
fonts and icons reproduce the license text and copyright notices in full,
because those components are copied into Carrel's own files and their licenses
require the notice to travel with them.

The full text of every license referenced here is available at
<https://opensource.org/licenses> and mirrored by the upstream projects.

Rust crate dependencies are enumerated with their licenses in
[`Cargo.lock`](./Cargo.lock); JavaScript dependencies in
[`pnpm-lock.yaml`](./pnpm-lock.yaml). The entries below call out only
the components that affect distribution: native libraries that Carrel links
to or ships in its release artifacts, the dictionary data, and the fonts and
icons bundled into the app.

---

## libmobi

- **Upstream:** <https://github.com/bfabiszewski/libmobi>
- **License:** GNU Lesser General Public License v3.0 or later (LGPL-3.0-or-later)
- **License text:** <https://www.gnu.org/licenses/lgpl-3.0.html>
- **How Carrel uses it:** Carrel links against libmobi to parse MOBI / AZW /
  AZW3 (KF8) ebook files. The link mode differs by platform — see
  *Distribution* below. Enabled when Carrel is built with the `mobi` cargo
  feature.
- **Platform availability:** MOBI support is compiled into **Linux**,
  **arm64 (Apple Silicon) macOS**, and **Windows** release builds. The
  **x86_64 (Intel) macOS** build is the only release that ships without
  MOBI support — Homebrew on the macos-latest CI runner installs an
  arm64-only libmobi.dylib that cannot be linked into an x86_64 target.

### Distribution

Carrel's link mode for libmobi is platform-specific:

- **Linux** and **arm64 macOS**: libmobi is **dynamically linked** at
  process load time. The release binaries do **not** ship libmobi —
  end users **must install libmobi before first launch**, otherwise the
  app fails to start (not just MOBI open). Install from the system
  package manager:
  - macOS (Apple Silicon): `brew install libmobi`
  - Debian / Ubuntu: `sudo apt install libmobi0` (the `.deb` package
    declares this as a dependency, so a typical `apt install` of Carrel
    pulls libmobi in automatically)
  - Fedora / RHEL: `sudo dnf install libmobi`

- **Windows**: libmobi is **statically linked** into `carrel.exe`. The
  Tauri bundler does not place sibling DLLs where the OS loader expects
  them at process start, so the Windows build of libmobi is produced as
  a self-contained `mobi.lib` static archive (CMake configured with
  `BUILD_SHARED_LIBS=OFF`, `USE_ZLIB=OFF`, `USE_LIBXML2=OFF`) and baked
  directly into the executable. End users do **not** install libmobi
  separately on Windows.

### LGPL compliance notes

LGPL v3+ permits both dynamic and static linking from MIT-licensed
applications, subject to the obligations below. The dynamic and static
paths satisfy the *relinking* obligation differently; both are addressed.

1. **Attribution.** This file and the in-app About screen identify
   libmobi, its license, and its upstream source.
2. **License availability.** The LGPL v3 text is available at the link
   above and is reproduced in the upstream libmobi repository's
   `COPYING` file.
3. **Source availability.** libmobi's source is published on GitHub at
   the upstream URL. The exact commit Carrel links against is pinned by
   `LIBMOBI_VERSION` in
   [`.github/workflows/release.yml`](./.github/workflows/release.yml)
   so any release can be matched to the specific upstream revision.
   Carrel does not carry a fork or apply patches.
4. **Relinking.**
   - **Linux / arm64 macOS (dynamic):** Users may replace the shipped
     shared library with their own compatible build of libmobi without
     modifying or rebuilding Carrel. No further action is required from
     the application beyond the dynamic-library layout.
   - **Windows (static):** LGPL §6 requires that recipients be able to
     re-link Carrel against a modified libmobi. The complete chain
     needed for this is published openly:
     - Carrel's source is on GitHub under MIT — see [the repository root](./).
     - The libmobi commit Carrel statically links is pinned by SHA in
       `release.yml` (see *Source availability* above) and the exact
       CMake recipe used to produce the static archive is in the
       same workflow file (`Build libmobi (Windows)` step).
     - A user wishing to substitute a modified libmobi can rebuild
       Carrel from source against a different libmobi by changing the
       pinned SHA (or by replacing `.libmobi-windows/lib/mobi.lib`
       in the build tree before `cargo build`) and re-running the
       Tauri build. The same `LIBMOBI_INCLUDE_DIR` / `LIBMOBI_LIB_DIR`
       env vars used by CI are honoured by `carrel-core/build.rs`.

     If you need pre-built object files (`.obj`) or the unmodified
     `mobi.lib` Carrel shipped a particular Windows release with, open
     an issue on the GitHub repository and we will provide them.
5. **Modifications.** Carrel does not modify libmobi. If that ever
   changes, the modified source will be published alongside the
   release.

---

## pdfium (Chromium PDF engine)

- **Upstream:** <https://pdfium.googlesource.com/pdfium/>
- **Binary distribution:** <https://github.com/bblanchon/pdfium-binaries>
- **License:** BSD-3-Clause (Carrel uses the Chromium-style "New BSD" license
  text)
- **License text:** <https://pdfium.googlesource.com/pdfium/+/refs/heads/main/LICENSE>
- **How Carrel uses it:** Dynamically linked to render PDF pages into
  bitmaps for the Reader. Bindings are provided by the
  [`pdfium-render`](https://crates.io/crates/pdfium-render) Rust crate.
- **Distribution:** Release builds bundle the pdfium shared library in
  `src-tauri/resources/`, fetched at build time by
  [`scripts/download-pdfium.sh`](./scripts/download-pdfium.sh).

---

## unrar / unrar_sys

- **Upstream:** <https://www.rarlab.com/rar_add.htm> (via the
  [`unrar`](https://crates.io/crates/unrar) Rust crate)
- **License:** The UnRAR source is distributed under the **UnRAR license**,
  which permits use for decompression but explicitly forbids using the
  source to develop RAR-compatible compression tools. Carrel only reads RAR
  / CBR archives, so this restriction is not at issue.
- **License text:** Included in the upstream source and reproduced in the
  `unrar_sys` crate.
- **How Carrel uses it:** Statically linked for CBR (comic book RAR) archive
  support.

---

## Princeton WordNet 3.1 (in-reader dictionary)

- **Upstream:** <https://wordnet.princeton.edu/> (WNdb-3.1 database)
- **License:** The **WordNet License** — a permissive BSD-style license that
  allows use, copying, modification, and distribution (including commercial)
  provided the copyright notice and license text are retained. See
  <https://wordnet.princeton.edu/license-and-commercial-use>.
- **Copyright:** WordNet 3.1 Copyright 2011 by Princeton University. All
  rights reserved.
- **How Carrel uses it:** The optional offline dictionary artifact (feature
  F-1-1) is a prebuilt SQLite database derived from WordNet 3.1 — single-word
  lemmas, parts of speech, glosses, examples, and morphological exception
  tables. It is downloaded on demand when the reader dictionary is enabled;
  the full license text is embedded in the artifact's `meta` table, and the
  attribution is shown in Settings.

---

## Other notable Rust crates

The following crates ship compiled code in the Carrel binary. Full license
metadata is in `Cargo.lock`; a quick summary of the major runtime
dependencies:

- `tauri`, `tauri-plugin-*` — Apache-2.0 / MIT
- `tokio`, `axum`, `reqwest`, `serde`, `rusqlite`, `r2d2`, `opendal`,
  `zip`, `quick-xml`, `ammonia`, `image` — Apache-2.0 / MIT (dual)
- `pdfium-render` — MIT / Apache-2.0
- `bindgen` (build dependency only) — BSD-3-Clause

---

## JavaScript / TypeScript dependencies

Frontend dependencies (React, Tailwind CSS, DOMPurify, etc.) are documented
in `package.json` / `pnpm-lock.yaml`. All ship under permissive licenses
(MIT, BSD-3-Clause, Apache-2.0). The fonts and icon sets bundled in the app
are named below. No icon-library package is a dependency: every icon is path
data copied into Carrel's own source.

---

## Fonts (desktop and web UI)

Every bundled font is licensed under the **SIL Open Font License, Version 1.1**
(OFL-1.1), <https://openfontlicense.org/>. The OFL permits bundling and
redistribution with software, provided each copy keeps the copyright notice and
the license, and no modified version uses a Reserved Font Name. The license
text is reproduced once, below the table; it is the same text for all five
families.

| Family | Copyright (as the license states it) | Reserved Font Name |
|---|---|---|
| DM Sans | Copyright 2014 The DM Sans Project Authors (<https://github.com/googlefonts/dm-fonts>) | none stated |
| Literata | Copyright 2017 The Literata Project Authors (<https://github.com/googlefonts/literata>) | none stated |
| Lora | Copyright 2011 The Lora Project Authors (<https://github.com/cyrealtype/Lora-Cyrillic>), with Reserved Font Name "Lora". | "Lora" |
| Playfair Display | Copyright 2017 The Playfair Display Project Authors (<https://github.com/clauseggers/Playfair-Display>), with Reserved Font Name "Playfair Display". | "Playfair Display" |
| OpenDyslexic | Copyright (c) 2019-07-29, Abbie Gonzalez (<https://abbiecod.es>, support@abbiecod.es), with Reserved Font Name OpenDyslexic. Copyright (c) 12/2012 - 2019 | "OpenDyslexic" |

Where each line comes from:

- DM Sans, Literata, Lora and Playfair Display: the `LICENSE` file of the
  matching `@fontsource-variable/*` npm package (version 5.3.0, each declaring
  `OFL-1.1` in its `package.json`). The same copyright line is also in name
  ID 0 of the web UI's woff2 copies, and name ID 14 holds the license URL.
  Those files carry no license text of their own (name ID 13 is empty), which
  is why the text is reproduced here.
- OpenDyslexic: name ID 13 (license description) of the font files, which holds
  the copyright line above followed by the full OFL text. Name ID 0 of the same
  files reads "Copyright © 2019 by Abbie Gonzalez. All rights reserved." The
  license was read from the files rather than assumed. Upstream:
  <https://opendyslexic.org/>.

Where each font ships:

- **Desktop app:** DM Sans, Literata, Lora and Playfair Display come from the
  npm packages `@fontsource-variable/dm-sans`, `@fontsource-variable/literata`,
  `@fontsource-variable/lora` and `@fontsource-variable/playfair-display`,
  bundled into the app at build time. OpenDyslexic (Regular, Bold, Italic,
  Bold Italic) is vendored as `src/assets/fonts/OpenDyslexic-*.woff2` and
  declared in `src/index.css`.
- **Web UI:** the embedded web server serves its fonts from
  `src-tauri/src/web_server/static/fonts/`. The DM Sans, Literata, Lora and
  Playfair Display files are the Fontsource latin and latin-ext woff2 splits of
  those four families. The four OpenDyslexic files are byte-identical copies of
  the desktop ones (same SHA-256), not subsets.

### SIL Open Font License, Version 1.1

This is the license text carried by each `@fontsource-variable/*` package's
`LICENSE` file (the four are identical below their copyright line) and by the
OpenDyslexic files' name ID 13 (identical apart from whitespace). It applies to
each family in the table above under that family's own copyright line.

```
This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
http://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```

---

## Icons

Carrel's icons are SVG path data copied into its own source, from the three
icon sets below. All three are permissively licensed, and their copyright and
permission notices are reproduced here as the licenses require. Where a glyph
has identical geometry in more than one set (for example `x`), it is credited
to each. The glyph lists were checked by comparing path geometry against the
published packages `feather-icons` 4.29.2, `heroicons` 2.2.0 and 1.0.6, and
`lucide-static` 0.300.0, 0.344.0, 0.400.0, 0.439.0, 0.468.0, 0.511.0 and
0.545.0.

### Feather

- **Upstream:** <https://github.com/feathericons/feather>
- **License:** MIT
- **Copyright:** Copyright (c) 2013-2023 Cole Bemis
- **How Carrel uses it:**
  - **Web UI `ICON_PATH`**
    (`src-tauri/src/web_server/static/app.js`): the map has 21 entries (24
    grid, stroke 2, round caps). 20 are identical to Feather's own drawings:
    `folder`, `stats` (Feather `bar-chart-2`), `library` (Feather `book`),
    `book-open`, `x`, `arrow-left`, `arrow-right`, `chevron-left`,
    `chevron-right`, `chevron-down`, `bookmark`, `edit-2`, `edit-3`,
    `more-vertical`, `download`, `plus`, `minus`, `check`, `search` and `lock`.
    The 21st, `trash-2`, is an adaptation: three of its five strokes
    (the top bar and the two inner lines) are Feather's, and the bin body and
    lid are redrawn (tapered sides, a narrower lid).
  - **Web UI one-off glyphs:** the dark-theme moon (Feather `moon`), the
    profile switcher's person (Feather `user`) and the Kids badge's face
    (Feather `smile`, identical in Lucide) are identical to Feather.
  - **Desktop `src/components/Icon.tsx`:** `cloud` is identical to Feather;
    `x` is identical to Feather (and to Lucide and Heroicons v1); `info` has
    the same geometry as Feather's `info` (and Lucide's). `file` and `grid`
    are identical to Feather's (Lucide draws both differently), and
    `upload-tray` (Feather `upload`), `link` and `log-out` are identical to
    Feather's and to Lucide's in all seven Lucide versions checked.

```
The MIT License (MIT)

Copyright (c) 2013-2023 Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### Heroicons

- **Upstream:** <https://github.com/tailwindlabs/heroicons>
- **License:** MIT
- **Copyright:** Copyright (c) Tailwind Labs, Inc. (Heroicons v2); Copyright
  (c) 2020 Refactoring UI Inc. (Heroicons v1)
- **How Carrel uses it** (desktop `src/components/Icon.tsx` only):
  - `book-open` and `sparkles` use Heroicons v2 outline path data unchanged.
  - `check` and `pencil` use Heroicons v1 outline path data unchanged.
  - `bookmark` is an adaptation of the Heroicons v1 outline bookmark: the same
    outline with its points reordered to start at a different corner.
  - `x` has the same two strokes as Heroicons v1's `x`, as it does in Feather.
  - `key` is an adaptation of the Heroicons v2 outline `key`: its short arc
    stroke (`M15.75 5.25a3 3 0 013 3`) is Heroicons' exactly (the only one of
    its three strokes that matches as drawn), and its bow is the same circle
    (centre 15.75,8.25, radius 6), but closed as one contour where Heroicons
    draws it as an open arc running into the shaft. The straight shaft is not
    Heroicons': theirs is a stepped key bit.

The two upstream `LICENSE` files (v2 "Copyright (c) Tailwind Labs, Inc.", v1
"Copyright (c) 2020 Refactoring UI Inc.") are identical apart from their
copyright lines. The block below is therefore a combined notice, not a
verbatim copy of either file: the shared text under both copyright lines.

```
MIT License

Copyright (c) Tailwind Labs, Inc.
Copyright (c) 2020 Refactoring UI Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### Lucide

- **Upstream:** <https://lucide.dev/> and <https://github.com/lucide-icons/lucide>
- **License:** ISC (with portions held by Cole Bemis as part of Feather, MIT;
  that notice is reproduced under *Feather* above)
- **Copyright:** Copyright (c) for portions of Lucide are held by Cole Bemis
  2013-2022 as part of Feather (MIT). All other copyright (c) for Lucide are
  held by Lucide Contributors 2022.
- **How Carrel uses it:** glyphs whose geometry matches Lucide and not
  Feather. Some match only an older Lucide drawing, which Lucide has since
  redrawn; for those, the versions checked are named.
  - **Desktop `Icon.tsx`:** `book`, and `eye-off`. Both match Lucide 0.300.0,
    0.344.0 and 0.400.0 exactly and differ from the 0.439.0 and later versions checked.
    (`PrivateModeBar` draws its eye-off through `Icon` too.) Lucide also draws
    `upload-tray`, `link` and `log-out` the same as Feather; see *Feather* above.
  - **Web UI theme toggle (`themeIconSvg` in `app.js`):** the light-mode sun,
    identical in all seven Lucide versions compared. Feather's
    sun is drawn differently.
  - The commit that added the web private-mode strip (1ed62f9) also says it
    swapped in "a clean Lucide eye-off". No eye-off glyph remains in the web
    UI today.

```
ISC License

Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2022.

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
```

### Carrel's own drawings, or glyphs of unrecorded source

Nothing in Carrel's source records where these came from, and none matched
Feather, Heroicons or Lucide exactly in the comparison:

- **Web UI:** the detail view's `play`, `restart`, cloud and `more` glyphs
  (`DETAIL_ICONS` in `app.js`), the A-to-Z sort glyph in the Collections and
  Vocabulary toolbars, and the system-theme half-filled circle.
- **Desktop `Icon.tsx`:** the remaining 40 of its 56 glyphs, among them the
  chevrons, arrows, `plus`, `minus`, `menu`, `search`, `folder`, `cog`, the
  reader-toolbar glyphs, `download`, and the one-off shapes that moved onto the
  module from inline svgs: `star`, `sparkle`, `trash`, `copy`, `user`,
  `user-plus`, `stats`, `series`, `flashcards`, `circle` and `help-circle`.
  Some were drawn on a 20 or 16 grid and re-expressed on the 24 grid (see
  `docs/UX-CONVENTIONS.md`). Of `help-circle`, only its plain radius-9 outer
  circle coincides with an upstream stroke (the circle in Heroicons v2's
  `question-mark-circle`); its question mark and dot match nothing.

---

## Reporting an omission

If you believe a dependency is missing from this file or that the
attribution is incomplete, please open an issue at the Carrel repository
with the component name and a pointer to its license.
