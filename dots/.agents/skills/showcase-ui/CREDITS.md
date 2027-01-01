# Credits

The work of other people that `showcase-ui` ships or builds on, with its license and where it lives in this skill. Keep this file and the license files it names with any copy of the scripts.

## ruido

Every sound of a film is synthesized by ruido, a library of interaction sounds for the web.

| | |
| --- | --- |
| Project | [ruido](https://ruido.ana.sh), source at [github.com/AnaArsonist/ruido](https://github.com/AnaArsonist/ruido) |
| Package | `@anaarsonist/ruido`, version in [scripts/vendor/ruido/VERSION](scripts/vendor/ruido/VERSION) |
| License | MIT, "Copyright (c) 2026 ruido contributors": [scripts/vendor/ruido/LICENSE](scripts/vendor/ruido/LICENSE) |
| Created by | Ana ([@anahoward](https://x.com/anahoward)) |
| Contributors | [AnaArsonist](https://github.com/AnaArsonist), [sethihq](https://github.com/sethihq), [BalderSKY](https://github.com/BalderSKY), as listed by the repository when this version was vendored |
| In this skill | [scripts/vendor/ruido/ruido.iife.js](scripts/vendor/ruido/ruido.iife.js): the published package bundled as one script, unmodified, with the core, the `wood` and `synth` themes and the layer builders |

The bundle is copied into every film page that `scripts/build.mjs` writes, under a notice that names ruido, its license and its copyright line. `scripts/vendor/ruido/update.sh` rebuilds the bundle from the published package; after an update, check the contributors and the credits below against the project.

ruido credits two projects, and so does this skill through it:

- [torph](https://github.com/lochie/torph), for its structure: a small core, opt-in plugins at their own import paths, thin framework adapters.
- [Cuelume](https://github.com/danielwh2/cuelume) (MIT), for several sound-design ideas: the inharmonic mode ratios for struck bars, upper modes dying faster than the fundamental, the knock that drops into pitch, emphasis as arrangement rather than volume, and loudness-matched themes.

The rules this skill applies to sound (a cue names the job of the moment, one moment one sound, hover, focus and scrolling stay silent, sound never carries a fact alone) follow the guidance ruido publishes for its own use.

## Geist

The example film ships one font file so that it renders the same on every machine.

| | |
| --- | --- |
| Font | Geist, variable, Latin subset: [examples/command-menu/fonts/geist-latin-wght-normal.woff2](examples/command-menu/fonts/geist-latin-wght-normal.woff2) |
| License | SIL Open Font License 1.1, "Copyright 2024 The Geist Project Authors": [examples/command-menu/fonts/OFL.txt](examples/command-menu/fonts/OFL.txt) |
| Source | [github.com/vercel/geist-font](https://github.com/vercel/geist-font), file taken unmodified from the `@fontsource-variable/geist` package |

## Tools the scripts drive and do not ship

[Playwright](https://playwright.dev) and its Chromium capture the component and the frames. [FFmpeg](https://ffmpeg.org) encodes the video and reads it back for the checks. Both are installed by the user and run under their own licenses.
