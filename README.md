# Kutakshar Generator

A small web app that turns any syllable sequence into a vertical Ranjana
Kutakshar monogram in a clean modern calligraphy style.

It is not limited to mantras. Type a name, a word, random syllables, or a
mantra preset and compose the syllables top to bottom.

## Run locally

```bash
npm install
npm run dev
```

Then open the local URL Vite prints.

## Build

```bash
npm test
npm run build
```

The production build is written to `dist/` and can be hosted on GitHub Pages,
Vercel, Netlify, or any static host.

## Input

Roman input:

```text
ka kha ga
lipika
namaste
li pi ka o si aar
```

Devanagari input also works:

```text
ॐ म णि प द्मे हुं
लिपिका
```

Notes:

- `ca` = च, `cha` = छ
- `ksha` = क्ष, `tra` = त्र, `gya` = ज्ञ
- Diacritics are supported, for example `maṇi`, `hūṃ`, `śa`, `ṣa`
- Spaces are optional for many continuous words; the parser splits syllables
  and consonant clusters such as `padme` -> प + द्मे

## How the engine works

1. `src/engine/parser.ts` converts roman or Devanagari input into syllable
   tokens.
2. `src/engine/composer.ts` lays the syllables out vertically with overlap,
   diagonal shift, vertical stretch, a shared head bar, and staggered
   backbone extensions.
3. The React UI renders the result as SVG, lets each syllable be nudged
   manually, and exports SVG/PNG.

The engine is intentionally separate from the UI so it can later be merged
into Lipika as a feature.

## Style target

The default "Modern teal" preset is based on Sajesh's own hand-made
`LipikaOCR` Kutakshar artwork from Adobe Illustrator: flat teal vector shapes,
long parallel backbones, nested syllable bodies, and a shared headstroke.
It is a modern calligraphy target, not an ancient carved-inscription style.

## Font

Glyphs use **Nithya Ranjana DU**, licensed under the SIL Open Font License 1.1:
https://scripts.sil.org/OFL

A subset WOFF2 is bundled for the app. Exported SVG files embed that subset so
the monogram still renders on machines without the font installed.

## Current limitations

- This is V1. It composes real Ranjana syllable glyphs with rules; it does not
  yet use a hand-drawn glyph set traced from the separated Illustrator paths.
- Some arbitrary combinations will need the manual nudge controls to look
  balanced.
- Roman transliteration is ambiguous in places (`cha`, final `m`, retroflex
  consonants). Devanagari input or diacritics remove the ambiguity.
