import { describe, expect, it } from 'vitest';
import { parseInput } from './parser';

const dev = (input: string) => parseInput(input).map((s) => s.devanagari);

describe('parseInput', () => {
  it('parses spaced roman syllables', () => {
    expect(dev('ka kha ga')).toEqual(['क', 'ख', 'ग']);
  });

  it('parses a continuous word into syllables', () => {
    expect(dev('lipika')).toEqual(['लि', 'पि', 'क']);
  });

  it('handles consonant clusters', () => {
    expect(dev('padme')).toEqual(['प', 'द्मे']);
    expect(dev('namaste')).toEqual(['न', 'म', 'स्ते']);
    expect(dev('karma')).toEqual(['क', 'र्म']);
  });

  it('handles conjunct shortcuts', () => {
    expect(dev('ksha tra gya')).toEqual(['क्ष', 'त्र', 'ज्ञ']);
  });

  it('handles om and hum', () => {
    expect(dev('om maṇi padme hum')).toEqual(['ॐ', 'म', 'णि', 'प', 'द्मे', 'हुं']);
  });

  it('splits Devanagari into aksharas', () => {
    expect(dev('ॐ म णि प द्मे हुं')).toEqual(['ॐ', 'म', 'णि', 'प', 'द्मे', 'हुं']);
    expect(dev('लिपिका')).toEqual(['लि', 'पि', 'का']);
  });
});

import { devanagariReading, diagnoseInput } from './parser';

describe('advanced parser', () => {
  it('keeps word boundaries for columns layout', () => {
    const parsed = parseInput('भक्तपुर कूटाक्षर ललितपुर');
    expect(new Set(parsed.map((s) => s.wordIndex)).size).toBe(3);
    expect(devanagariReading(parsed)).toBe('भक्तपुर कूटाक्षर ललितपुर');
  });

  it('parses mixed Roman and Devanagari input', () => {
    expect(dev('sajesh बज्राचार्य lipika')).toContain('लि');
    expect(parseInput('sajesh बज्राचार्य lipika').at(-1)?.wordIndex).toBe(2);
  });

  it('warns about ambiguous cha and final m', () => {
    const messages = diagnoseInput('cham').map((d) => d.message).join(' ');
    expect(messages).toContain('छ');
    expect(messages).toContain('म्');
  });
});

describe('word grouping', () => {
  it('treats spaced short roman tokens as one syllable sequence', () => {
    expect(new Set(parseInput('li pi ka o si aar').map((s) => s.wordIndex)).size).toBe(1);
  });
  it('can force spaces to mean words', () => {
    expect(new Set(parseInput('li pi ka', 'words').map((s) => s.wordIndex)).size).toBe(3);
  });
});

describe('script edge cases', () => {
  it('keeps final halant and parses common clusters', () => {
    expect(dev('क्')).toEqual(['क्']);
    expect(dev('sangha')).toEqual(['स', 'ङ्घ']);
    expect(dev('krishna')).toEqual(['कृ', 'ष्ण']);
  });
});
