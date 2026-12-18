import { useEffect, useMemo, useRef, useState } from 'react';
import { PALETTE, PRESETS, parseInput, randomInput } from './engine/parser';
import {
  DEFAULT_SETTINGS,
  FONT_SIZE,
  layoutKutakshar,
  type KutaksharSettings,
  type SyllableOffset,
} from './engine/composer';
import fontUrl from './assets/NithyaRanjanaDU-subset.woff2?url';
import referenceImage from './assets/lipikaocr-reference.png';

const STYLE_PRESETS: { name: string; settings: Partial<KutaksharSettings> }[] = [
  {
    name: 'Modern teal',
    settings: { step: 54, diagonal: -4, stretch: 1.2, squeeze: 0.94, stemLength: 160, stemStagger: 26, headBar: false, color: '#109489', background: '#ffffff' },
  },
  {
    name: 'Dense',
    settings: { step: 42, diagonal: -3, stretch: 1.35, squeeze: 0.86, stemLength: 220, stemStagger: 22, headBar: false, color: '#123c3a', background: '#f7f3ea' },
  },
  {
    name: 'Bold',
    settings: { step: 62, diagonal: -6, stretch: 1.05, squeeze: 1.04, stemLength: 140, stemStagger: 30, headBar: false, color: '#109489', background: '#ffffff' },
  },
  {
    name: 'Ink',
    settings: { step: 54, diagonal: -4, stretch: 1.18, squeeze: 0.94, stemLength: 160, stemStagger: 26, headBar: false, color: '#171717', background: '#ffffff' },
  },
  {
    name: 'Gold on black',
    settings: { step: 54, diagonal: -4, stretch: 1.22, squeeze: 0.94, stemLength: 175, stemStagger: 28, headBar: false, color: '#d9a441', background: '#111111' },
  },
];

function initialInput(): string {
  const q = new URLSearchParams(window.location.search).get('q');
  return q || 'li pi ka o si aar';
}

function measureWidths(texts: string[]): number[] {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return texts.map(() => 62);
  ctx.font = `${FONT_SIZE}px "Nithya Ranjana DU"`;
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

export default function App() {
  const [input, setInput] = useState(initialInput);
  const [settings, setSettings] = useState<KutaksharSettings>(DEFAULT_SETTINGS);
  const [selected, setSelected] = useState(0);
  const [offsets, setOffsets] = useState<Record<number, SyllableOffset>>({});
  const [fontReady, setFontReady] = useState(false);
  const [showReference, setShowReference] = useState(false);
  const [status, setStatus] = useState('');
  const svgRef = useRef<SVGSVGElement | null>(null);

  const syllables = useMemo(() => parseInput(input), [input]);
  const widths = useMemo(
    () => (fontReady ? measureWidths(syllables.map((s) => s.devanagari)) : syllables.map(() => 62)),
    [syllables, fontReady],
  );
  const layout = useMemo(
    () => layoutKutakshar(syllables, widths, settings, offsets),
    [syllables, widths, settings, offsets],
  );

  useEffect(() => {
    let cancelled = false;
    document.fonts.load(`${FONT_SIZE}px "Nithya Ranjana DU"`).then(() => {
      if (!cancelled) setFontReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setSelected((current) => Math.min(current, Math.max(0, syllables.length - 1)));
  }, [syllables.length]);

  const update = (patch: Partial<KutaksharSettings>) => setSettings((s) => ({ ...s, ...patch }));

  const setInputAndReset = (value: string) => {
    setInput(value);
    setOffsets({});
    setSelected(0);
    setStatus('');
  };

  const appendSyllable = (syllable: string) => {
    setInputAndReset(input.trim() ? `${input.trim()} ${syllable}` : syllable);
  };

  const selectedOffset = offsets[selected] ?? { x: 0, y: 0 };
  const updateOffset = (patch: Partial<SyllableOffset>) => {
    setOffsets((current) => ({
      ...current,
      [selected]: { ...(current[selected] ?? { x: 0, y: 0 }), ...patch },
    }));
  };

  async function serializedSvg(): Promise<string> {
    if (!svgRef.current) throw new Error('Preview is not ready');
    const clone = svgRef.current.cloneNode(true) as SVGSVGElement;
    clone.querySelectorAll('[data-export-hide]').forEach((node) => node.remove());
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(layout.width * 4));
    clone.setAttribute('height', String(layout.height * 4));
    const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
    style.textContent = `@font-face{font-family:"Nithya Ranjana DU";src:url("${await fontDataUrl()}") format("woff2");} text{font-family:"Nithya Ranjana DU",serif;}`;
    clone.insertBefore(style, clone.firstChild);
    return new XMLSerializer().serializeToString(clone);
  }

  async function exportSvg() {
    try {
      const svg = await serializedSvg();
      downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), 'kutakshar.svg');
      setStatus('SVG downloaded. The Ranjana font is embedded in the file.');
    } catch {
      setStatus('SVG export failed in this browser.');
    }
  }

  async function exportPng() {
    try {
      const svg = await serializedSvg();
      const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
      const image = new Image();
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error('image load failed'));
        image.src = url;
      });
      const scale = 1600 / layout.width;
      const canvas = document.createElement('canvas');
      canvas.width = 1600;
      canvas.height = Math.round(layout.height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('canvas unavailable');
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => {
        if (blob) downloadBlob(blob, 'kutakshar.png');
        setStatus('PNG downloaded at 1600px wide.');
      }, 'image/png');
    } catch {
      setStatus('PNG export failed in this browser. SVG export should still work.');
    }
  }

  async function copyShareLink() {
    const url = new URL(window.location.href);
    url.searchParams.set('q', input);
    window.history.replaceState(null, '', url);
    try {
      await navigator.clipboard.writeText(url.toString());
      setStatus('Share link copied.');
    } catch {
      setStatus('Share link is in the address bar.');
    }
  }

  return (
    <main className="app">
      <header className="topbar">
        <div>
          <p className="eyebrow">Ranjana · vertical monogram</p>
          <h1>Kutakshar Generator</h1>
        </div>
        <p className="top-note">
          Type any syllables — a name, a word, a mantra, or a random combination — and compose them top to bottom.
        </p>
      </header>

      <section className="workspace">
        <aside className="panel controls">
          <label className="field-label" htmlFor="syllable-input">Syllables</label>
          <textarea
            id="syllable-input"
            value={input}
            onChange={(event) => setInputAndReset(event.target.value)}
            rows={3}
            placeholder="ka kha ga · lipika · ॐ म णि प द्मे हुं"
          />
          <p className="hint">
            Roman or Devanagari. Spaces are optional for words like <code>lipika</code> and <code>namaste</code>.
            Use <code>ca</code> for च and <code>cha</code> for छ.
          </p>

          <div className="chips" aria-label="Parsed syllables">
            {syllables.map((syllable, index) => (
              <button
                key={`${syllable.devanagari}-${index}`}
                className={index === selected ? 'chip selected' : 'chip'}
                onClick={() => setSelected(index)}
                title="Select for manual nudge"
              >
                <span className="chip-dev">{syllable.devanagari}</span>
                <span>{syllable.roman}</span>
              </button>
            ))}
            {syllables.length === 0 && <span className="empty">No syllables parsed yet.</span>}
          </div>

          <div className="button-row">
            <button onClick={() => setInputAndReset(randomInput(5))}>Random 5</button>
            <button onClick={() => setInputAndReset('')}>Clear</button>
            <button onClick={() => setShowReference((v) => !v)}>
              {showReference ? 'Hide reference' : 'Your LipikaOCR reference'}
            </button>
          </div>

          {showReference && (
            <figure className="reference">
              <img src={referenceImage} alt="Sajesh's hand-made teal LipikaOCR Kutakshar in Adobe Illustrator" />
              <figcaption>Your Illustrator benchmark. V1 aims for this modern flat style, not the ancient carved style.</figcaption>
            </figure>
          )}

          <h2>Presets</h2>
          <div className="preset-list">
            {PRESETS.map((preset) => (
              <button key={preset.name} onClick={() => setInputAndReset(preset.input)}>
                <strong>{preset.name}</strong>
                <span>{preset.note}</span>
              </button>
            ))}
          </div>

          <h2>Style</h2>
          <div className="button-row wrap">
            {STYLE_PRESETS.map((preset) => (
              <button key={preset.name} onClick={() => update(preset.settings)}>{preset.name}</button>
            ))}
          </div>

          <Slider label="Overlap / step" min={28} max={76} step={1} value={settings.step}
            onChange={(step) => update({ step })} />
          <Slider label="Diagonal shift" min={-24} max={18} step={1} value={settings.diagonal}
            onChange={(diagonal) => update({ diagonal })} />
          <Slider label="Vertical stretch" min={0.9} max={1.7} step={0.01} value={settings.stretch}
            onChange={(stretch) => update({ stretch })} format={(v) => v.toFixed(2)} />
          <Slider label="Horizontal squeeze" min={0.72} max={1.15} step={0.01} value={settings.squeeze}
            onChange={(squeeze) => update({ squeeze })} format={(v) => v.toFixed(2)} />
          <Slider label="Backbone length" min={70} max={360} step={2} value={settings.stemLength}
            onChange={(stemLength) => update({ stemLength })} />
          <Slider label="Backbone stagger" min={0} max={70} step={1} value={settings.stemStagger}
            onChange={(stemStagger) => update({ stemStagger })} />

          <label className="check-row">
            <input type="checkbox" checked={settings.headBar}
              onChange={(event) => update({ headBar: event.target.checked })} />
            Shared head bar
          </label>

          <div className="color-grid">
            <label>
              Colour
              <input type="color" value={settings.color}
                onChange={(event) => update({ color: event.target.value })} />
            </label>
            <label>
              Background
              <input type="color" value={settings.background === 'transparent' ? '#ffffff' : settings.background}
                onChange={(event) => update({ background: event.target.value })} />
            </label>
            <button onClick={() => update({ background: 'transparent' })}>Transparent</button>
          </div>

          <h2>Manual nudge</h2>
          <p className="hint">Select a syllable chip above, then move only that syllable.</p>
          <Slider label="Selected X" min={-50} max={50} step={1} value={selectedOffset.x}
            onChange={(x) => updateOffset({ x })} />
          <Slider label="Selected Y" min={-50} max={50} step={1} value={selectedOffset.y}
            onChange={(y) => updateOffset({ y })} />
          <button onClick={() => setOffsets({})}>Reset nudges</button>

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
              <p>{syllables.length} syllable{syllables.length === 1 ? '' : 's'} · {layout.width} × {layout.height}</p>
            </div>
            <div className="button-row">
              <button className="primary" onClick={exportSvg}>Download SVG</button>
              <button onClick={exportPng}>Download PNG</button>
              <button onClick={copyShareLink}>Copy share link</button>
            </div>
          </div>

          <div className="preview-stage">
            <svg
              ref={svgRef}
              className="kutakshar-svg"
              viewBox={layout.viewBox}
              role="img"
              aria-label={`Kutakshar for ${input}`}
            >
              {settings.background !== 'transparent' && (
                <rect x="0" y="0" width={layout.width} height={layout.height} fill={settings.background} />
              )}

              {layout.items.map((item) => (
                <polygon
                  key={`stem-${item.index}`}
                  points={`${item.stemX},${item.stemTop} ${item.stemX + 5.5},${item.stemTop} ${item.stemX + 5.5},${item.stemBottom - 10} ${item.stemX + 2.75},${item.stemBottom} ${item.stemX},${item.stemBottom - 10}`}
                  fill={settings.color}
                />
              ))}

              {layout.headBar && (
                <polygon
                  points={`${layout.headBar.x1},${layout.headBar.y + 3} ${layout.headBar.x1 + 14},${layout.headBar.y} ${layout.headBar.x2},${layout.headBar.y} ${layout.headBar.x2},${layout.headBar.y + 7} ${layout.headBar.x1 + 10},${layout.headBar.y + 7}`}
                  fill={settings.color}
                />
              )}

              {layout.items.map((item) => (
                <g key={`glyph-${item.index}`}>
                  {item.index === selected && (
                    <rect
                      data-export-hide="true"
                      x={item.xRight - item.width - 5}
                      y={item.baseline - 108 * settings.stretch}
                      width={item.width + 10}
                      height={122 * settings.stretch}
                      fill="none"
                      stroke="#d97706"
                      strokeWidth="1.5"
                      strokeDasharray="5 5"
                    />
                  )}
                  <text
                    x="0"
                    y="0"
                    textAnchor="end"
                    fontSize={FONT_SIZE}
                    fill={settings.color}
                    transform={`translate(${item.xRight} ${item.baseline}) scale(${settings.squeeze} ${settings.stretch})`}
                  >
                    {item.syllable.devanagari}
                  </text>
                </g>
              ))}
            </svg>
          </div>

          {status && <p className="status">{status}</p>}
          <p className="footnote">
            V1 composition engine: syllable parser + vertical overlap + backbone extensions + manual nudges.
            Glyphs use Nithya Ranjana DU under the SIL Open Font License 1.1.
          </p>
        </section>
      </section>
    </main>
  );
}

function Slider({
  label,
  min,
  max,
  step,
  value,
  onChange,
  format = (v: number) => String(Math.round(v)),
}: {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
  format?: (value: number) => string;
}) {
  return (
    <label className="slider-row">
      <span>{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <output>{format(value)}</output>
    </label>
  );
}
