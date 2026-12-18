export interface Syllable {
  roman: string;
  devanagari: string;
  kind: 'syllable' | 'vowel' | 'final-consonant' | 'om';
}

const CONSONANTS: Record<string, string[]> = {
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

function parseRomanWord(rawWord: string): Syllable[] {
  const word = rawWord.toLowerCase();
  if (word === 'om' || word === 'aum' || word === 'ॐ') {
    return [{ roman: 'om', devanagari: 'ॐ', kind: 'om' }];
  }
  if (word === 'hum' || word === 'hūṃ' || word === 'hung') {
    return [{ roman: 'hum', devanagari: 'हुं', kind: 'syllable' }];
  }
  if (word === 'sam' || word === 'saṃ') {
    return [{ roman: 'sam', devanagari: 'सं', kind: 'syllable' }];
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
      result.push({ roman, devanagari, kind: 'vowel' });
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
      result.push({ roman, devanagari, kind: 'syllable' });
    } else if (finalConsonant) {
      devanagari += HALANT;
      result.push({ roman, devanagari, kind: 'final-consonant' });
    }
  }

  return result;
}

const DEVANAGARI_AKSHARA =
  /ॐ|(?:[क-ह](?:्[क-ह])*[ािीुूृॢेैोौ]?[ंः]?|[अ-औ][ंः]?|[०-९])/g;

function parseDevanagari(input: string): Syllable[] {
  return (input.match(DEVANAGARI_AKSHARA) ?? []).map((devanagari) => ({
    roman: devanagari,
    devanagari,
    kind: devanagari === 'ॐ' ? 'om' : 'syllable',
  }));
}

export function parseInput(input: string): Syllable[] {
  const trimmed = input.trim();
  if (!trimmed) return [];
  if (/[\u0900-\u097F]/.test(trimmed)) return parseDevanagari(trimmed);
  return trimmed
    .split(/[\s\-_/|]+/)
    .filter(Boolean)
    .flatMap(parseRomanWord);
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
