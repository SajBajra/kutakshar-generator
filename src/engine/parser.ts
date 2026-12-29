export interface Syllable {
  roman: string;
  devanagari: string;
  kind: 'syllable' | 'vowel' | 'final-consonant' | 'om';
  wordIndex: number;
  source: string;
}

export type WordGrouping = 'auto' | 'syllables' | 'words';

export interface ParseDiagnostic {
  level: 'info' | 'warning';
  message: string;
}

const CONSONANTS: Record<string, string[]> = {
  ngh: ['ङ', 'घ'],
  shn: ['ष', 'ण'],
  shm: ['ष', 'म'],
  ksh: ['क', 'ष'],
  jny: ['ज', 'ञ'],
  gy: ['ज', 'ञ'],
  shr: ['श', 'र'],
  chh: ['छ'],
  tth: ['ठ'],
  ddh: ['ढ'],
  kh: ['ख'],
  gh: ['घ'],
  ng: ['ङ'],
  ch: ['छ'],
  jh: ['झ'],
  ny: ['ञ'],
  tt: ['ट'],
  dd: ['ड'],
  nn: ['ण'],
  th: ['थ'],
  dh: ['ध'],
  ph: ['फ'],
  bh: ['भ'],
  sh: ['श'],
  ss: ['ष'],
  k: ['क'],
  g: ['ग'],
  c: ['च'],
  j: ['ज'],
  t: ['त'],
  d: ['द'],
  n: ['न'],
  p: ['प'],
  f: ['फ'],
  b: ['ब'],
  m: ['म'],
  y: ['य'],
  r: ['र'],
  l: ['ल'],
  v: ['व'],
  w: ['व'],
  s: ['स'],
  h: ['ह'],
  'ṅ': ['ङ'],
  'ñ': ['ञ'],
  'ṭ': ['ट'],
  'ḍ': ['ड'],
  'ṇ': ['ण'],
  'ś': ['श'],
  'ṣ': ['ष'],
};

const VOWELS: Record<string, { independent: string; matra: string }> = {
  aa: { independent: 'आ', matra: 'ा' },
  ai: { independent: 'ऐ', matra: 'ै' },
  au: { independent: 'औ', matra: 'ौ' },
  ii: { independent: 'ई', matra: 'ी' },
  uu: { independent: 'ऊ', matra: 'ू' },
  ri: { independent: 'ऋ', matra: 'ृ' },
  ee: { independent: 'ई', matra: 'ी' },
  oo: { independent: 'ऊ', matra: 'ू' },
  a: { independent: 'अ', matra: '' },
  i: { independent: 'इ', matra: 'ि' },
  u: { independent: 'उ', matra: 'ु' },
  e: { independent: 'ए', matra: 'े' },
  o: { independent: 'ओ', matra: 'ो' },
  'ā': { independent: 'आ', matra: 'ा' },
  'ī': { independent: 'ई', matra: 'ी' },
  'ū': { independent: 'ऊ', matra: 'ू' },
  'ṛ': { independent: 'ऋ', matra: 'ृ' },
  'ḷ': { independent: 'ऌ', matra: 'ॢ' },
};

const CONSONANT_KEYS = Object.keys(CONSONANTS).sort((a, b) => b.length - a.length);
const VOWEL_KEYS = Object.keys(VOWELS).sort((a, b) => b.length - a.length);
const HALANT = '्';
const BINDU = 'ं';
const VISARGA = 'ः';

function matchAt(word: string, index: number, keys: string[]): string | null {
  for (const key of keys) {
    if (word.startsWith(key, index)) return key;
  }
  return null;
}

function parseRomanWord(rawWord: string, wordIndex = 0): Syllable[] {
  const word = rawWord.toLowerCase();
  if (word === 'om' || word === 'aum' || word === 'ॐ') {
    return [{ roman: 'om', devanagari: 'ॐ', kind: 'om', wordIndex, source: rawWord }];
  }
  if (word === 'hum' || word === 'hūṃ' || word === 'hung') {
    return [{ roman: 'hum', devanagari: 'हुं', kind: 'syllable', wordIndex, source: rawWord }];
  }
  if (word === 'sam' || word === 'saṃ') {
    return [{ roman: 'sam', devanagari: 'सं', kind: 'syllable', wordIndex, source: rawWord }];
  }

  const result: Syllable[] = [];
  let i = 0;

  while (i < word.length) {
    const vowel = matchAt(word, i, VOWEL_KEYS);
    if (vowel) {
      let devanagari = VOWELS[vowel].independent;
      let roman = vowel;
      i += vowel.length;
      if (word[i] === 'ṃ' || word[i] === 'ṁ') {
        devanagari += BINDU;
        roman += 'ṃ';
        i += 1;
      } else if (word[i] === 'ḥ') {
        devanagari += VISARGA;
        roman += 'ḥ';
        i += 1;
      }
      result.push({ roman, devanagari, kind: 'vowel', wordIndex, source: rawWord });
      continue;
    }

    const onset: string[] = [];
    const onsetRoman: string[] = [];
    let foundVowel: string | null = null;
    let finalConsonant = false;

    while (i < word.length) {
      const consonant = matchAt(word, i, CONSONANT_KEYS);
      if (!consonant) break;
      onset.push(...CONSONANTS[consonant]);
      onsetRoman.push(consonant);
      i += consonant.length;

      const nextVowel = matchAt(word, i, VOWEL_KEYS);
      if (nextVowel) {
        foundVowel = nextVowel;
        i += nextVowel.length;
        break;
      }

      const nextConsonant = matchAt(word, i, CONSONANT_KEYS);
      if (!nextConsonant) {
        finalConsonant = true;
        break;
      }
      // Otherwise this consonant is part of a cluster: ka-rma, pa-dme, na-ma-ste.
    }

    if (onset.length === 0) {
      // Skip punctuation or unsupported characters rather than breaking the whole input.
      i += 1;
      continue;
    }

    let devanagari = onset.join(HALANT);
    let roman = onsetRoman.join('');

    if (foundVowel) {
      devanagari += VOWELS[foundVowel].matra;
      roman += foundVowel;
      if (word[i] === 'ṃ' || word[i] === 'ṁ') {
        devanagari += BINDU;
        roman += 'ṃ';
        i += 1;
      } else if (word[i] === 'ḥ') {
        devanagari += VISARGA;
        roman += 'ḥ';
        i += 1;
      }
      result.push({ roman, devanagari, kind: 'syllable', wordIndex, source: rawWord });
    } else if (finalConsonant) {
      devanagari += HALANT;
      result.push({ roman, devanagari, kind: 'final-consonant', wordIndex, source: rawWord });
    }
  }

  return result;
}

const DEVANAGARI_AKSHARA =
  /ॐ|[।॥]|(?:[क-ह\u0958-\u095F]़?(?:्[\u200c\u200d]?[क-ह\u0958-\u095F]़?)*(?:्(?![क-ह\u0958-\u095F]))?[ािीुूृॢॣेैोौॉॅ]?[ँंः]?|[अ-औऋॡ][ँंः]?|[०-९])/g;

function parseDevanagari(input: string, wordIndex = 0): Syllable[] {
  return (input.match(DEVANAGARI_AKSHARA) ?? []).map((devanagari) => ({
    roman: devanagari,
    devanagari,
    kind: devanagari === 'ॐ' ? 'om' : devanagari.endsWith(HALANT) ? 'final-consonant' : 'syllable',
    wordIndex,
    source: input,
  }));
}

export function parseInput(input: string, grouping: WordGrouping = 'auto'): Syllable[] {
  const trimmed = input.trim();
  if (!trimmed) return [];
  const words = trimmed.split(/[\s\-_/|]+/).filter(Boolean);
  const spacesAreWords =
    grouping === 'words' ||
    (grouping === 'auto' &&
      words.length > 1 &&
      (words.some((word) => /[\u0900-\u097F]/.test(word)) || words.some((word) => word.length >= 4)));
  return words.flatMap((word, index) => {
    const wordIndex = spacesAreWords ? index : 0;
    return /[\u0900-\u097F]/.test(word) ? parseDevanagari(word, wordIndex) : parseRomanWord(word, wordIndex);
  });
}

export function diagnoseInput(input: string, syllables = parseInput(input)): ParseDiagnostic[] {
  const diagnostics: ParseDiagnostic[] = [];
  const lower = input.toLowerCase();
  if (!input.trim()) return [{ level: 'info', message: 'Type a name, word or syllable sequence to begin.' }];
  if (/cha/.test(lower)) diagnostics.push({ level: 'warning', message: 'cha is read as छ. Use ca for च.' });
  if (/[a-z]m(\s|$)/.test(lower) && !/(om|hum|sam)(\s|$)/.test(lower)) {
    diagnostics.push({ level: 'warning', message: 'A final m becomes म्. Use ṃ for anusvara, for example saṃ.' });
  }
  if (/[^\s\-_/|a-zāīūṛḷṅñṭḍṇśṣṃṁḥ\u0900-\u097F]/i.test(input)) {
    diagnostics.push({ level: 'warning', message: 'Some unsupported characters were ignored.' });
  }
  const words = new Set(syllables.map((s) => s.wordIndex)).size;
  if (words > 1) diagnostics.push({ level: 'info', message: `${words} words detected. Columns layout keeps each word as its own tower.` });
  if (syllables.length > 9) diagnostics.push({ level: 'info', message: 'Long sequence: try Columns or Auto-compose to avoid an overly tall tower.' });
  if (syllables.some((s) => s.devanagari.includes(HALANT))) {
    diagnostics.push({ level: 'info', message: 'Conjunct or halant forms detected and kept inside their syllable.' });
  }
  return diagnostics;
}

export function devanagariReading(syllables: Syllable[]): string {
  const words = new Map<number, string[]>();
  for (const syllable of syllables) {
    const list = words.get(syllable.wordIndex) ?? [];
    list.push(syllable.devanagari);
    words.set(syllable.wordIndex, list);
  }
  return [...words.values()].map((parts) => parts.join('')).join(' ');
}

export const PALETTE = [
  'ka', 'kha', 'ga', 'gha', 'nga',
  'ca', 'cha', 'ja', 'jha', 'nya',
  'tta', 'ttha', 'dda', 'ddha', 'nna',
  'ta', 'tha', 'da', 'dha', 'na',
  'pa', 'pha', 'ba', 'bha', 'ma',
  'ya', 'ra', 'la', 'va', 'sha',
  'ssa', 'sa', 'ha', 'ksha', 'tra', 'gya',
  'a', 'aa', 'i', 'ii', 'u', 'uu', 'e', 'ai', 'o', 'au', 'om',
];

export const PRESETS: { name: string; input: string; note: string }[] = [
  { name: 'LipikaOCR', input: 'li pi ka o si aar', note: 'Benchmark from your Illustrator artwork' },
  { name: 'Om Mani Padme Hum', input: 'ॐ म णि प द्मे हुं', note: 'Classic mantra, still just a preset' },
  { name: 'Sajesh', input: 'sa je sha', note: 'Your name as three syllables' },
  { name: 'Ka Kha Ga', input: 'ka kha ga gha nga', note: 'First consonant row' },
  { name: 'Namaste', input: 'na ma ste', note: 'Cluster test: ste' },
  { name: 'Karuna', input: 'ka ru naa', note: 'Simple open syllables' },
];

const RANDOM_POOL = [
  'ka', 'kha', 'ga', 'ja', 'ta', 'da', 'na', 'pa', 'ba', 'ma',
  'ya', 'ra', 'la', 'va', 'sha', 'sa', 'ha', 'ki', 'ti', 'ni',
  'mi', 'ri', 'li', 'ke', 'me', 're', 'ko', 'mo', 'ro', 'ksha',
];

export function randomInput(count = 5): string {
  return Array.from({ length: count }, () => RANDOM_POOL[Math.floor(Math.random() * RANDOM_POOL.length)]).join(' ');
}
