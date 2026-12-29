import { useEffect, useMemo, useRef, useState } from 'react';
import {
  PALETTE,
  PRESETS,
  devanagariReading,
  diagnoseInput,
  parseInput,
  randomInput,
} from './engine/parser';
import {
  DEFAULT_SETTINGS,
  FONT_SIZE,
  autoComposeSettings,
  layoutKutakshar,
  type BackboneStyle,
  type GlyphSet,
  type KutaksharLayout,
  type KutaksharSettings,
  type LayoutMode,
  type SyllableOffset,
} from './engine/composer';
import fontUrl from './assets/NithyaRanjanaDU-subset.woff2?url';
import referenceImage from './assets/lipikaocr-reference.png';

interface ProjectState {
  input: string;
  settings: KutaksharSettings;
  offsets: Record<number, SyllableOffset>;
}

interface SavedProject extends ProjectState {
  name: string;
  updatedAt: string;
}

const CLEAN_STACKED: Partial<KutaksharSettings> = {
  step: 51, diagonal: 0, stretch: 1.0, squeeze: 1.0, stemLength: 90, stemStagger: 0,
  columnGap: 42, autoSpacing: false, backboneStyle: 'interwoven', glyphSet: 'standard',
  headBar: false, color: '#6d1028', background: '#fffaf0',
};

const STYLE_PRESETS: { name: string; settings: Partial<KutaksharSettings> }[] = [
  { name: 'Clean stacked', settings: CLEAN_STACKED },
  { name: 'Modern teal', settings: { step: 54, diagonal: -4, stretch: 1.2, squeeze: 0.94, stemLength: 160, stemStagger: 26, backboneStyle: 'modern', headBar: false, color: '#109489', background: '#ffffff' } },
  { name: 'Classic maroon', settings: { step: 50, diagonal: -2, stretch: 1.16, squeeze: 0.96, stemLength: 150, stemStagger: 22, backboneStyle: 'classic', headBar: true, color: '#6d1028', background: '#fffaf0' } },
  { name: 'Dense tower', settings: { step: 42, diagonal: -3, stretch: 1.35, squeeze: 0.86, stemLength: 220, stemStagger: 22, backboneStyle: 'modern', headBar: false, color: '#123c3a', background: '#f7f3ea' } },
  { name: 'Double backbone', settings: { step: 56, diagonal: -5, stretch: 1.18, squeeze: 0.92, stemLength: 185, stemStagger: 28, backboneStyle: 'double', headBar: false, color: '#7a1e2b', background: '#ffffff' } },
  { name: 'Ink', settings: { step: 54, diagonal: -4, stretch: 1.18, squeeze: 0.94, stemLength: 160, stemStagger: 26, backboneStyle: 'modern', headBar: false, color: '#171717', background: '#ffffff' } },
  { name: 'Gold on black', settings: { step: 54, diagonal: -4, stretch: 1.22, squeeze: 0.94, stemLength: 175, stemStagger: 28, backboneStyle: 'modern', headBar: false, color: '#d9a441', background: '#111111' } },
];

const EXTRA_PRESETS = [
  { name: 'Three cities', input: 'भक्तपुर कूटाक्षर ललितपुर', note: 'Multi-word columns test', layoutMode: 'columns' as const },
  { name: 'Mixed input', input: 'sajesh बज्राचार्य lipika', note: 'Roman + Devanagari together', layoutMode: 'columns' as const },
];

function encodeState(state: ProjectState): string {
  return btoa(unescape(encodeURIComponent(JSON.stringify(state))))
    .replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function decodeState(value: string | null): ProjectState | null {
  if (!value) return null;
  try {
    const normalized = value.replaceAll('-', '+').replaceAll('_', '/');
    const parsed = JSON.parse(decodeURIComponent(escape(atob(normalized))));
    const settings = { ...DEFAULT_SETTINGS, ...parsed.settings };
    for (const key of ['step','diagonal','stretch','squeeze','stemLength','stemStagger','columnGap','padding'] as const) {
      if (!Number.isFinite(settings[key])) settings[key] = DEFAULT_SETTINGS[key];
    }
    const offsets: Record<number, SyllableOffset> = {};
    for (const [key, value] of Object.entries(parsed.offsets ?? {})) {
      const v = value as SyllableOffset;
      if (Number.isFinite(v?.x) && Number.isFinite(v?.y)) offsets[Number(key)] = v;
    }
    return { input: String(parsed.input ?? ''), settings, offsets };
  } catch {
    return null;
  }
}

function initialProject(): ProjectState {
  const params = new URLSearchParams(window.location.search);
  const shared = decodeState(params.get('s'));
  if (shared) return shared;
  return {
    input: params.get('q') || 'li pi ka o si aar',
    settings: DEFAULT_SETTINGS,
    offsets: {},
  };
}

function measureWidths(texts: string[], glyphSet: GlyphSet = 'standard'): number[] {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return texts.map(() => 62);
  ctx.font = `${FONT_SIZE}px "Nithya Ranjana DU"`;
  try { (ctx as CanvasRenderingContext2D & { fontFeatureSettings?: string }).fontFeatureSettings = glyphSet === 'standard' ? 'normal' : `"${glyphSet}" 1`; } catch {}
  return texts.map((text) => Math.max(28, ctx.measureText(text).width));
}

async function fontDataUrl(): Promise<string> {
  const response = await fetch(fontUrl);
  const buffer = await response.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:font/woff2;base64,${btoa(binary)}`;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}


type BankGlyph = { d: string; adv: number; bounds: [number, number, number, number] | null };
const BANK = glyphBank as unknown as { glyphs: Record<string, BankGlyph>; syllables: Record<string, string[]> };
function bankParts(devanagari: string) {
  const names = BANK.syllables[devanagari];
  if (!names) return null;
  return names.map((name, i) => ({ name, glyph: BANK.glyphs[name], matra: i > 0 }));
}
function stemLeftUnits(glyph: BankGlyph) { return glyph.adv < 560 ? glyph.adv - 155 : glyph.adv - 335; }

function stemPoints(item: KutaksharLayout['items'][number], style: BackboneStyle, shift = 0): string {
  const x = item.stemX + shift;
  const width = style === 'interwoven' ? 10 : style === 'classic' ? 7 : 5.5;
  const point = style === 'classic' ? 5 : 10;
  if (style === 'interwoven') {
    const start = item.stemTop + (item.indexInWord === 1 ? 21 : 0);
    return `${x},${start + (item.indexInWord === 1 ? 6 : 0)} ${x + width},${start} ${x + width},${item.stemBottom - 12} ${x + width + 6},${item.stemBottom} ${x},${item.stemBottom - 6}`;
  }
  return `${x},${item.stemTop} ${x + width},${item.stemTop} ${x + width},${item.stemBottom - point} ${x + width / 2},${item.stemBottom} ${x},${item.stemBottom - point}`;
}

function KutaksharSvg({
  layout,
  settings,
  selected,
  onSelect,
  svgRef,
  backgroundImage,
  imageOpacity,
  animated,
  label,
}: {
  layout: KutaksharLayout;
  settings: KutaksharSettings;
  selected?: number;
  onSelect?: (index: number) => void;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  backgroundImage?: string;
  imageOpacity?: number;
  animated?: boolean;
  label: string;
}) {
  const feature = settings.glyphSet === 'standard' ? 'normal' : `"${settings.glyphSet}" 1`;
  return (
    <svg ref={svgRef} className="kutakshar-svg" viewBox={layout.viewBox} role="img" aria-label={label}>
      {settings.backboneStyle === 'interwoven' && (
        <defs>
          {layout.items.map((item) => (
            <mask key={`mask-${item.index}`} id={`kutakshar-mask-${item.index}`} maskUnits="userSpaceOnUse" x="0" y="0" width={layout.width} height={layout.height}>
              <rect x="0" y="0" width={layout.width} height={layout.height} fill="white" />
              <rect x={item.bbox.x - 30} y={item.stemTop - 10} width={item.width + 80} height={11.4 * settings.stretch + 10} fill="black" />
              <rect x={item.xRight - 15} y={item.stemTop} width={19} height={420} fill="black" />
            </mask>
          ))}
          {layout.items.filter((item) => item.indexInWord === 0).map((item) => (
            <clipPath key={`head-clip-${item.index}`} id={`kutakshar-head-clip-${item.index}`}>
              <rect x={item.bbox.x - 24} y={item.stemTop - 6} width={item.stemX + 30 - item.bbox.x + 24} height={18} />
            </clipPath>
          ))}
        </defs>
      )}
      {backgroundImage && (
        <image href={backgroundImage} x="0" y="0" width={layout.width} height={layout.height}
          preserveAspectRatio="xMidYMid slice" opacity={imageOpacity ?? 1} />
      )}
      {settings.background !== 'transparent' && (
        <rect x="0" y="0" width={layout.width} height={layout.height} fill={settings.background}
          opacity={backgroundImage ? 0.18 : 1} />
      )}
      {layout.items.filter((item) => item.stemVisible && settings.backboneStyle !== 'interwoven').map((item) => (
        <g key={`stem-${item.index}`} data-animated-index={item.index} className={animated ? 'animated-part' : undefined}
          style={animated ? { animationDelay: `${item.index * 0.12}s` } : undefined}>
          <polygon points={stemPoints(item, settings.backboneStyle)} fill={item.color} />
          {settings.backboneStyle === 'double' && (
            <polygon points={stemPoints(item, settings.backboneStyle, -11)} fill={item.color} opacity="0.72" />
          )}
        </g>
      ))}
      {settings.backboneStyle === 'interwoven' && buildUnits(layout).map((unit) => (
        <g key={`unit-${unit.wordIndex}`} className="kutakshar-unit">
          {unit.stems.map((stem, i) => (
            <polygon key={`unit-stem-${i}`} fill={unit.color}
              points={stem.foot
                ? `${stem.x},${stem.top + 6} ${stem.x + stem.width},${stem.top} ${stem.x + stem.width},${stem.bottom - 10} ${stem.x + stem.width + 6},${stem.bottom} ${stem.x},${stem.bottom - 5}`
                : `${stem.x},${stem.top} ${stem.x + stem.width},${stem.top} ${stem.x + stem.width},${stem.bottom} ${stem.x},${stem.bottom}`} />
          ))}
          <g clipPath={`url(#kutakshar-head-clip-${unit.head.item.index})`}>
            {bankParts(unit.head.item.syllable.devanagari)?.map((part) => {
              const axis = unit.head.item.xRight - 15;
              const ox = axis - stemLeftUnits(bankParts(unit.head.item.syllable.devanagari)![0].glyph) * 0.1;
              return <path key={`unit-head-${part.name}`} d={part.glyph.d} fill={unit.color} fillRule="evenodd"
                transform={`translate(${ox} ${unit.head.item.baseline}) scale(0.1 -0.1)`} />;
            })}
          </g>
          {unit.bodies.map((item) => (
            <g key={`unit-body-${item.index}`} mask={`url(#kutakshar-mask-${item.index})`}
              onClick={onSelect ? () => onSelect(item.index) : undefined}>
              {bankParts(item.syllable.devanagari)?.map((part) => {
                const axis = item.xRight - 15;
                const ox = axis - stemLeftUnits(bankParts(item.syllable.devanagari)![0].glyph) * 0.1 + (part.matra ? 2 : 0);
                return <path key={`unit-body-${item.index}-${part.name}`} d={part.glyph.d} fill={item.color} fillRule="evenodd"
                  transform={`translate(${ox} ${item.baseline + (part.matra ? 0.9 : 0)}) scale(0.1 -0.1)`} />;
              })}
            </g>
          ))}
        </g>
      ))}
      {layout.headBars.map((bar, index) => (
        <polygon key={`head-${index}`}
          points={`${bar.x1},${bar.y + 3} ${bar.x1 + 14},${bar.y} ${bar.x2},${bar.y} ${bar.x2},${bar.y + 7} ${bar.x1 + 10},${bar.y + 7}`}
          fill={settings.color} />
      ))}
      {layout.items.filter((item) => settings.backboneStyle !== 'interwoven').map((item) => (
        <g key={`glyph-${item.index}`} data-animated-index={item.index} className={animated ? 'animated-part' : undefined}
          style={animated ? { animationDelay: `${item.index * 0.12}s` } : undefined}
          onClick={onSelect ? () => onSelect(item.index) : undefined}>
          {item.index === selected && (
            <rect data-export-hide="true" x={item.bbox.x - 5} y={item.bbox.y - 3}
              width={item.bbox.width + 10} height={item.bbox.height + 6} fill="none"
              stroke="#d97706" strokeWidth="1.5" strokeDasharray="5 5" />
          )}
          {settings.backboneStyle === 'interwoven' && bankParts(item.syllable.devanagari) ? (
            <g mask={`url(#kutakshar-mask-${item.index})`}>
              {bankParts(item.syllable.devanagari)!.map((part) => {
                const axis = item.xRight - 15;
                const ox = axis - stemLeftUnits(bankParts(item.syllable.devanagari)![0].glyph) * 0.1 + (part.matra ? 2 : 0);
                return <path key={part.name} d={part.glyph.d} fill={item.color} fillRule="evenodd"
                  transform={`translate(${ox} ${item.baseline + (part.matra ? 0.9 : 0)}) scale(0.1 -0.1)`} />;
              })}
            </g>
          ) : (
          <text x="0" y="0" textAnchor="end" fontSize={FONT_SIZE} fill={item.color}
            style={{ fontFeatureSettings: feature }}
            transform={`translate(${item.xRight} ${item.baseline}) rotate(${item.rotation}) scale(${settings.squeeze * item.scale} ${settings.stretch * item.scale})`}>
            {item.syllable.devanagari}
          </text>
          )}
        </g>
      ))}
    </svg>
  );
}

export default function App() {
  const [project, setProject] = useState<ProjectState>(initialProject);
  const { input, settings, offsets } = project;
  const [selected, setSelected] = useState(0);
  const [fontReady, setFontReady] = useState(false);
  const [showReference, setShowReference] = useState(false);
  const [status, setStatus] = useState('');
  const [pngWidth, setPngWidth] = useState(2048);
  const [backgroundImage, setBackgroundImage] = useState('');
  const [imageOpacity, setImageOpacity] = useState(0.9);
  const [animated, setAnimated] = useState(false);
  const [projectName, setProjectName] = useState('My Kutakshar');
  const [saved, setSaved] = useState<SavedProject[]>(() => {
    try { const v = JSON.parse(localStorage.getItem('kutakshar-projects') ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
  });
  const [history, setHistory] = useState<ProjectState[]>([]);
  const [future, setFuture] = useState<ProjectState[]>([]);
  const restoring = useRef(false);
  const lastSnapshot = useRef(JSON.stringify(project));
  const svgRef = useRef<SVGSVGElement | null>(null);

  const syllables = useMemo(() => parseInput(input, settings.wordGrouping), [input, settings.wordGrouping]);
  const diagnostics = useMemo(() => diagnoseInput(input, syllables), [input, syllables]);
  const widths = useMemo(
    () => (fontReady ? measureWidths(syllables.map((s) => s.devanagari), settings.glyphSet) : syllables.map(() => 62)),
    [syllables, fontReady, settings.glyphSet],
  );
  const layout = useMemo(() => layoutKutakshar(syllables, widths, settings, offsets), [syllables, widths, settings, offsets]);

  const variants = useMemo(() => {
    const wordCount = new Set(syllables.map((s) => s.wordIndex)).size;
    const candidates: { name: string; settings: KutaksharSettings }[] = [
      { name: 'Clean stacked', settings: { ...settings, ...CLEAN_STACKED, layoutMode: wordCount > 1 ? 'columns' : 'tower' } },
      { name: 'Modern teal', settings: { ...settings, ...STYLE_PRESETS[1].settings, layoutMode: wordCount > 1 ? 'columns' : 'tower' } },
      { name: wordCount > 1 ? 'One tower' : 'Inline', settings: { ...settings, layoutMode: wordCount > 1 ? 'tower' : 'inline', backboneStyle: 'classic' } },
      { name: 'Gold', settings: { ...settings, ...STYLE_PRESETS[6].settings, layoutMode: wordCount > 1 ? 'columns' : 'tower' } },
    ];
    return candidates.map((candidate) => ({
      ...candidate,
      layout: layoutKutakshar(syllables, widths, candidate.settings, offsets),
    }));
  }, [settings, syllables, widths, offsets]);

  useEffect(() => {
    let cancelled = false;
    document.fonts.load(`${FONT_SIZE}px "Nithya Ranjana DU"`).then(() => {
      if (!cancelled) setFontReady(true);
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    setSelected((current) => Math.min(current, Math.max(0, syllables.length - 1)));
  }, [syllables.length]);

  useEffect(() => {
    const serialized = JSON.stringify(project);
    if (restoring.current) {
      restoring.current = false;
      lastSnapshot.current = serialized;
      return;
    }
    const timer = window.setTimeout(() => {
      if (serialized !== lastSnapshot.current) {
        const previous = JSON.parse(lastSnapshot.current) as ProjectState;
        setHistory((items) => [...items.slice(-39), previous]);
        setFuture([]);
        lastSnapshot.current = serialized;
      }
    }, 650);
    return () => window.clearTimeout(timer);
  }, [project]);

  const updateSettings = (patch: Partial<KutaksharSettings>) =>
    setProject((current) => ({ ...current, settings: { ...current.settings, ...patch } }));

  const setInput = (value: string, resetOffsets = true) =>
    setProject((current) => ({ ...current, input: value, offsets: resetOffsets ? {} : current.offsets }));

  const appendSyllable = (syllable: string) =>
    setInput(input.trim() ? `${input.trim()} ${syllable}` : syllable, false);

  const selectedOffset = offsets[selected] ?? { x: 0, y: 0 };
  const updateOffset = (patch: Partial<SyllableOffset>) =>
    setProject((current) => ({
      ...current,
      offsets: {
        ...current.offsets,
        [selected]: { ...(current.offsets[selected] ?? { x: 0, y: 0 }), ...patch },
      },
    }));

  function undo() {
    const previous = history[history.length - 1];
    if (!previous) return;
    restoring.current = true;
    setFuture((items) => [project, ...items]);
    setHistory((items) => items.slice(0, -1));
    setProject(previous);
  }

  function redo() {
    const next = future[0];
    if (!next) return;
    restoring.current = true;
    setHistory((items) => [...items, project]);
    setFuture((items) => items.slice(1));
    setProject(next);
  }

  async function serializedSvg(animatedExport = false): Promise<string> {
    if (!svgRef.current) throw new Error('Preview is not ready');
    const clone = svgRef.current.cloneNode(true) as SVGSVGElement;
    clone.querySelectorAll('[data-export-hide]').forEach((node) => node.remove());
    if (animatedExport) {
      clone.querySelectorAll('[data-animated-index]').forEach((node) => {
        const el = node as SVGElement;
        el.classList.add('animated-part');
        el.style.animationDelay = `${Number(el.dataset.animatedIndex ?? 0) * 0.12}s`;
      });
    }
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(layout.width * 4));
    clone.setAttribute('height', String(layout.height * 4));
    const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
    style.textContent = `@font-face{font-family:"Nithya Ranjana DU";src:url("${await fontDataUrl()}") format("woff2");} text{font-family:"Nithya Ranjana DU",serif;}${animatedExport ? '.animated-part{opacity:0;animation:reveal .7s ease forwards}@keyframes reveal{from{opacity:0;transform:translateY(-14px)}to{opacity:1;transform:translateY(0)}}' : ''}`;
    clone.insertBefore(style, clone.firstChild);
    return new XMLSerializer().serializeToString(clone);
  }

  async function exportSvg(animatedExport = false) {
    try {
      const svg = await serializedSvg(animatedExport);
      downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
        animatedExport ? 'kutakshar-animated.svg' : 'kutakshar.svg');
      setStatus(animatedExport ? 'Animated SVG downloaded.' : 'SVG downloaded with the Ranjana font embedded.');
    } catch {
      setStatus('SVG export failed in this browser.');
    }
  }

  async function pngBlob(): Promise<Blob> {
    const svg = await serializedSvg(false);
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('image load failed'));
      image.src = url;
    });
    let scale = pngWidth / layout.width;
    scale = Math.min(scale, 8192 / layout.height, Math.sqrt(24000000 / (layout.width * layout.height)));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(layout.width * scale));
    canvas.height = Math.max(1, Math.round(layout.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas unavailable');
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(url);
    return new Promise((resolve, reject) =>
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('png failed')), 'image/png'));
  }

  async function exportPng() {
    try {
      downloadBlob(await pngBlob(), 'kutakshar.png');
      setStatus(`PNG downloaded (${layout.width} × ${layout.height} design, capped for browser canvas limits).`);
    } catch {
      setStatus('PNG export failed in this browser. SVG export should still work.');
    }
  }

  async function copyPng() {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': await pngBlob() })]);
      setStatus('PNG copied to clipboard.');
    } catch {
      setStatus('Clipboard PNG is not available here. Download PNG instead.');
    }
  }

  async function copyShareLink() {
    const url = new URL(window.location.href);
    url.searchParams.delete('q');
    url.searchParams.set('s', encodeState(project));
    window.history.replaceState(null, '', url);
    try {
      await navigator.clipboard.writeText(url.toString());
      setStatus('Share link copied with input, style and nudges included.');
    } catch {
      setStatus('Share link is in the address bar.');
    }
  }

  function exportLabels() {
    const data = {
      input,
      devanagari: devanagariReading(syllables),
      layout: { width: layout.width, height: layout.height, mode: settings.layoutMode },
      syllables: layout.items.map((item) => ({
        index: item.index,
        wordIndex: item.wordIndex,
        roman: item.syllable.roman,
        devanagari: item.syllable.devanagari,
        bbox: item.bbox,
      })),
    };
    downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), 'kutakshar-labels.json');
    setStatus('Lipika-ready syllable label JSON downloaded.');
  }

  function saveProject() {
    const entry: SavedProject = { ...project, name: projectName.trim() || 'Untitled Kutakshar', updatedAt: new Date().toISOString() };
    const next = [entry, ...saved.filter((item) => item.name !== entry.name)].slice(0, 24);
    setSaved(next);
    try { localStorage.setItem('kutakshar-projects', JSON.stringify(next)); } catch { setStatus('Browser storage is full; project kept for this session only.'); return; }
    setStatus(`Saved “${entry.name}” in this browser.`);
  }

  function loadProject(entry: SavedProject) {
    restoring.current = true;
    window.setTimeout(() => { restoring.current = false; }, 50);
    setProject({ input: entry.input, settings: { ...DEFAULT_SETTINGS, ...entry.settings }, offsets: entry.offsets });
    setProjectName(entry.name);
    setStatus(`Loaded “${entry.name}”.`);
  }

  function deleteProject(name: string) {
    const next = saved.filter((item) => item.name !== name);
    setSaved(next);
    try { localStorage.setItem('kutakshar-projects', JSON.stringify(next)); } catch {}
  }

  function onPhoto(file: File | undefined) {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      setBackgroundImage(canvas.toDataURL('image/jpeg', 0.86));
      setStatus('Photo background added (downscaled for export). It stays in your browser.');
    };
    image.src = url;
  }

  return (
    <main className="app">
      <header className="topbar">
        <div>
          <p className="eyebrow">Ranjana · vertical monogram studio</p>
          <h1>Kutakshar Generator</h1>
        </div>
        <div className="top-actions">
          <p className="top-note">Any syllables, names or phrases — composed as a modern Kutakshar, with designer controls and Lipika-ready labels.</p>
          <div className="button-row">
            <button onClick={undo} disabled={!history.length}>Undo</button>
            <button onClick={redo} disabled={!future.length}>Redo</button>
            <button onClick={() => updateSettings(autoComposeSettings(syllables, settings))}>Auto-compose</button>
          </div>
        </div>
      </header>

      <section className="workspace">
        <aside className="panel controls">
          <label className="field-label" htmlFor="syllable-input">Text or syllables</label>
          <textarea id="syllable-input" value={input} onChange={(event) => setInput(event.target.value)}
            rows={3} placeholder="ka kha ga · lipika · भक्तपुर कूटाक्षर ललितपुर" />
          <p className="hint">Roman, Devanagari, or mixed. Spaces create words for Columns layout. <code>ca</code> = च, <code>cha</code> = छ.</p>
          <div className="reading"><span>Reading</span><strong>{devanagariReading(syllables) || '—'}</strong></div>
          {diagnostics.map((item, index) => (
            <p key={index} className={item.level === 'warning' ? 'diagnostic warning' : 'diagnostic'}>{item.message}</p>
          ))}

          <div className="chips" aria-label="Parsed syllables">
            {syllables.map((syllable, index) => (
              <button key={`${syllable.devanagari}-${index}`}
                className={index === selected ? 'chip selected' : 'chip'}
                onClick={() => setSelected(index)} title="Select syllable">
                <span className="chip-dev">{syllable.devanagari}</span><span>{syllable.roman}</span>
              </button>
            ))}
            {syllables.length === 0 && <span className="empty">No syllables parsed yet.</span>}
          </div>

          <div className="button-row">
            <button onClick={() => setInput(randomInput(5))}>Random 5</button>
            <button onClick={() => setInput('')}>Clear</button>
            <button onClick={() => setShowReference((v) => !v)}>{showReference ? 'Hide reference' : 'LipikaOCR reference'}</button>
          </div>
          {showReference && (
            <figure className="reference">
              <img src={referenceImage} alt="Sajesh's hand-made teal LipikaOCR Kutakshar" />
              <figcaption>Your Illustrator benchmark for the modern flat style.</figcaption>
            </figure>
          )}

          <h2>Layout</h2>
          <div className="segmented" role="group" aria-label="Layout mode">
            {(['tower', 'columns', 'inline'] as LayoutMode[]).map((mode) => (
              <button key={mode} className={settings.layoutMode === mode ? 'active' : ''}
                onClick={() => updateSettings({ layoutMode: mode })}>
                {mode === 'tower' ? 'One tower' : mode === 'columns' ? 'Words side by side' : 'In a line'}
              </button>
            ))}
          </div>

          <div className="select-grid">
            <label>Space meaning
              <select value={settings.wordGrouping} onChange={(e) => updateSettings({ wordGrouping: e.target.value as typeof settings.wordGrouping })}>
                <option value="auto">Auto detect</option>
                <option value="syllables">Spaces separate syllables</option>
                <option value="words">Spaces separate words</option>
              </select>
            </label>
          </div>

          <h2>Presets</h2>
          <div className="preset-list">
            {[...PRESETS, ...EXTRA_PRESETS].map((preset) => (
              <button key={preset.name} onClick={() => {
                setInput(preset.input);
                if ('layoutMode' in preset) updateSettings({ layoutMode: preset.layoutMode as LayoutMode });
              }}>
                <strong>{preset.name}</strong><span>{preset.note}</span>
              </button>
            ))}
          </div>

          <h2>Style</h2>
          <div className="button-row wrap">
            {STYLE_PRESETS.map((preset) => (
              <button key={preset.name} onClick={() => updateSettings(preset.settings)}>{preset.name}</button>
            ))}
          </div>
          <div className="select-grid">
            <label>Backbone
              <select value={settings.backboneStyle} onChange={(e) => updateSettings({ backboneStyle: e.target.value as BackboneStyle })}>
                <option value="modern">Modern pointed</option>
                <option value="classic">Classic</option>
                <option value="double">Double</option>
                <option value="interwoven">Interwoven Kutakshar</option>
                <option value="none">None</option>
              </select>
            </label>
            <label>Glyph set
              <select value={settings.glyphSet} onChange={(e) => updateSettings({ glyphSet: e.target.value as GlyphSet })}>
                <option value="standard">Standard</option>
                <option value="ss01">Stylistic set 1</option>
                <option value="ss02">Stylistic set 2</option>
                <option value="ss03">Kutakshar set 3</option>
                <option value="ss04">Kutakshar set 4</option>
              </select>
            </label>
          </div>

          <Slider label="Overlap / step" min={28} max={80} step={1} value={settings.step} onChange={(step) => updateSettings({ step })} />
          <Slider label="Diagonal shift" min={-24} max={18} step={1} value={settings.diagonal} onChange={(diagonal) => updateSettings({ diagonal })} />
          <Slider label="Vertical stretch" min={0.9} max={1.7} step={0.01} value={settings.stretch} onChange={(stretch) => updateSettings({ stretch })} format={(v) => v.toFixed(2)} />
          <Slider label="Horizontal squeeze" min={0.72} max={1.15} step={0.01} value={settings.squeeze} onChange={(squeeze) => updateSettings({ squeeze })} format={(v) => v.toFixed(2)} />
          <Slider label="Backbone length" min={70} max={380} step={2} value={settings.stemLength} onChange={(stemLength) => updateSettings({ stemLength })} />
          <Slider label="Backbone stagger" min={0} max={70} step={1} value={settings.stemStagger} onChange={(stemStagger) => updateSettings({ stemStagger })} />
          <Slider label="Column gap" min={8} max={90} step={1} value={settings.columnGap} onChange={(columnGap) => updateSettings({ columnGap })} />
          <Slider label="Export padding" min={0} max={90} step={1} value={settings.padding} onChange={(padding) => updateSettings({ padding })} />
          <label className="check-row"><input type="checkbox" checked={settings.autoSpacing}
            onChange={(e) => updateSettings({ autoSpacing: e.target.checked })} /> Glyph-aware auto spacing</label>
          <label className="check-row"><input type="checkbox" checked={settings.headBar}
            onChange={(e) => updateSettings({ headBar: e.target.checked })} /> Shared head bar</label>
          <label className="check-row"><input type="checkbox" checked={animated}
            onChange={(e) => setAnimated(e.target.checked)} /> Animated reveal preview</label>

          <div className="color-grid">
            <label>Colour<input type="color" value={settings.color} onChange={(e) => updateSettings({ color: e.target.value })} /></label>
            <label>Background<input type="color" value={settings.background === 'transparent' ? '#ffffff' : settings.background}
              onChange={(e) => updateSettings({ background: e.target.value })} /></label>
            <button onClick={() => updateSettings({ background: 'transparent' })}>Transparent</button>
          </div>

          <h2>Photo studio</h2>
          <label className="file-button">Add photo background
            <input type="file" accept="image/*" onChange={(e) => onPhoto(e.target.files?.[0])} />
          </label>
          {backgroundImage && (
            <>
              <Slider label="Photo opacity" min={0.1} max={1} step={0.01} value={imageOpacity}
                onChange={setImageOpacity} format={(v) => `${Math.round(v * 100)}%`} />
              <button onClick={() => setBackgroundImage('')}>Remove photo</button>
            </>
          )}

          <h2>Selected syllable</h2>
          <p className="hint">Click a chip or glyph. Move, scale, rotate, recolour or hide its backbone.</p>
          <Slider label="X" min={-60} max={60} step={1} value={selectedOffset.x} onChange={(x) => updateOffset({ x })} />
          <Slider label="Y" min={-60} max={60} step={1} value={selectedOffset.y} onChange={(y) => updateOffset({ y })} />
          <Slider label="Scale" min={0.55} max={1.6} step={0.01} value={selectedOffset.scale ?? 1}
            onChange={(scale) => updateOffset({ scale })} format={(v) => v.toFixed(2)} />
          <Slider label="Rotation" min={-25} max={25} step={1} value={selectedOffset.rotation ?? 0}
            onChange={(rotation) => updateOffset({ rotation })} format={(v) => `${Math.round(v)}°`} />
          <div className="color-grid">
            <label>Syllable colour<input type="color" value={selectedOffset.color ?? settings.color}
              onChange={(e) => updateOffset({ color: e.target.value })} /></label>
            <button onClick={() => updateOffset({ color: undefined })}>Use main colour</button>
          </div>
          <label className="check-row"><input type="checkbox" checked={!!selectedOffset.hideStem}
            onChange={(e) => updateOffset({ hideStem: e.target.checked })} /> Hide this backbone</label>
          <button onClick={() => setProject((c) => ({ ...c, offsets: {} }))}>Reset syllable edits</button>

          <h2>Projects</h2>
          <div className="save-row">
            <input value={projectName} onChange={(e) => setProjectName(e.target.value)} aria-label="Project name" />
            <button onClick={saveProject}>Save</button>
          </div>
          <div className="saved-list">
            {saved.map((entry) => (
              <div key={entry.name}>
                <button onClick={() => loadProject(entry)}>{entry.name}</button>
                <button aria-label={`Delete ${entry.name}`} onClick={() => deleteProject(entry.name)}>×</button>
              </div>
            ))}
            {!saved.length && <p className="hint">Saved projects stay in this browser. No account, no ads.</p>}
          </div>

          <h2>Syllable palette</h2>
          <div className="palette">
            {PALETTE.map((syllable) => (
              <button key={syllable} onClick={() => appendSyllable(syllable)}>{syllable}</button>
            ))}
          </div>
        </aside>

        <section className="panel preview-panel">
          <div className="preview-head">
            <div>
              <h2>Preview</h2>
              <p>{syllables.length} syllables · {new Set(syllables.map((s) => s.wordIndex)).size} words · {layout.width} × {layout.height}</p>
            </div>
            <div className="export-tools">
              <select value={pngWidth} onChange={(e) => setPngWidth(Number(e.target.value))} aria-label="PNG width">
                <option value={1024}>PNG 1024px</option>
                <option value={1600}>PNG 1600px</option>
                <option value={2048}>PNG 2048px</option>
                <option value={4096}>PNG 4096px</option>
              </select>
              <button className="primary" onClick={() => exportSvg(false)}>SVG</button>
              <button onClick={exportPng}>PNG</button>
              <button onClick={copyPng}>Copy PNG</button>
              <button onClick={() => exportSvg(true)}>Animated SVG</button>
              <button onClick={exportLabels}>Label JSON</button>
              <button onClick={copyShareLink}>Share link</button>
            </div>
          </div>

          <div className="preview-stage">
            <KutaksharSvg layout={layout} settings={settings} selected={selected} onSelect={setSelected}
              svgRef={svgRef} backgroundImage={backgroundImage} imageOpacity={imageOpacity}
              animated={animated} label={`Kutakshar for ${input}`} />
          </div>
          {status && <p className="status">{status}</p>}

          <h2>Compare variants</h2>
          <div className="variant-grid">
            {variants.map((variant) => (
              <button key={variant.name} className="variant-card"
                onClick={() => updateSettings(variant.settings)}>
                <span>{variant.name}</span>
                <KutaksharSvg layout={variant.layout} settings={variant.settings}
                  label={`${variant.name} variant`} />
              </button>
            ))}
          </div>
          <p className="footnote">
            V2 engine: mixed-input parser, word-aware layouts, glyph-aware spacing, stylistic sets,
            per-syllable editing, photo backgrounds, animated SVG and Lipika-ready label export.
            Glyphs use Nithya Ranjana DU under SIL OFL 1.1.
          </p>
        </section>
      </section>
    </main>
  );
}

function Slider({ label, min, max, step, value, onChange, format = (v: number) => String(Math.round(v)) }: {
  label: string; min: number; max: number; step: number; value: number;
  onChange: (value: number) => void; format?: (value: number) => string;
}) {
  return (
    <label className="slider-row">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={(event) => onChange(Number(event.target.value))} />
      <output>{format(value)}</output>
    </label>
  );
}
