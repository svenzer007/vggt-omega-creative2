import { Send } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { wait } from './narration';
import './inside-vggt.css';

type AttMode = 'frame' | 'global' | 'register';
type TokType = 'img' | 'cam' | 'reg';
interface Tok { id: number; frame: number; type: TokType; x: number; y: number }

const FRAME_X = [40, 295, 550];
const TOKENS_PER_FRAME = 672 + 1 + 16; // 32×21 image tokens at 512×336 with 16-px patches, + camera + registers
const REGISTERS = 16;

function buildTokens(): Tok[] {
  const out: Tok[] = [];
  FRAME_X.forEach((fx, f) => {
    for (let r = 0; r < 2; r += 1) for (let c = 0; c < 3; c += 1) out.push({ id: out.length, frame: f, type: 'img', x: fx + 40 + c * 55, y: 95 + r * 48 });
    out.push({ id: out.length, frame: f, type: 'cam', x: fx + 40, y: 203 });
    for (let k = 0; k < 4; k += 1) out.push({ id: out.length, frame: f, type: 'reg', x: fx + 32 + k * 40, y: 268 });
  });
  return out;
}

const TOKENS = buildTokens();

interface Link { a: Tok; b: Tok; kind: 'local' | 'global' | 'reg' }

function fmt(x: number): string {
  if (x >= 1e9) return `${(x / 1e9).toFixed(2)} B`;
  if (x >= 1e6) return `${(x / 1e6).toFixed(1)} M`;
  if (x >= 1e3) return `${(x / 1e3).toFixed(1)} K`;
  return String(x);
}

export function AttentionExplorer() {
  const tokens = TOKENS;
  const [mode, setMode] = useState<AttMode>('frame');
  const [srcId, setSrcId] = useState(0);
  const [trace, setTrace] = useState<{ links: Link[]; lit: number[]; text: string } | null>(null);
  const [frames, setFrames] = useState(10);
  const ctrlRef = useRef<AbortController | null>(null);
  useEffect(() => () => ctrlRef.current?.abort(), []);

  const src = tokens[srcId];

  const targets = (s: Tok, m: AttMode): Tok[] | null => {
    if (m === 'frame') return tokens.filter((t) => t.frame === s.frame && t !== s);
    if (m === 'global') return tokens.filter((t) => t !== s);
    if (s.type !== 'reg') return null;
    return tokens.filter((t) => t.type === 'reg' && t !== s);
  };

  const tg = targets(src, mode);
  const kind: Link['kind'] = mode === 'frame' ? 'local' : mode === 'global' ? 'global' : 'reg';
  const links: Link[] = trace ? trace.links : (tg ?? []).map((b) => ({ a: src, b, kind }));
  const lit = new Set<number>(trace ? trace.lit : [src.id, ...(tg ?? []).map((t) => t.id)]);

  const message = trace ? trace.text : {
    frame: `Frame attention: the selected token attends only to the ${tg?.length ?? 0} other tokens in frame ${src.frame + 1}. No information crosses between frames here.`,
    global: `Global attention: the selected token attends to all ${tg?.length ?? 0} other tokens across all three frames. Powerful, but the number of pairs grows quadratically with the number of frames.`,
    register: tg
      ? `Register attention: this register exchanges information with the ${tg.length} other registers across all frames. Image and camera tokens are not included.`
      : `In a register layer, ${src.type === 'img' ? 'image' : 'camera'} tokens do not attend across frames. They receive the registers’ cross-frame summary in the next frame-attention layer. Click a violet register to see the exchange.`,
  }[mode];

  const pickMode = (m: AttMode) => {
    ctrlRef.current?.abort();
    setTrace(null);
    setMode(m);
    if (m === 'register' && src.type !== 'reg') {
      const reg = tokens.find((t) => t.type === 'reg' && t.frame === src.frame);
      if (reg) setSrcId(reg.id);
    }
  };

  const runTrace = async () => {
    ctrlRef.current?.abort();
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    const img1 = tokens.find((t) => t.frame === 0 && t.type === 'img')!;
    const img3 = tokens.filter((t) => t.frame === 2 && t.type === 'img')[2];
    const r1 = tokens.filter((t) => t.frame === 0 && t.type === 'reg');
    const r3 = tokens.filter((t) => t.frame === 2 && t.type === 'reg');
    const rAll = tokens.filter((t) => t.type === 'reg');
    const steps = [
      { links: r1.map((b) => ({ a: img1, b, kind: 'local' as const })), lit: [img1, ...r1].map((t) => t.id),
        text: 'Step 1 of 3 · Frame attention in frame 1: the image token writes its information into frame 1’s registers.' },
      { links: r1.flatMap((a) => r3.map((b) => ({ a, b, kind: 'reg' as const }))), lit: rAll.map((t) => t.id),
        text: 'Step 2 of 3 · Register attention: frame 1’s registers exchange information with every other frame’s registers. Only 16 tokens per frame take part.' },
      { links: r3.map((a) => ({ a, b: img3, kind: 'local' as const })), lit: [...r3, img3].map((t) => t.id),
        text: 'Step 3 of 3 · Frame attention in frame 3: frame 3’s image tokens read the registers. The message has arrived without any image-to-image global attention.' },
    ];
    for (const s of steps) {
      if (ctrl.signal.aborted) return;
      setTrace(s);
      await wait(2800, ctrl.signal);
    }
  };

  const seq = frames * TOKENS_PER_FRAME;
  const regSeq = frames * REGISTERS;

  return (
    <div className="ivo-att-grid">
      <div className="research-figure ivo-att-card">
        <div className="ivo-toolbar ivo-toolbar-tight">
          <div className="ivo-seg" role="group" aria-label="Attention type">
            {(['frame', 'global', 'register'] as const).map((m) => (
              <button key={m} type="button" className={mode === m && !trace ? 'is-on' : ''} aria-pressed={mode === m} onClick={() => pickMode(m)}>
                {{ frame: 'Frame attention', global: 'Global attention', register: 'Register attention' }[m]}
              </button>
            ))}
          </div>
          <button type="button" className="ivo-ghost-btn" onClick={runTrace}>
            <Send size={14} aria-hidden="true" /> Trace a message: frame 1 → frame 3
          </button>
        </div>
        <svg className="ivo-att-svg" viewBox="0 0 780 320" role="group" aria-label="Attention explorer with three frames">
          {FRAME_X.map((fx, f) => (
            <g key={fx}>
              <rect x={fx} y="20" width="190" height="280" rx="14" className="ivo-frame-box" />
              <text className="ivo-t1" x={fx + 95} y="46" textAnchor="middle">{`Frame ${f + 1}${f === 0 ? ' (ref)' : ''}`}</text>
              <text className="ivo-t3" x={fx + 14} y="70">image tokens</text>
              <text className="ivo-t3" x={fx + 14} y="180">camera token</text>
              <text className="ivo-t3" x={fx + 14} y="242">registers (4 of 16 shown)</text>
            </g>
          ))}
          <g>
            {links.map(({ a, b, kind: k }) => {
              const dx = (b.x - a.x) * 0.5;
              return <path key={`${a.id}-${b.id}`} className={`ivo-att-line k-${k}`} d={`M${a.x},${a.y} C${a.x + dx},${a.y - 30} ${b.x - dx},${b.y - 30} ${b.x},${b.y}`} />;
            })}
          </g>
          {tokens.map((t) => {
            const cls = `ivo-tok${lit.has(t.id) ? '' : ' is-dim'}${!trace && t.id === srcId ? ' is-src' : ''}`;
            const choose = () => { ctrlRef.current?.abort(); setTrace(null); setSrcId(t.id); };
            const label = `${{ img: 'Image token', cam: 'Camera token', reg: 'Register' }[t.type]} in frame ${t.frame + 1}`;
            return (
              <g key={t.id} className={cls} role="button" tabIndex={0} aria-label={label} onClick={choose}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(); } }}>
                {t.type === 'img' && <rect x={t.x - 16} y={t.y - 16} width="32" height="32" rx="6" className="ivo-fill-blue" />}
                {t.type === 'cam' && <circle cx={t.x} cy={t.y} r="14" className="ivo-fill-teal" />}
                {t.type === 'reg' && <rect x={t.x - 12} y={t.y - 12} width="24" height="24" rx="5" className="ivo-fill-violet" />}
              </g>
            );
          })}
        </svg>
        <p className="ivo-caption" aria-live="polite">{message}</p>
      </div>

      <div className="ivo-cost">
        <h3>Cost of one cross-frame layer</h3>
        <p>Token counts follow the paper’s setup: 512×336 input and 16-px patches give 32×21 = 672 image tokens, plus 1 camera token and 16 registers per frame. Pair counts are <strong>our own arithmetic</strong> from those numbers.</p>
        <label className="ivo-range">
          <span>Number of frames N = <strong>{frames}</strong></span>
          <input type="range" min={2} max={200} value={frames} onChange={(e) => setFrames(Number(e.target.value))} />
        </label>
        <dl>
          <div><dt>Tokens per frame</dt><dd>{TOKENS_PER_FRAME}</dd></div>
          <div><dt>Global · sequence length</dt><dd>{seq.toLocaleString()}</dd></div>
          <div><dt>Global · token pairs</dt><dd>{fmt(seq * seq)}</dd></div>
          <div><dt>Register · sequence length</dt><dd>{regSeq.toLocaleString()}</dd></div>
          <div><dt>Register · token pairs</dt><dd>{fmt(regSeq * regSeq)}</dd></div>
          <div><dt>Register ÷ global pairs</dt><dd>{((regSeq * regSeq) / (seq * seq) * 100).toFixed(3)} %</dd></div>
        </dl>
        <div className="ivo-note">
          <b>Measured in the paper</b> Register layers give a <strong>20–25% inference speedup</strong>. A register-only variant runs 1000 frames in <strong>11.7 s vs 240.2 s</strong>, but with lower accuracy, which is why only 25% of the layers are swapped. Attention isn’t the only cost: the MLP layers still run on every token.
        </div>
      </div>
    </div>
  );
}
