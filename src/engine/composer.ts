import type { Syllable, WordGrouping } from './parser';

export type LayoutMode = 'tower' | 'columns' | 'inline';
export type BackboneStyle = 'modern' | 'classic' | 'double' | 'interwoven' | 'none';
export type GlyphSet = 'standard' | 'ss01' | 'ss02' | 'ss03' | 'ss04';

export interface KutaksharSettings {
  layoutMode: LayoutMode;
  wordGrouping: WordGrouping;
  step: number;
  diagonal: number;
  stretch: number;
  squeeze: number;
  stemLength: number;
  stemStagger: number;
  columnGap: number;
  padding: number;
  autoSpacing: boolean;
  backboneStyle: BackboneStyle;
  glyphSet: GlyphSet;
  headBar: boolean;
  color: string;
  background: string;
}

export const DEFAULT_SETTINGS: KutaksharSettings = {
  layoutMode: 'tower',
  wordGrouping: 'auto',
  step: 54,
  diagonal: -4,
  stretch: 1.2,
  squeeze: 0.94,
  stemLength: 160,
  stemStagger: 26,
  columnGap: 34,
  padding: 26,
  autoSpacing: true,
  backboneStyle: 'modern',
  glyphSet: 'standard',
  headBar: false,
  color: '#109489',
  background: '#ffffff',
};

export interface SyllableOffset {
  x: number;
  y: number;
  scale?: number;
  rotation?: number;
  color?: string;
  hideStem?: boolean;
}

export interface PlacedSyllable {
  syllable: Syllable;
  index: number;
  wordIndex: number;
  indexInWord: number;
  xRight: number;
  baseline: number;
  width: number;
  scale: number;
  rotation: number;
  color: string;
  stemVisible: boolean;
  stemX: number;
  stemTop: number;
  stemBottom: number;
  bbox: { x: number; y: number; width: number; height: number };
}

export interface KutaksharLayout {
  items: PlacedSyllable[];
  viewBox: string;
  width: number;
  height: number;
  headBars: { x1: number; x2: number; y: number }[];
}

export const FONT_SIZE = 100;
const HEAD_ABOVE_BASELINE = 68;
const TOP_ABOVE_BASELINE = 106;
const BOTTOM_BELOW_BASELINE = 14;

function spacingFactor(syllable: Syllable, width: number): number {
  if (!syllable) return 1;
  let factor = 1;
  if (syllable.kind === 'om') factor += 0.16;
  if (syllable.kind === 'final-consonant') factor -= 0.12;
  if (syllable.devanagari.includes('्')) factor += 0.1;
  if (/[ािीुूृेैोौ]/.test(syllable.devanagari)) factor += 0.04;
  if (width > 78) factor += 0.08;
  if (width < 42) factor -= 0.05;
  return Math.max(0.78, Math.min(1.28, factor));
}

export function layoutKutakshar(
  syllables: Syllable[],
  measuredWidths: number[],
  settings: KutaksharSettings,
  offsets: Record<number, SyllableOffset> = {},
): KutaksharLayout {
  if (syllables.length === 0) {
    return { items: [], viewBox: '0 0 360 560', width: 360, height: 560, headBars: [] };
  }

  const widths = syllables.map((_, i) => (measuredWidths[i] ?? 62) * settings.squeeze);
  const words = new Map<number, number[]>();
  syllables.forEach((syllable, index) => {
    const list = words.get(syllable.wordIndex) ?? [];
    list.push(index);
    words.set(syllable.wordIndex, list);
  });
  const wordOrder = [...words.keys()].sort((a, b) => a - b);
  const towerRight = Math.max(...widths);
  const wordExtents = new Map<number, { min: number; max: number; width: number }>();
  for (const word of wordOrder) {
    const rel = (words.get(word) ?? []).map((index, indexInWord) => {
      const offset = offsets[index] ?? { x: 0, y: 0 };
      const right = indexInWord * settings.diagonal + offset.x;
      return { min: right - widths[index] * (offset.scale ?? 1), max: right };
    });
    const min = Math.min(...rel.map((r) => r.min));
    const max = Math.max(...rel.map((r) => r.max));
    wordExtents.set(word, { min, max, width: max - min });
  }

  const raw: Omit<PlacedSyllable, 'bbox'>[] = [];
  let inlineCursor = 0;

  wordOrder.forEach((word, wordPosition) => {
    const indexes = words.get(word) ?? [];
    const extent = wordExtents.get(word) ?? { min: -62, max: 0, width: 62 };
    const columnOrigin =
      wordOrder.slice(0, wordPosition).reduce((sum, w) => sum + (wordExtents.get(w)?.width ?? 62) + settings.columnGap, 0) -
      extent.min;
    let yCursor = HEAD_ABOVE_BASELINE;

    indexes.forEach((index, indexInWord) => {
      const syllable = syllables[index];
      const offset = offsets[index] ?? { x: 0, y: 0 };
      const scale = offset.scale ?? 1;
      let xRight: number;
      let baseline: number;

      if (settings.layoutMode === 'inline') {
        inlineCursor += widths[index] * scale;
        xRight = inlineCursor + offset.x;
        baseline = HEAD_ABOVE_BASELINE + offset.y;
        inlineCursor += Math.max(2, settings.columnGap * 0.22);
      } else {
        xRight = (settings.layoutMode === 'columns' ? columnOrigin : towerRight) + indexInWord * settings.diagonal + offset.x + (settings.backboneStyle === 'interwoven' ? Math.max(0, widths[index] - 62) * 0.55 : 0);
        baseline = yCursor + offset.y;
        const next = syllables[indexes[indexInWord + 1]];
        const factor = settings.autoSpacing && next ? spacingFactor(next, widths[indexes[indexInWord + 1]]) : 1;
        yCursor += settings.step * factor;
      }

      const stemTop = baseline - HEAD_ABOVE_BASELINE * (settings.backboneStyle === 'interwoven' ? settings.stretch : 1) + 4;
      const stemLength =
        settings.backboneStyle === 'interwoven'
          ? Math.max(120, (indexes.length - indexInWord) * settings.step + 30)
          : settings.layoutMode === 'inline'
          ? Math.min(settings.stemLength, 118)
          : Math.max(54, settings.stemLength - indexInWord * settings.stemStagger);
      raw.push({
        syllable,
        index,
        wordIndex: word,
        indexInWord,
        xRight,
        baseline,
        width: widths[index] * scale,
        scale,
        rotation: offset.rotation ?? 0,
        color: offset.color ?? settings.color,
        stemVisible: settings.backboneStyle !== 'none' && !offset.hideStem,
        stemX: settings.backboneStyle === 'interwoven' ? xRight - 8 * scale + 10 + indexInWord * 20 : xRight - 13 * scale,
        stemTop,
        stemBottom: stemTop + stemLength,
      });
    });
  });

  const minX = Math.min(...raw.map((item) => Math.min(item.xRight - item.width, item.stemVisible && settings.backboneStyle === 'double' ? item.stemX - 11 : Infinity) - Math.abs(Math.sin(item.rotation * Math.PI / 180)) * 60 * item.scale));
  const maxX = Math.max(...raw.map((item) => Math.max(item.xRight, item.stemVisible ? item.stemX + 8 : item.xRight) + Math.abs(Math.sin(item.rotation * Math.PI / 180)) * 60 * item.scale));
  const minY = Math.min(...raw.map((item) => item.baseline - TOP_ABOVE_BASELINE * settings.stretch * item.scale));
  const maxY = Math.max(
    ...raw.map((item) =>
      Math.max(item.baseline + BOTTOM_BELOW_BASELINE * settings.stretch * item.scale, item.stemBottom),
    ),
  );
  const padding = Math.max(0, settings.padding);
  const shiftX = padding - minX;
  const shiftY = padding - minY;
  const items: PlacedSyllable[] = raw.map((item) => {
    const xRight = item.xRight + shiftX;
    const baseline = item.baseline + shiftY;
    return {
      ...item,
      xRight,
      baseline,
      stemX: item.stemX + shiftX,
      stemTop: item.stemTop + shiftY,
      stemBottom: item.stemBottom + shiftY,
      bbox: {
        x: Math.round(Math.min(xRight - item.width, item.stemVisible && settings.backboneStyle === 'double' ? item.stemX - 11 + shiftX : Infinity)),
        y: Math.round(baseline - 82 * settings.stretch * item.scale),
        width: Math.round(item.width),
        height: Math.round(96 * settings.stretch * item.scale),
      },
    };
  });
  const width = Math.ceil(maxX - minX + padding * 2);
  const height = Math.ceil(maxY - minY + padding * 2);
  const headBars = settings.headBar
    ? wordOrder.map((word) => {
        const first = items.find((item) => item.wordIndex === word)!;
        return {
          x1: first.xRight - first.width + 4,
          x2: first.xRight,
          y: first.baseline - HEAD_ABOVE_BASELINE + 1,
        };
      })
    : [];

  return { items, viewBox: `0 0 ${width} ${height}`, width, height, headBars };
}

export function autoComposeSettings(
  syllables: Syllable[],
  current: KutaksharSettings,
): KutaksharSettings {
  const words = new Set(syllables.map((s) => s.wordIndex)).size;
  const count = syllables.length;
  if (words > 1) {
    return {
      ...current,
      layoutMode: 'columns',
      step: count > 14 ? 44 : 52,
      diagonal: -3,
      stretch: 1.18,
      squeeze: 0.92,
      stemLength: 170,
      stemStagger: 24,
      columnGap: 38,
      autoSpacing: true,
    };
  }
  if (count <= 3) {
    return { ...current, layoutMode: 'tower', step: 62, diagonal: -5, stretch: 1.12, squeeze: 0.98, stemLength: 150 };
  }
  if (count >= 9) {
    return { ...current, layoutMode: 'tower', step: 42, diagonal: -2, stretch: 1.32, squeeze: 0.86, stemLength: 230, stemStagger: 20 };
  }
  return { ...current, layoutMode: 'tower', step: 54, diagonal: -4, stretch: 1.2, squeeze: 0.94, stemLength: 160, stemStagger: 26 };
}
