import type { Syllable } from './parser';

export interface KutaksharSettings {
  step: number;        // vertical distance between syllable heads, in em/100 units
  diagonal: number;    // horizontal shift per syllable
  stretch: number;     // vertical glyph stretch
  squeeze: number;     // horizontal glyph scale
  stemLength: number;  // backbone extension length for the first syllable
  stemStagger: number; // how much shorter each following stem becomes
  headBar: boolean;
  color: string;
  background: string;
}

export const DEFAULT_SETTINGS: KutaksharSettings = {
  step: 54,
  diagonal: -4,
  stretch: 1.2,
  squeeze: 0.94,
  stemLength: 160,
  stemStagger: 26,
  headBar: false,
  color: '#109489',
  background: '#ffffff',
};

export interface PlacedSyllable {
  syllable: Syllable;
  index: number;
  xRight: number;
  baseline: number;
  width: number;
  stemX: number;
  stemTop: number;
  stemBottom: number;
}

export interface KutaksharLayout {
  items: PlacedSyllable[];
  viewBox: string;
  width: number;
  height: number;
  headBar: { x1: number; x2: number; y: number } | null;
}

export interface SyllableOffset {
  x: number;
  y: number;
}

const FONT_SIZE = 100;
const HEAD_ABOVE_BASELINE = 68;
const TOP_ABOVE_BASELINE = 106;
const BOTTOM_BELOW_BASELINE = 14;
const PADDING = 26;

export function layoutKutakshar(
  syllables: Syllable[],
  measuredWidths: number[],
  settings: KutaksharSettings,
  offsets: Record<number, SyllableOffset> = {},
): KutaksharLayout {
  const rawItems = syllables.map((syllable, index) => {
    const offset = offsets[index] ?? { x: 0, y: 0 };
    const xRight = index * settings.diagonal + offset.x;
    const baseline = HEAD_ABOVE_BASELINE + index * settings.step + offset.y;
    const width = (measuredWidths[index] ?? 62) * settings.squeeze;
    const stemTop = baseline - HEAD_ABOVE_BASELINE + 4;
    const stemBottom = stemTop + Math.max(54, settings.stemLength - index * settings.stemStagger);
    return {
      syllable,
      index,
      xRight,
      baseline,
      width,
      stemX: xRight - 13,
      stemTop,
      stemBottom,
    };
  });

  if (rawItems.length === 0) {
    return { items: [], viewBox: '0 0 320 520', width: 320, height: 520, headBar: null };
  }

  const minX = Math.min(...rawItems.map((item) => item.xRight - item.width));
  const maxX = Math.max(...rawItems.map((item) => item.xRight));
  const minY = Math.min(...rawItems.map((item) => item.baseline - TOP_ABOVE_BASELINE * settings.stretch));
  const maxY = Math.max(
    ...rawItems.map((item) => Math.max(item.baseline + BOTTOM_BELOW_BASELINE * settings.stretch, item.stemBottom)),
  );

  const shiftX = PADDING - minX;
  const shiftY = PADDING - minY;
  const items = rawItems.map((item) => ({
    ...item,
    xRight: item.xRight + shiftX,
    baseline: item.baseline + shiftY,
    stemX: item.stemX + shiftX,
    stemTop: item.stemTop + shiftY,
    stemBottom: item.stemBottom + shiftY,
  }));

  const width = Math.ceil(maxX - minX + PADDING * 2);
  const height = Math.ceil(maxY - minY + PADDING * 2);
  const first = items[0];

  return {
    items,
    viewBox: `0 0 ${width} ${height}`,
    width,
    height,
    headBar: settings.headBar
      ? {
          x1: first.xRight - first.width + 4,
          x2: first.xRight,
          y: first.baseline - HEAD_ABOVE_BASELINE + 1,
        }
      : null,
  };
}

export { FONT_SIZE };
