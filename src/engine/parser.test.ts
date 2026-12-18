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
