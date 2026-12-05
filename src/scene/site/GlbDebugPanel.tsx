import { useEffect, useState } from 'react';
import { getGlbDebugIds, getGlbDebugStates, setGlbDebugState, type GlbDebugState } from './neighboursGlb';

const IDS = [
  'elm-i','elm-ii','elm-iii','elm-iv',
  'hazel-i','hazel-ii','hazel-iii',
  'oak-west','willow-i','willow-ii','willow-iii',
];

function anchorLine(id: string, s: GlbDebugState) {
  return `'${id}': { sx: ${String(s.sx).padStart(2)}, sz: ${String(s.sz).padStart(2)} },`;
}

export default function GlbDebugPanel() {
  const [selected, setSelected] = useState('willow-ii');
  const [states, setStates] = useState<Record<string, GlbDebugState>>({});
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const id = setInterval(() => {
      const ids = getGlbDebugIds();
      if (ids.length > 0) setStates(getGlbDebugStates());
    }, 300);
    return () => clearInterval(id);
  }, []);

  const s = states[selected];

  function patch(p: Partial<GlbDebugState>) {
    setGlbDebugState(selected, p);
    setStates(getGlbDebugStates());
  }

  function copyAll() {
    const lines = IDS.map(id => states[id] ? anchorLine(id, states[id]) : `// ${id}: not loaded`).join('\n');
    navigator.clipboard.writeText(lines);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const style: React.CSSProperties = {
    position: 'fixed', bottom: 16, right: 16, zIndex: 9999,
    background: 'rgba(10,10,16,0.92)', color: '#e8e4dc',
    fontFamily: 'monospace', fontSize: 12,
    padding: '12px 14px', borderRadius: 8,
    boxShadow: '0 4px 24px rgba(0,0,0,0.6)',
    minWidth: 280, userSelect: 'none',
  };

  if (!s) return (
    <div style={style}>
      <div style={{ opacity: 0.5 }}>GLB debug — waiting for load…</div>
    </div>
  );

  return (
    <div style={style}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
        <strong>GLB debug</strong>
        <button onClick={copyAll} style={btnStyle(copied)}>
          {copied ? '✓ copied' : 'copy all'}
        </button>
      </div>

      <select value={selected} onChange={e => setSelected(e.target.value)}
        style={{ width: '100%', marginBottom: 10, background: '#1a1a26', color: '#e8e4dc', border: '1px solid #444', borderRadius: 4, padding: '3px 6px', fontFamily: 'monospace' }}>
        {IDS.map(id => <option key={id} value={id}>{id}</option>)}
      </select>

      <Row label="flip X (sx)">
        <Chip active={s.sx === 1}  onClick={() => patch({ sx:  1 })}>+1</Chip>
        <Chip active={s.sx === -1} onClick={() => patch({ sx: -1 })}>−1</Chip>
      </Row>
      <Row label="flip Z (sz)">
        <Chip active={s.sz === 1}  onClick={() => patch({ sz:  1 })}>+1</Chip>
        <Chip active={s.sz === -1} onClick={() => patch({ sz: -1 })}>−1</Chip>
      </Row>

      <Row label="nudge X (m)">
        <NudgeInput value={s.dx / 1000} onChange={v => patch({ dx: Math.round(v * 1000) })} />
      </Row>
      <Row label="nudge Y (m)">
        <NudgeInput value={s.dy / 1000} onChange={v => patch({ dy: Math.round(v * 1000) })} />
      </Row>
      <Row label="nudge Z (m)">
        <NudgeInput value={s.dz / 1000} onChange={v => patch({ dz: Math.round(v * 1000) })} />
      </Row>

      <div style={{ marginTop: 10, background: '#0d0d18', borderRadius: 4, padding: '6px 8px', fontSize: 11, lineHeight: 1.6 }}>
        <span style={{ color: '#888' }}>// {selected}</span><br />
        <span style={{ color: '#7ec8a0' }}>{anchorLine(selected, s)}</span>
        {(s.dx || s.dy || s.dz) ? <><br /><span style={{ color: '#f0a060' }}>// nudge dx:{s.dx}mm dy:{s.dy}mm dz:{s.dz}mm</span></> : null}
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
      <span style={{ color: '#888', width: 80, flexShrink: 0 }}>{label}</span>
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>{children}</div>
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} style={{
      background: active ? '#3a6ea8' : '#1e1e2e',
      color: active ? '#fff' : '#aaa',
      border: active ? '1px solid #5a9ed8' : '1px solid #333',
      borderRadius: 4, padding: '2px 8px', cursor: 'pointer', fontFamily: 'monospace', fontSize: 11,
    }}>{children}</button>
  );
}

function NudgeInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [local, setLocal] = useState(String(value));
  useEffect(() => setLocal(String(value)), [value]);
  return (
    <div style={{ display: 'flex', gap: 3, alignItems: 'center' }}>
      <button onClick={() => onChange(value - 0.5)} style={nudgeBtnStyle}>−0.5</button>
      <button onClick={() => onChange(value - 0.1)} style={nudgeBtnStyle}>−0.1</button>
      <input value={local} onChange={e => setLocal(e.target.value)}
        onBlur={() => { const n = parseFloat(local); if (!isNaN(n)) onChange(n); }}
        style={{ width: 48, background: '#1a1a26', color: '#e8e4dc', border: '1px solid #444', borderRadius: 4, padding: '1px 4px', textAlign: 'center', fontFamily: 'monospace', fontSize: 11 }} />
      <button onClick={() => onChange(value + 0.1)} style={nudgeBtnStyle}>+0.1</button>
      <button onClick={() => onChange(value + 0.5)} style={nudgeBtnStyle}>+0.5</button>
    </div>
  );
}

const nudgeBtnStyle: React.CSSProperties = {
  background: '#1e1e2e', color: '#aaa', border: '1px solid #333',
  borderRadius: 4, padding: '1px 5px', cursor: 'pointer', fontFamily: 'monospace', fontSize: 11,
};

function btnStyle(active: boolean): React.CSSProperties {
  return {
    background: active ? '#2a5a2a' : '#1e1e2e', color: active ? '#7ec87e' : '#aaa',
    border: `1px solid ${active ? '#4a9a4a' : '#444'}`,
    borderRadius: 4, padding: '2px 8px', cursor: 'pointer', fontFamily: 'monospace', fontSize: 11,
  };
}
