import { Pause, Play, Volume2, VolumeX } from 'lucide-react';
import type { KeyboardEvent, ReactNode } from 'react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { NodeId } from './content';
import { DETAILS, FLOW_STEPS, MODEL_SIZES } from './content';
import { clipUrl, playClip, speak, stopAllSpeech, wait } from './narration';
import './inside-vggt.css';

type Mode = 'arch' | 'train' | 'diff';

const MODE_CAPTIONS: Record<Mode, string> = {
  arch: 'Inference path: frames → tokens → backbone → heads → outputs → robot. Click any block.',
  train: 'Training view: amber badges are the four losses (total = 5·L_cam + 1·L_depth + 0.5·L_point + 0.1·L_match). Click the data and self-supervision blocks.',
  diff: 'Violet outlines mark what is new or changed compared with VGGT. Struck-through blocks were removed.',
};

const MIN_STEP_MS = 2400;

export function ArchitectureExplorer() {
  const [mode, setMode] = useState<Mode>('arch');
  const [sizeIdx, setSizeIdx] = useState(2);
  const [selected, setSelected] = useState<NodeId>('intro');
  const [active, setActive] = useState<readonly NodeId[]>([]);
  const [flowing, setFlowing] = useState<readonly string[]>([]);
  const [caption, setCaption] = useState(MODE_CAPTIONS.arch);
  const [stepIdx, setStepIdx] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [voice, setVoice] = useState<'recorded' | 'computer' | null>(null);
  const soundRef = useRef(soundOn);
  const ctrlRef = useRef<AbortController | null>(null);
  const clipRef = useRef<HTMLAudioElement | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  // Keep every label inside its box, whatever font the visitor's browser ends up using:
  // measure each visible label against the nearest enclosing box and squeeze it slightly if it is too wide.
  useLayoutEffect(() => {
    const svg = svgRef.current;
    if (!svg) return undefined;
    let alive = true;
    const fit = () => {
      if (!alive) return;
      svg.querySelectorAll('text').forEach((t) => {
        t.removeAttribute('textLength');
        t.removeAttribute('lengthAdjust');
        if (typeof t.getBBox !== 'function' || !t.getClientRects().length) return;
        let el: Element | null = t.parentElement;
        let box: SVGRectElement | null = null;
        while (el && el !== svg && !box) {
          box = [...el.children].find((c): c is SVGRectElement => c.tagName === 'rect' && Number(c.getAttribute('width')) > 60) ?? null;
          el = el.parentElement;
        }
        if (!box) return;
        try {
          const bx = Number(box.getAttribute('x')); const bw = Number(box.getAttribute('width'));
          const b = t.getBBox();
          const centred = t.getAttribute('text-anchor') === 'middle';
          const avail = centred ? bw - 14 : bx + bw - 7 - b.x;
          if (b.width > avail) {
            t.setAttribute('textLength', String(avail));
            t.setAttribute('lengthAdjust', 'spacingAndGlyphs');
          }
        } catch { /* measuring is best-effort */ }
      });
    };
    fit();
    document.fonts?.ready.then(fit).catch(() => undefined);
    const late = window.setTimeout(fit, 600);
    window.addEventListener('resize', fit);
    return () => { alive = false; window.clearTimeout(late); window.removeEventListener('resize', fit); };
  }, [mode, sizeIdx]);

  // The speaker button mutes/unmutes whatever is playing right now: the recorded clip and the fallback voice.
  useEffect(() => {
    soundRef.current = soundOn;
    if (clipRef.current) clipRef.current.muted = !soundOn;
    if (!soundOn) stopAllSpeech();
  }, [soundOn]);
  useEffect(() => () => { ctrlRef.current?.abort(); stopAllSpeech(); }, []);

  const select = useCallback((id: NodeId) => {
    setSelected(id);
    panelRef.current?.scrollTo?.({ top: 0 });
  }, []);

  const changeMode = (m: Mode) => {
    setMode(m);
    setCaption(MODE_CAPTIONS[m]);
    if (m === 'train') select('data');
    else if (m === 'diff') select('regattn');
    else select('intro');
  };

  const stop = () => {
    ctrlRef.current?.abort();
  };

  const play = async () => {
    if (playing) { stop(); return; }
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    const { signal } = ctrl;
    setPlaying(true);
    setFlowing([]);
    for (let i = 0; i < FLOW_STEPS.length; i += 1) {
      if (signal.aborted) break;
      const step = FLOW_STEPS[i];
      setStepIdx(i);
      setActive(step.nodes);
      setFlowing((prev) => [...prev, ...step.edges]);
      setCaption(`${i + 1} / ${FLOW_STEPS.length} · ${step.caption}`);
      select(step.nodes[0]);
      const minimum = wait(MIN_STEP_MS, signal);
      if (soundRef.current) {
        setVoice('recorded');
        const recorded = await playClip(clipUrl(i), signal, (a) => { a.muted = !soundRef.current; clipRef.current = a; });
        clipRef.current = null;
        if (recorded) setVoice('recorded');
        else if (soundRef.current && !signal.aborted) {
          setVoice('computer');
          await speak(step.narration, signal);
        }
      }
      await minimum;
      if (signal.aborted) break;
    }
    stopAllSpeech();
    setPlaying(false);
    setStepIdx(-1);
    setActive([]);
    window.setTimeout(() => setFlowing([]), 1200);
    if (!signal.aborted) setCaption('Walkthrough finished. Click any block to explore it, or switch views above.');
    else setCaption(MODE_CAPTIONS[mode]);
  };

  const size = MODEL_SIZES[sizeIdx];
  const edge = (id: string, d: string) => (
    <path key={id} className={`ivo-edge${flowing.includes(id) ? ' is-flowing' : ''}`} d={d} markerEnd="url(#ivo-arrow)" />
  );

  const node = (id: NodeId, label: string, children: ReactNode, extra = '') => {
    const onKey = (e: KeyboardEvent<SVGGElement>) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(id); }
    };
    return (
      <g
        className={`ivo-node ${extra}${selected === id ? ' is-selected' : ''}${active.includes(id) ? ' is-active' : ''}`}
        role="button"
        tabIndex={0}
        aria-label={label}
        aria-pressed={selected === id}
        onClick={() => select(id)}
        onKeyDown={onKey}
      >
        {children}
      </g>
    );
  };

  const d = DETAILS[selected];

  return (
    <div className="ivo-explorer">
      <div className="ivo-robot-strip" aria-label="Where this model sits in a robot system">
        <span>Camera frames</span><i>→</i>
        <span className="is-here">VGGT-Ω · this page</span><i>→</i>
        <span>Poses · depth · 3D points</span><i>→</i>
        <span>Localization</span><span>Mapping</span><span>Planning</span><span>Manipulation</span>
      </div>

      <div className="ivo-toolbar">
        <div className="ivo-seg" role="group" aria-label="Diagram view">
          {(['arch', 'train', 'diff'] as const).map((m) => (
            <button key={m} type="button" className={mode === m ? 'is-on' : ''} aria-pressed={mode === m} onClick={() => changeMode(m)}>
              {{ arch: 'Architecture', train: 'Training view', diff: 'What changed vs VGGT' }[m]}
            </button>
          ))}
        </div>
        <label className="ivo-select">
          <span>Model size</span>
          <select value={sizeIdx} onChange={(e) => setSizeIdx(Number(e.target.value))}>
            {MODEL_SIZES.map((s, i) => <option key={s.name} value={i}>{s.name}</option>)}
          </select>
        </label>
        <div className="ivo-play-group">
          <button type="button" className="ivo-play" onClick={play} aria-label={playing ? 'Stop the walkthrough' : 'Play the narrated data flow'}>
            {playing ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
            {playing ? 'Stop' : 'Play the data flow'}
          </button>
          <button
            type="button"
            className="ivo-icon-btn"
            onClick={() => setSoundOn((s) => !s)}
            aria-pressed={soundOn}
            aria-label={soundOn ? 'Mute narration' : 'Turn narration on'}
            title={soundOn ? 'Narration on' : 'Narration off'}
          >
            {soundOn ? <Volume2 size={16} aria-hidden="true" /> : <VolumeX size={16} aria-hidden="true" />}
          </button>
        </div>
      </div>

      <div className="ivo-main">
        <figure className="research-figure ivo-figure">
          <div className="figure-toolbar">
            <span>Interactive architecture</span>
            <span className="figure-status">
              {playing && soundOn && voice ? (voice === 'recorded' ? 'Narration · recorded' : 'Narration · computer voice') : 'Based on the paper'}
            </span>
          </div>
          <svg ref={svgRef} className={`ivo-arch mode-${mode}`} viewBox="10 92 1250 568" role="group" aria-label="VGGT-Omega architecture flowchart">
            <defs>
              <marker id="ivo-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0,0 L10,5 L0,10 z" fill="#56649a" />
              </marker>
              <linearGradient id="ivo-reg-fill" x1="0" x2="1">
                <stop offset="0" stopColor="#9f8cff" stopOpacity=".26" />
                <stop offset="1" stopColor="#9f8cff" stopOpacity=".06" />
              </linearGradient>
            </defs>

            {edge('e1', 'M160,305 L193,305')}
            {edge('e2', 'M345,305 L378,305')}
            {edge('e3', 'M550,305 L583,305')}
            {edge('e4', 'M835,187 L873,187')}
            {edge('e5', 'M835,367 L873,367')}
            {edge('e6', 'M1025,187 L1058,187')}
            {edge('e7', 'M1025,367 L1058,367')}
            {edge('e8', 'M1140,404 L1140,468')}
            {edge('e9', 'M1220,187 C1252,187 1252,505 1222,505')}
            {edge('e10', 'M1140,540 L1140,583')}
            {edge('e11', 'M710,540 L710,583')}
            {edge('e12', 'M835,617 L858,617')}

            {node('input', 'Input frames', <>
              <rect className="ivo-box k-blue" x="20" y="240" width="140" height="130" rx="12" />
              <rect x="44" y="262" width="62" height="42" rx="4" fill="#132238" stroke="#83d8ff" strokeOpacity=".4" />
              <rect x="54" y="270" width="62" height="42" rx="4" fill="#16283f" stroke="#83d8ff" strokeOpacity=".6" />
              <rect x="64" y="278" width="62" height="42" rx="4" fill="#1a2f4a" stroke="#83d8ff" />
              <text className="ivo-t3" x="95" y="303" textAnchor="middle">I₁ = ref</text>
              <text className="ivo-t1" x="90" y="342" textAnchor="middle">Input frames</text>
              <text className="ivo-t2" x="90" y="358" textAnchor="middle">I₁ … I_N (any N)</text>
            </>)}

            {node('patch', 'Patch embedding', <>
              <rect className="ivo-box k-blue" x="195" y="250" width="150" height="110" rx="12" />
              <text className="ivo-t1" x="270" y="282" textAnchor="middle">Patch embed</text>
              <text className="ivo-t2" x="270" y="302" textAnchor="middle">ViT · DINOv3 init</text>
              <text className="ivo-t2" x="270" y="320" textAnchor="middle">16 × 16 px patches</text>
              <text className="ivo-t3" x="270" y="340" textAnchor="middle">→ H′ × W′ image tokens</text>
            </>)}
            <g className="only-diff"><rect className="ivo-badge-diff" x="186" y="368" width="168" height="22" rx="8" /><text className="ivo-t3 ivo-diff-text" x="270" y="383" textAnchor="middle">VGGT used 14-px patches</text></g>

            {node('tokens', 'Per-frame tokens', <>
              <rect className="ivo-box" x="380" y="220" width="170" height="170" rx="12" />
              <text className="ivo-t1" x="465" y="248" textAnchor="middle">Per-frame tokens</text>
              <g transform="translate(398,262)">
                {[0, 17, 34, 51].map((x) => [0, 17].map((y) => <rect key={`${x}-${y}`} x={x} y={y} width="14" height="14" rx="3" className="ivo-fill-blue" />))}
                <circle cx="87" cy="15" r="7" className="ivo-fill-teal" />
                {[104, 119].map((x) => [0, 15].map((y) => <rect key={`r${x}-${y}`} x={x} y={y} width="12" height="12" rx="3" className="ivo-fill-violet" />))}
              </g>
              <text className="ivo-t2" x="398" y="316">■ H′W′ image tokens</text>
              <text className="ivo-t2 ivo-c-teal" x="398" y="333">● 1 camera token</text>
              <text className="ivo-t2 ivo-c-violet" x="398" y="350">■ 16 registers (scene)</text>
              <text className="ivo-t3" x="398" y="372">+ ref / non-ref embedding</text>
            </>)}

            {node('backbone', 'Alternating-attention backbone', <>
              <rect className="ivo-box k-indigo" x="585" y="110" width="250" height="430" rx="14" />
              <text className="ivo-t1" x="710" y="138" textAnchor="middle">Alternating-attention backbone</text>
              <text className="ivo-t3" x="710" y="156" textAnchor="middle">{`${size.name}: L = ${size.blocks} blocks · width ${size.width}`}</text>
              <text className="ivo-t2 hide-diff" x="710" y="252" textAnchor="middle">then one cross-frame layer:</text>
              <text className="ivo-t2" x="710" y="378" textAnchor="middle">↻ repeat × L blocks</text>
              <line x1="605" y1="398" x2="815" y2="398" className="ivo-rule" />
              <text className="ivo-t2" x="710" y="424" textAnchor="middle">Features from 4 layers → heads</text>
              <text className="ivo-t3" x="710" y="442" textAnchor="middle">camera tokens + registers → camera head</text>
              <text className="ivo-t3" x="710" y="458" textAnchor="middle">image tokens → dense head</text>
            </>)}
            {node('frameattn', 'Frame attention', <>
              <rect className="ivo-box" x="605" y="170" width="210" height="62" rx="10" />
              <text className="ivo-t1" x="710" y="196" textAnchor="middle">Frame attention</text>
              <text className="ivo-t2" x="710" y="215" textAnchor="middle">tokens see only their own image</text>
            </>)}
            {node('globalattn', 'Global attention', <>
              <rect className="ivo-box k-indigo" x="605" y="262" width="94" height="92" rx="10" />
              <text className="ivo-t1" x="652" y="290" textAnchor="middle">Global</text>
              <text className="ivo-t2" x="652" y="308" textAnchor="middle">all tokens,</text>
              <text className="ivo-t2" x="652" y="323" textAnchor="middle">all frames</text>
              <text className="ivo-t3" x="652" y="342" textAnchor="middle">75% of layers</text>
            </>)}
            <text className="ivo-t3" x="710" y="312" textAnchor="middle">or</text>
            {node('regattn', 'Register attention (new in VGGT-Omega)', <>
              <rect className="ivo-box k-violet ivo-reg-box" x="721" y="262" width="94" height="92" rx="10" />
              <text className="ivo-t1" x="768" y="290" textAnchor="middle">Register</text>
              <text className="ivo-t2" x="768" y="308" textAnchor="middle">registers only,</text>
              <text className="ivo-t2" x="768" y="323" textAnchor="middle">all frames</text>
              <text className="ivo-t3" x="768" y="342" textAnchor="middle">25% of layers</text>
            </>, 'is-new')}
            <g className="only-diff"><rect x="724" y="236" width="88" height="20" rx="8" className="ivo-fill-violet" /><text className="ivo-new-text" x="768" y="250" textAnchor="middle">NEW IN Ω</text></g>
            <g className="only-train"><rect className="ivo-badge-loss" x="598" y="490" width="224" height="24" rx="8" /><text className="ivo-t3 ivo-loss-text" x="710" y="506" textAnchor="middle">L_match ×0.1 (last attention layer)</text></g>

            {node('camhead', 'Camera head', <>
              <rect className="ivo-box k-teal" x="875" y="150" width="150" height="74" rx="12" />
              <text className="ivo-t1" x="950" y="180" textAnchor="middle">Camera head</text>
              <text className="ivo-t2" x="950" y="198" textAnchor="middle">transformer → MLP</text>
              <text className="ivo-t3" x="950" y="214" textAnchor="middle">single pass</text>
            </>)}
            <g className="only-diff"><rect className="ivo-badge-diff" x="846" y="112" width="208" height="24" rx="8" /><text className="ivo-t3 ivo-diff-text" x="950" y="128" textAnchor="middle">VGGT’s iterative refinement: removed</text></g>

            {node('depthhead', 'Shared dense head', <>
              <rect className="ivo-box k-coral" x="875" y="330" width="150" height="74" rx="12" />
              <text className="ivo-t1" x="950" y="358" textAnchor="middle">Dense head</text>
              <text className="ivo-t2" x="950" y="376" textAnchor="middle">low-res DPT → MLP</text>
              <text className="ivo-t3" x="950" y="392" textAnchor="middle">+ pixel shuffle (×4)</text>
            </>, 'is-new')}
            <g className="only-diff">
              <rect className="ivo-badge-diff" x="852" y="410" width="196" height="36" rx="8" />
              <text className="ivo-t3 ivo-diff-text" x="950" y="425" textAnchor="middle">VGGT: high-res DPT convs</text>
              <text className="ivo-t3 ivo-diff-text" x="950" y="439" textAnchor="middle">→ replaced by MLP + shuffle</text>
            </g>
            <g className="only-diff">
              <rect x="875" y="470" width="150" height="70" rx="12" className="ivo-removed" />
              <text className="ivo-t2 ivo-strike" x="950" y="498" textAnchor="middle">Track head</text>
              <text className="ivo-t2 ivo-strike" x="950" y="516" textAnchor="middle">Point head</text>
              <text className="ivo-t3" x="950" y="532" textAnchor="middle">VGGT heads, removed</text>
            </g>

            {node('camout', 'Camera output, 9 numbers per frame', <>
              <rect className="ivo-box k-teal ivo-out-teal" x="1060" y="150" width="160" height="74" rx="12" />
              <text className="ivo-t1" x="1140" y="178" textAnchor="middle">Camera gᵢ ∈ ℝ⁹</text>
              <text className="ivo-t2" x="1140" y="197" textAnchor="middle">q (4) · t (3) · FoV (2)</text>
              <text className="ivo-t3" x="1140" y="213" textAnchor="middle">rotation · translation · FoV</text>
            </>)}
            <g className="only-train"><rect className="ivo-badge-loss" x="1066" y="122" width="148" height="22" rx="8" /><text className="ivo-t3 ivo-loss-text" x="1140" y="137" textAnchor="middle">L_cam ℓ1 ×5.0</text></g>

            {node('depthout', 'Depth and confidence output', <>
              <rect className="ivo-box k-coral ivo-out-coral" x="1060" y="330" width="160" height="74" rx="12" />
              <text className="ivo-t1" x="1140" y="358" textAnchor="middle">Depth Dᵢ</text>
              <text className="ivo-t2" x="1140" y="376" textAnchor="middle">+ confidence map</text>
              <text className="ivo-t3" x="1140" y="392" textAnchor="middle">one value per pixel</text>
            </>)}
            <g className="only-train"><rect className="ivo-badge-loss" x="1066" y="302" width="148" height="22" rx="8" /><text className="ivo-t3 ivo-loss-text" x="1140" y="317" textAnchor="middle">L_depth ×1.0</text></g>

            {node('pointmap', '3D point map, derived', <>
              <rect className="ivo-box k-quiet ivo-dashed" x="1060" y="470" width="160" height="70" rx="12" />
              <text className="ivo-t1" x="1140" y="497" textAnchor="middle">3D point map</text>
              <text className="ivo-t2" x="1140" y="514" textAnchor="middle">derived, not predicted</text>
              <text className="ivo-t3" x="1140" y="529" textAnchor="middle">unproject(depth, camera)</text>
            </>)}
            <g className="only-train"><rect className="ivo-badge-loss" x="926" y="494" width="126" height="22" rx="8" /><text className="ivo-t3 ivo-loss-text" x="989" y="509" textAnchor="middle">L_point ×0.5</text></g>

            {node('vla', 'Registers as scene features for robot policies', <>
              <rect className="ivo-box k-violet" x="585" y="585" width="250" height="64" rx="12" />
              <text className="ivo-t1" x="710" y="611" textAnchor="middle">Registers as scene features</text>
              <text className="ivo-t2" x="710" y="630" textAnchor="middle">→ robot policy (VLA) · language</text>
            </>)}

            {node('robot', 'Robot system', <>
              <rect className="ivo-box k-green ivo-out-green" x="860" y="585" width="360" height="64" rx="12" />
              <text className="ivo-t1" x="1040" y="611" textAnchor="middle">Robot system</text>
              <text className="ivo-t2" x="1040" y="630" textAnchor="middle">localize · map · plan · manipulate</text>
            </>)}

            <g className="only-train">
              {node('data', 'Training data', <>
                <rect className="ivo-box k-amber" x="20" y="100" width="325" height="100" rx="12" />
                <text className="ivo-t1" x="182" y="128" textAnchor="middle">Training data · 4M sequences</text>
                <text className="ivo-t2" x="182" y="148" textAnchor="middle">≈3M public + internal + 0.8M auto-labelled</text>
                <text className="ivo-t2" x="182" y="165" textAnchor="middle">from ~40M internet videos (≈⅓ dynamic)</text>
                <text className="ivo-t3" x="182" y="184" textAnchor="middle">labels made with SfM: matching + COLMAP BA</text>
              </>)}
              {node('selfsup', 'Self-supervised stage', <>
                <rect className="ivo-box k-amber" x="20" y="440" width="325" height="100" rx="12" />
                <text className="ivo-t1" x="182" y="468" textAnchor="middle">Self-supervised stage</text>
                <text className="ivo-t2" x="182" y="488" textAnchor="middle">EMA teacher ↔ student · 18M unlabeled videos</text>
                <text className="ivo-t2" x="182" y="505" textAnchor="middle">schedule: 160K sup → 50K self-sup → 30K sup</text>
                <text className="ivo-t3" x="182" y="524" textAnchor="middle">heads frozen to prevent collapse</text>
              </>)}
            </g>
            <g className="only-diff">
              <rect x="20" y="440" width="325" height="100" rx="12" className="ivo-removed ivo-removed-violet" />
              <text className="ivo-t1 ivo-diff-text" x="182" y="468" textAnchor="middle">Also new in Ω</text>
              <text className="ivo-t2" x="182" y="488" textAnchor="middle">~30% of VGGT’s training memory</text>
              <text className="ivo-t2" x="182" y="505" textAnchor="middle">15× more supervised data · unlabeled video</text>
              <text className="ivo-t3" x="182" y="524" textAnchor="middle">one dense head + multi-task losses</text>
            </g>
          </svg>
          <div className="ivo-progress" aria-hidden="true">
            {FLOW_STEPS.map((s, i) => <i key={s.caption} className={i === stepIdx ? 'is-now' : i < stepIdx ? 'is-done' : ''} />)}
          </div>
          <p className="ivo-caption" aria-live="polite">{caption}</p>
          <div className="ivo-legend">
            <span><i className="ivo-fill-blue" />image tokens</span>
            <span><i className="ivo-fill-teal" />camera token / camera</span>
            <span><i className="ivo-fill-violet" />registers (scene tokens)</span>
            <span><i className="ivo-fill-coral" />dense depth</span>
            <span><i className="ivo-swatch-dashed" />derived (not predicted)</span>
            <span><i className="ivo-fill-amber" />training</span>
          </div>
        </figure>

        <aside className={`ivo-panel accent-${d.accent}`} ref={panelRef} aria-live="polite">
          <span className="ivo-tag">{d.tag}</span>
          <h3>{d.title}</h3>
          <div className="ivo-panel-body">{d.body}</div>
          {d.formula && <div className="ivo-formula">{d.formula}</div>}
          {d.paper && (
            <div className="ivo-block">
              <b>From the paper</b>
              <ul>{d.paper.map((p) => <li key={p}>{p}</li>)}</ul>
            </div>
          )}
          {d.course && <div className="ivo-block"><b>Course link</b><p>{d.course}</p></div>}
          {d.robot && <div className="ivo-robot"><b>Robot view</b> {d.robot}</div>}
          {d.note && <div className="ivo-note"><b>⚠ Caveat</b> {d.note}</div>}
        </aside>
      </div>
    </div>
  );
}
