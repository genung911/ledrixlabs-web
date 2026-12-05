'use client';

// The hub's kit — the Ledrix Home light look the phone uses (mockup UiMdQaEo3pEZVJE2rHMdxB): warm paper ground, white
// cards, copper as the one accent, slate for repairs, orange for upkeep that's due, and RED ONLY FOR SENSOR ALERTS.
import type { CSSProperties, ReactNode } from 'react';

export const K = {
  bg: '#F2F0EB', card: '#FFFFFF', ink: '#2B2C2F', dim: '#67645E', faint: '#9A968E', line: '#E4E0D8', soft: '#F4F2EE', chip: '#ECE9E3',
  copper: '#A85A26', copperSoft: '#F5E6DA', slate: '#45607F', slateSoft: '#E8EDF3',
  red: '#B4232A', redSoft: '#FBE9EA', due: '#B85C00', dueText: '#8A4500', dueSoft: '#FBEBD9', green: '#2E7A4E', greenSoft: '#E3F1E8',
};

export const card: CSSProperties = { background: K.card, borderRadius: 16, minWidth: 0 };
export const h1: CSSProperties = { margin: 0, fontSize: 32, fontWeight: 600, letterSpacing: '-0.02em', lineHeight: 1.1 };
export const h2: CSSProperties = { margin: 0, fontSize: 20, fontWeight: 600 };
export const small: CSSProperties = { fontSize: 13, color: K.dim, lineHeight: 1.4 };
export const link: CSSProperties = { color: K.copper, fontWeight: 600, textDecoration: 'none', background: 'none', border: 0, padding: 0, font: 'inherit', cursor: 'pointer' };

export function btn(kind: 'dark' | 'plain' = 'plain', on = true): CSSProperties {
  return {
    minHeight: 44, padding: '0 18px', borderRadius: 22, font: 'inherit', fontWeight: 600, cursor: on ? 'pointer' : 'default', opacity: on ? 1 : 0.5,
    border: kind === 'dark' ? 0 : `1px solid ${K.line}`, background: kind === 'dark' ? K.ink : K.card, color: kind === 'dark' ? '#fff' : K.ink,
  };
}
export function chip(on: boolean): CSSProperties {
  return { minHeight: 38, padding: '0 14px', borderRadius: 19, font: 'inherit', fontSize: 14, cursor: 'pointer', border: `1px solid ${on ? K.ink : K.line}`, background: on ? K.ink : K.card, color: on ? '#fff' : K.ink };
}

export function PageHead({ title, sub, right }: { title: string; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: 12 }}>
      <h1 style={h1}>{title}</h1>
      {sub && <span style={{ fontSize: 14, color: K.dim }}>{sub}</span>}
      <span style={{ flexGrow: 1 }} />
      {right}
    </div>
  );
}

/** A list inside one white card; rows divided by fine lines. */
export function List({ children, label }: { children: ReactNode; label?: string }) {
  return <div role={label ? 'list' : undefined} aria-label={label} style={{ ...card, overflow: 'hidden' }}>{children}</div>;
}
export function Row({ first, children, onClick, selected }: { first?: boolean; children: ReactNode; onClick?: () => void; selected?: boolean }) {
  const s: CSSProperties = {
    width: '100%', minHeight: 60, padding: '10px 16px', display: 'flex', alignItems: 'center', gap: 14, boxSizing: 'border-box',
    borderTop: first ? 0 : `1px solid ${K.line}`, background: selected ? K.soft : K.card, color: K.ink, textAlign: 'left',
  };
  return onClick
    ? <button type="button" onClick={onClick} style={{ ...s, border: 0, borderTop: s.borderTop, font: 'inherit', cursor: 'pointer' }}>{children}</button>
    : <div role="listitem" style={s}>{children}</div>;
}
export function Two({ title, line }: { title: ReactNode; line?: ReactNode }) {
  return (
    <span style={{ flexGrow: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
      <span style={{ fontWeight: 600 }}>{title}</span>
      {line && <span style={{ fontSize: 13, color: K.dim }}>{line}</span>}
    </span>
  );
}
export const Dot = ({ c }: { c: string }) => <span aria-hidden style={{ width: 10, height: 10, borderRadius: 5, background: c, flexShrink: 0 }} />;

/** What isn't here yet, said plainly, with where to get it. */
export function Empty({ children }: { children: ReactNode }) {
  return <div style={{ ...card, padding: 18, ...small, fontSize: 14 }}>{children}</div>;
}

/** The phone-only parts of Ledrix Home (the walk, photos, live sensor charts). */
export function OnYourPhone({ text }: { text: string }) {
  return (
    <div style={{ padding: 12, borderRadius: 12, background: K.copperSoft, display: 'flex', alignItems: 'center', gap: 10 }}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={K.copper} strokeWidth="1.75" strokeLinejoin="round" aria-hidden><rect x="6" y="2.5" width="12" height="19" rx="2.5" /><path d="M10.5 18.5h3" /></svg>
      <span style={{ flexGrow: 1, fontSize: 13, lineHeight: 1.4 }}>{text}</span>
    </div>
  );
}

export function Toast({ text, undo }: { text: string; undo?: () => void }) {
  return (
    <div role="status" style={{ position: 'fixed', left: '50%', bottom: 'calc(24px + env(safe-area-inset-bottom, 0px))', transform: 'translateX(-50%)', background: K.ink, color: '#fff', borderRadius: 14, padding: '12px 18px', display: 'flex', gap: 16, alignItems: 'center', fontWeight: 600, zIndex: 50, boxShadow: '0 8px 30px rgba(0,0,0,.18)' }}>
      {text}{undo && <button type="button" onClick={undo} style={{ ...link, color: '#F2C9A8' }}>Undo</button>}
    </div>
  );
}
