# Kutakshar Generator

A web studio that turns any syllable sequence, name, word or phrase into a
Ranjana Kutakshar monogram in a clean modern calligraphy style.

It is not limited to mantras. Type random syllables, a personal name, a
multi-word phrase, or use a mantra preset and compose the result as one tower,
separate word columns, or an inline arrangement.

## Run locally

```bash
npm install
npm run dev
```

Then open the local URL Vite prints.

## Test and build

```bash
npm test
npm run build
```

The production build is written to `dist/` and can be hosted on GitHub Pages,
Vercel, Netlify, or any static host.

## Input

Roman, Devanagari and mixed input are supported:

```text
ka kha ga
lipika
namaste
li pi ka o si aar
ॐ म णि प द्मे हुं
भक्तपुर कूटाक्षर ललितपुर
sajesh बज्राचार्य lipika
```

Notes:

- `ca` = च, `cha` = छ
- `ksha` = क्ष, `tra` = त्र, `gya` = ज्ञ
- Diacritics are supported, for example `maṇi`, `hūṃ`, `śa`, `ṣa`
- Spaces are optional for many continuous words; the parser splits syllables
  and consonant clusters such as `padme` -> प + द्मे
- The interface shows the Devanagari reading and warns about common ambiguous
  Roman input such as `cha` and a final `m`.

### Word grouping

Spaces can mean different things in different inputs, so the studio provides
three grouping modes:

- **Auto detect** — short spaced Roman tokens such as `li pi ka` are treated as
  one syllable sequence, while Devanagari phrases and longer Roman words keep
  their word boundaries.
- **Spaces separate syllables** — all tokens belong to one sequence.
- **Spaces separate words** — every token is its own word, which is useful with
  the columns layout.

## Layout and composition

- **One tower** — the traditional single vertical Kutakshar stack.
- **Words side by side** — each word becomes its own vertical column.
- **In a line** — syllables are arranged horizontally.
- **Auto-compose** — chooses a layout and spacing based on syllable and word
  count.
- **Glyph-aware spacing** — adjusts vertical rhythm for conjuncts, halant
  forms, vowel signs, Om and wider or narrower glyphs.
- Manual controls cover overlap/step, diagonal shift, vertical stretch,
  horizontal squeeze, backbone length and stagger, column gap and export
  padding.

## Styling and editing

- Style presets include Modern teal, Classic maroon, Dense tower, Double
  backbone, Ink and Gold on black.
- Backbone styles: modern pointed, classic, double or none.
- Nithya Ranjana stylistic sets `ss01`–`ss04` can be selected when the bundled
  font subset contains the relevant alternate glyphs.
- Optional shared head bar, ink colour, paper/background colour and transparent
  background.
- Every syllable can be selected from its chip or directly in the preview and
  edited individually: X/Y position, scale, rotation, colour and backbone
  visibility.
- A variant strip renders Modern, Classic, alternate-layout and Gold versions
  side by side; clicking one applies it.
- Undo and redo cover input, settings and per-syllable edits.
- Named projects can be saved, loaded and deleted in the browser. They use
  `localStorage`, so they stay on that browser and do not require an account.
- A photo can be placed behind the monogram with adjustable opacity. The photo
  is read locally in the browser and is included in exports, but it is not
  uploaded by the app.

## Export and sharing

- **SVG** with the subset Ranjana font embedded.
- **Animated SVG** with a staggered reveal for each syllable/backbone part.
- **PNG** at 1024, 1600, 2048 or 4096 pixels wide.
- **Copy PNG** to the clipboard where the browser supports image clipboard
  writes.
- **Share link** containing the input, settings and per-syllable edits in the
  URL state. Photo backgrounds and saved projects are not included in the link.
- **Lipika label JSON** containing the original input, Devanagari reading,
  layout dimensions/mode and, for every syllable, its index, word index, Roman
  form, Devanagari form and bounding box. This is intended as a bridge to
  Lipika OCR experiments and labelled synthetic samples.

## PWA / offline use

The production build includes a web app manifest and service worker. After a
successful first load from a secure origin (HTTPS or localhost), the app shell
and previously fetched same-origin assets can be reused offline, and supporting
browsers may offer installation. Saved projects remain browser-local.

## How the engine works

1. `src/engine/parser.ts` converts mixed Roman/Devanagari input into syllable
   tokens, preserves word boundaries according to the grouping mode, produces
   the Devanagari reading and reports input diagnostics.
2. `src/engine/composer.ts` performs word-aware tower, column and inline
   layout; glyph-aware spacing; backbone placement; per-syllable transforms;
   bounding-box calculation; and auto-compose settings.
3. The React UI renders the result as SVG, provides variant comparison and
   project/export tools, and keeps the engine separate from the interface so it
   can later be merged into Lipika as a feature.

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

- V2 composes real Ranjana syllable glyphs with rules; it does not yet use a
  hand-drawn glyph set traced from Sajesh's separated Illustrator paths, so it
  will not exactly reproduce his hand-made `LipikaOCR` artwork.
- Some arbitrary combinations still need per-syllable editing to look balanced.
  Auto-compose is a starting point, not a substitute for script-expert review.
- Roman transliteration is ambiguous in places (`cha`, final `m`, retroflex
  consonants and some clusters). Devanagari input or diacritics remove the
  ambiguity.
- Stylistic-set results depend on which alternate glyphs are present in the
  bundled font subset and on browser OpenType shaping.
- Saved projects and offline data are tied to one browser/profile and can be
  removed when site data is cleared.
- Clipboard PNG support varies by browser; PNG download remains the fallback.
