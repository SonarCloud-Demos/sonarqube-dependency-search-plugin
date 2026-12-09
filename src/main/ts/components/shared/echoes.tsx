import React from 'react';

/*
 * Look & feel shared with the native SonarQube webapp (Echoes design system). Echoes components
 * aren't exposed to plugins, so everything is styled with the `--echoes-*` CSS variables the
 * host page defines — they follow the light/dark theme. Hex fallbacks are the light-theme values.
 */

export const V = {
  surface: 'var(--echoes-color-surface-default, #fff)',
  border: 'var(--echoes-color-border-weak, #e1e6f3)',
  borderBold: 'var(--echoes-color-border-bold, #c5cddf)',
  text: 'var(--echoes-color-text-default, #3e4357)',
  subtle: 'var(--echoes-color-text-subtle, #637192)',
  link: 'var(--echoes-color-text-accent, #5d6cd0)',
  danger: 'var(--echoes-color-text-danger, #be342a)',
  rowHover: 'var(--echoes-color-background-neutral-subtle-hover, #f4f6fb)',
  headerBg: 'var(--echoes-color-background-neutral-subtle-default, #f8f9fd)',
  accentBg: 'var(--echoes-color-background-accent-default, #5d6cd0)',
  onAccent: 'var(--echoes-color-text-on-accent, #fff)',
  space100: 'var(--echoes-dimension-space-100, 0.5rem)',
  space200: 'var(--echoes-dimension-space-200, 1rem)',
  space300: 'var(--echoes-dimension-space-300, 1.5rem)',
  radius: 'var(--echoes-border-radius-400, 8px)',
  radiusSmall: 'var(--echoes-border-radius-200, 4px)',
};

export const FONT = 'inherit';

export const inputStyle: React.CSSProperties = {
  boxSizing: 'border-box', padding: '6px 10px', font: FONT, fontSize: '14px', color: V.text,
  background: V.surface, border: `1px solid ${V.borderBold}`, borderRadius: V.radiusSmall,
};

export function Card({ title, description, children, collapsible }: Readonly<{
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  collapsible?: { collapsed: boolean; onToggle: () => void };
}>) {
  const collapsed = collapsible?.collapsed ?? false;
  const heading = <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>{title}</h3>;
  return (
    <div style={{ boxSizing: 'border-box', maxWidth: '100%', background: V.surface, border: `1px solid ${V.border}`, borderRadius: V.radius, padding: V.space300, color: V.text, fontSize: '14px' }}>
      {collapsible ? (
        <button
          onClick={collapsible.onToggle}
          aria-expanded={!collapsed}
          style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: 0, background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', font: FONT, color: V.text }}
        >
          <span aria-hidden="true" style={{ display: 'inline-block', width: 12, color: V.subtle, fontSize: '11px' }}>{collapsed ? '▶' : '▼'}</span>
          {heading}
        </button>
      ) : heading}
      {description && <div style={{ marginTop: '4px', marginLeft: collapsible ? 20 : 0, color: V.subtle, fontSize: '13px' }}>{description}</div>}
      {!collapsed && <div style={{ marginTop: V.space200 }}>{children}</div>}
    </div>
  );
}

export function PrimaryButton({ onClick, children }: Readonly<{ onClick: () => void; children: React.ReactNode }>) {
  return (
    <button
      onClick={onClick}
      style={{ padding: '6px 16px', font: FONT, fontSize: '14px', fontWeight: 600, borderRadius: V.radiusSmall, border: 'none', background: V.accentBg, color: V.onAccent, cursor: 'pointer' }}
    >
      {children}
    </button>
  );
}

export function PageButton({ disabled, onClick, children }: Readonly<{ disabled: boolean; onClick: () => void; children: React.ReactNode }>) {
  return (
    <button
      disabled={disabled}
      onClick={onClick}
      style={{ padding: '4px 12px', font: FONT, fontSize: '13px', color: disabled ? V.subtle : V.text, background: V.surface, border: `1px solid ${V.border}`, borderRadius: V.radiusSmall, cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.6 : 1 }}
    >
      {children}
    </button>
  );
}
