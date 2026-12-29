import { describe, expect, it } from 'vitest';
import { parseInput } from './parser';
import { DEFAULT_SETTINGS, autoComposeSettings, layoutKutakshar } from './composer';

describe('layoutKutakshar', () => {
  it('places words in separate columns', () => {
    const syllables = parseInput('भक्तपुर ललितपुर');
    const layout = layoutKutakshar(syllables, syllables.map(() => 62), {
      ...DEFAULT_SETTINGS,
      layoutMode: 'columns',
    });
    const firstWordMaxX = Math.max(...layout.items.filter((i) => i.wordIndex === 0).map((i) => i.xRight));
    const secondWordMinX = Math.min(...layout.items.filter((i) => i.wordIndex === 1).map((i) => i.xRight - i.width));
    expect(secondWordMinX).toBeGreaterThan(firstWordMaxX);
    expect(layout.items.every((i) => i.bbox.width > 0)).toBe(true);
  });

  it('supports inline layout and auto-compose', () => {
    const syllables = parseInput('ka kha ga');
    const inline = layoutKutakshar(syllables, [50, 50, 50], { ...DEFAULT_SETTINGS, layoutMode: 'inline' });
    expect(new Set(inline.items.map((i) => i.baseline)).size).toBe(1);
    expect(autoComposeSettings(parseInput('भक्तपुर ललितपुर'), DEFAULT_SETTINGS).layoutMode).toBe('columns');
  });
});
