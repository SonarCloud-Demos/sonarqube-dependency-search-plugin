import React from 'react';
import { V } from './echoes';

// ── Shared styles ───────────────────────────────────────────────────────────

export const thBase: React.CSSProperties = {
  textAlign: 'left', padding: '8px 12px', background: V.headerBg,
  borderBottom: `1px solid ${V.border}`, fontSize: '12px', fontWeight: 600,
  color: V.subtle, verticalAlign: 'top',
};

export const tdStyle: React.CSSProperties = {
  padding: '7px 12px', borderBottom: `1px solid ${V.border}`, fontSize: '13px', verticalAlign: 'top',
};

export const sortBtn: React.CSSProperties = {
  cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap', display: 'inline-block',
  background: 'none', border: 'none', padding: 0, fontFamily: 'inherit',
  fontSize: '12px', fontWeight: 600, color: 'inherit', textAlign: 'left',
};

export const colInput: React.CSSProperties = {
  marginTop: '4px', padding: '3px 8px', fontSize: '12px', border: `1px solid ${V.borderBold}`,
  borderRadius: V.radiusSmall, outline: 'none', width: '100%', maxWidth: '170px',
  display: 'block', fontWeight: 400, color: V.text, background: V.surface, boxSizing: 'border-box', font: 'inherit',
};

// ── Shared helpers ──────────────────────────────────────────────────────────

/** Every column needs a visible sort affordance, not just the active one — a plain
 * label with no icon at all doesn't read as clickable, which is exactly what made
 * sorting easy to miss on every column except whichever one happened to be active. */
export function sortArrow(field: string, sortBy: string, sortDir: 'asc' | 'desc'): React.ReactNode {
  if (sortBy !== field) return <span style={{ opacity: 0.4 }}> ⇅</span>;
  return sortDir === 'asc' ? ' ↑' : ' ↓';
}

// ── Shared components ───────────────────────────────────────────────────────

export function Badge({ label, color }: Readonly<{ label: string; color: string }>) {
  return (
    <span style={{ background: color, color: '#fff', borderRadius: V.radiusSmall, padding: '1px 6px', fontSize: '11px', fontWeight: 600, letterSpacing: '0.4px', whiteSpace: 'nowrap' }}>
      {label}
    </span>
  );
}

export function TableLink({ href, children }: Readonly<{ href: string; children: React.ReactNode }>) {
  function handleActive(e: React.MouseEvent<HTMLAnchorElement> | React.FocusEvent<HTMLAnchorElement>) {
    (e.currentTarget as HTMLAnchorElement).style.textDecoration = 'underline';
  }
  function handleInactive(e: React.MouseEvent<HTMLAnchorElement> | React.FocusEvent<HTMLAnchorElement>) {
    (e.currentTarget as HTMLAnchorElement).style.textDecoration = 'none';
  }
  return (
    <a href={href} style={{ color: V.link, textDecoration: 'none' }}
      onMouseOver={handleActive} onFocus={handleActive}
      onMouseOut={handleInactive} onBlur={handleInactive}>
      {children}
    </a>
  );
}
