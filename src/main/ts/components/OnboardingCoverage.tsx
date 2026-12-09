import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CoverageCategory, ProjectCoverage, computePortfolioCoverage } from '../api/onboardingCoverage';
import { fetchPortfolioLeafCount } from '../api/scopeResolver';
import { Card, FONT, PageButton, PrimaryButton, V, inputStyle } from './shared/echoes';

/*
 * Look & feel mirrors the native portfolio dashboard (libs/feature-dashboards in sonarqube-webapp):
 * Card header/body, 180px donut with hover emphasis + tooltip, horizontal swatch legend, and a
 * "Project breakdown" table with filter + pagination. Echoes components aren't exposed to plugins,
 * so everything is styled with the `--echoes-*` CSS variables the host page defines (they follow
 * light/dark theme); the hex fallbacks are the light-theme values.
 */

type PieCategory = Exclude<CoverageCategory, 'error'>;

const SLICES: Array<{ key: PieCategory; label: string; color: string }> = [
  { key: 'main', label: 'Dependencies on main branch', color: 'var(--echoes-color-charts-categorical-3, #0f9383)' },
  { key: 'other', label: 'Dependencies on another branch or PR only', color: 'var(--echoes-color-charts-severity-medium, #ce7536)' },
  { key: 'none', label: 'No dependency inventoried', color: 'var(--echoes-color-charts-placeholder-default, #637192)' },
];

const SIZE = 180;
const RADIUS = 90;
const INNER_RADIUS = 45;
const HOVER_EXPANSION = 5;
const TABLE_PAGE_SIZE = 50;

function arcPath(start: number, end: number, outer: number): string {
  const pt = (angle: number, r: number) => [SIZE / 2 + r * Math.sin(angle), SIZE / 2 - r * Math.cos(angle)];
  const [x1, y1] = pt(start, outer);
  const [x2, y2] = pt(end, outer);
  const [x3, y3] = pt(end, INNER_RADIUS);
  const [x4, y4] = pt(start, INNER_RADIUS);
  const large = end - start > Math.PI ? 1 : 0;
  return `M ${x1} ${y1} A ${outer} ${outer} 0 ${large} 1 ${x2} ${y2} L ${x3} ${y3} A ${INNER_RADIUS} ${INNER_RADIUS} 0 ${large} 0 ${x4} ${y4} Z`;
}

function percent(n: number, total: number): string {
  return total === 0 ? '0%' : `${Math.round((n / total) * 1000) / 10}%`;
}

interface TooltipState { key: PieCategory; x: number; y: number }

function Donut({ counts, selected, hovered, onHover, onSelect }: Readonly<{
  counts: Record<PieCategory, number>;
  selected: PieCategory | null;
  hovered: PieCategory | null;
  onHover: (c: PieCategory | null) => void;
  onSelect: (c: PieCategory) => void;
}>) {
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const total = SLICES.reduce((n, s) => n + counts[s.key], 0);
  if (total === 0) return null;
  const nonEmpty = SLICES.filter((s) => counts[s.key] > 0);
  const ariaLabel = 'Onboarding coverage: ' + SLICES.map((s) => s.label + ' ' + counts[s.key]).join(', ');
  let angle = 0; // 0 = 12 o'clock, clockwise
  const activeKey = hovered ?? selected;

  return (
    <div style={{ position: 'relative', width: SIZE, height: SIZE }}>
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={ariaLabel} style={{ overflow: 'visible' }}>
        {nonEmpty.map((s) => {
          const sweep = (counts[s.key] / total) * Math.PI * 2;
          const start = angle;
          // a full 360° arc degenerates, so a single slice is drawn just under it
          const end = nonEmpty.length === 1 ? start + Math.PI * 2 - 0.0001 : start + sweep;
          angle += sweep;
          const isActive = activeKey === s.key;
          return (
            <path
              key={s.key}
              d={arcPath(start, end, isActive ? RADIUS + HOVER_EXPANSION : RADIUS)}
              fill={s.color}
              stroke={V.surface}
              strokeWidth={1.5}
              tabIndex={0}
              role="button"
              aria-label={`${s.label}: ${counts[s.key]} (${percent(counts[s.key], total)})`}
              aria-pressed={selected === s.key}
              style={{
                cursor: 'pointer',
                outline: 'none',
                opacity: activeKey && !isActive ? 0.6 : 1,
                filter: isActive ? 'drop-shadow(0px 2px 3px rgba(0, 0, 0, 0.3))' : undefined,
                transition: 'opacity 120ms',
              }}
              onMouseEnter={(e) => { onHover(s.key); setTooltip({ key: s.key, x: e.clientX, y: e.clientY }); }}
              onMouseMove={(e) => setTooltip({ key: s.key, x: e.clientX, y: e.clientY })}
              onMouseLeave={() => { onHover(null); setTooltip(null); }}
              onFocus={() => onHover(s.key)}
              onBlur={() => onHover(null)}
              onClick={() => onSelect(s.key)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(s.key); } }}
            />
          );
        })}
      </svg>
      {tooltip && (
        <div
          role="tooltip"
          style={{
            position: 'fixed', left: tooltip.x + 10, top: tooltip.y + 10, zIndex: 1000, pointerEvents: 'none',
            background: 'var(--echoes-color-surface-inverse-default, #2a2f40)', color: 'var(--echoes-color-text-inverse, #fff)',
            padding: '6px 10px', borderRadius: V.radiusSmall, fontSize: '12px', lineHeight: 1.4, maxWidth: 260,
          }}
        >
          <div>{SLICES.find((s) => s.key === tooltip.key)?.label}</div>
          <div><strong>{counts[tooltip.key].toLocaleString()}</strong> · {percent(counts[tooltip.key], total)}</div>
        </div>
      )}
    </div>
  );
}

function Legend({ counts, selected, hovered, onHover, onSelect }: Readonly<{
  counts: Record<PieCategory, number>;
  selected: PieCategory | null;
  hovered: PieCategory | null;
  onHover: (c: PieCategory | null) => void;
  onSelect: (c: PieCategory) => void;
}>) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
      {SLICES.map((s) => {
        const highlighted = selected === s.key || hovered === s.key;
        return (
          <button
            key={s.key}
            onClick={() => onSelect(s.key)}
            onMouseEnter={() => onHover(s.key)}
            onMouseLeave={() => onHover(null)}
            aria-pressed={selected === s.key}
            style={{
              display: 'flex', alignItems: 'center', gap: '8px', background: 'none', border: 'none', padding: '2px 0',
              cursor: 'pointer', textAlign: 'left', font: FONT, fontSize: '14px',
              color: highlighted ? V.text : V.subtle, fontWeight: highlighted ? 600 : 400,
            }}
          >
            <span aria-hidden="true" style={{ width: 12, height: 12, borderRadius: 2, background: s.color, flexShrink: 0 }} />
            <span>{s.label}</span>
            <span style={{ color: V.text, fontWeight: 600 }}>{counts[s.key].toLocaleString()}</span>
          </button>
        );
      })}
    </div>
  );
}

type SortField = 'projectKey' | 'projectName' | 'foundOn';

function sortIndicator(active: boolean, dir: 'asc' | 'desc'): { arrow: string; ariaSort: 'none' | 'ascending' | 'descending' } {
  if (!active) return { arrow: '', ariaSort: 'none' };
  return dir === 'asc' ? { arrow: ' ▲', ariaSort: 'ascending' } : { arrow: ' ▼', ariaSort: 'descending' };
}

function ProjectBreakdown({ rows, showFoundOn, label }: Readonly<{ rows: ProjectCoverage[]; showFoundOn: boolean; label: string }>) {
  const [filters, setFilters] = useState<Record<SortField, string>>({ projectKey: '', projectName: '', foundOn: '' });
  const [sortBy, setSortBy] = useState<SortField>('projectName');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => { setPage(1); }, [filters, sortBy, sortDir, rows.length]);

  const filtered = useMemo(() => {
    const q = (Object.keys(filters) as SortField[]).map((f) => [f, filters[f].trim().toLowerCase()] as const).filter(([, v]) => v !== '');
    const base = rows.filter((r) => q.every(([f, v]) => (r[f] ?? '').toLowerCase().includes(v)));
    const sorted = [...base].sort((a, b) => (a[sortBy] ?? '').localeCompare(b[sortBy] ?? '', undefined, { numeric: true, sensitivity: 'base' }));
    return sortDir === 'asc' ? sorted : sorted.reverse();
  }, [rows, filters, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / TABLE_PAGE_SIZE));
  const visible = filtered.slice((page - 1) * TABLE_PAGE_SIZE, page * TABLE_PAGE_SIZE);
  // Fixed proportions, capped overall width: columns stay readable on wide screens instead of
  // being pushed to opposite edges of the card.
  const cols = showFoundOn ? 'minmax(0, 4fr) minmax(0, 4fr) minmax(0, 3fr)' : 'minmax(0, 1fr) minmax(0, 1fr)';
  const cell: React.CSSProperties = { padding: '8px 16px 8px 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 };
  const columns: Array<{ field: SortField; text: string }> = [
    { field: 'projectKey', text: 'Project key' },
    { field: 'projectName', text: 'Project name' },
    ...(showFoundOn ? [{ field: 'foundOn' as SortField, text: 'Found on' }] : []),
  ];

  function toggleSort(field: SortField) {
    if (sortBy === field) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortBy(field); setSortDir('asc'); }
  }

  return (
    <Card
      title="Project breakdown"
      collapsible={{ collapsed, onToggle: () => setCollapsed((c) => !c) }}
      description={<>{label} · {filtered.length.toLocaleString()} project{filtered.length === 1 ? '' : 's'}</>}
    >
      <style>{`.dependencysearch-row:hover { background: ${V.rowHover}; }`}</style>
      <div role="table" aria-label="Project breakdown" style={{ fontSize: '14px', maxWidth: 1100 }}>
        <div role="row" style={{ display: 'grid', gridTemplateColumns: cols, borderBottom: `1px solid ${V.border}` }}>
          {columns.map(({ field, text }) => {
            const { arrow, ariaSort } = sortIndicator(sortBy === field, sortDir);
            return (
              <div role="columnheader" key={field} aria-sort={ariaSort} style={{ ...cell, paddingBottom: 8 }}>
                <button
                  onClick={() => toggleSort(field)}
                  style={{ display: 'block', width: '100%', padding: 0, marginBottom: 6, background: 'none', border: 'none', textAlign: 'left', cursor: 'pointer', font: FONT, fontSize: '12px', fontWeight: 600, color: sortBy === field ? V.text : V.subtle }}
                >
                  {text}{arrow}
                </button>
                <input
                  type="search"
                  value={filters[field]}
                  onChange={(e) => setFilters((f) => ({ ...f, [field]: e.target.value }))}
                  placeholder="Filter"
                  aria-label={`Filter by ${text.toLowerCase()}`}
                  style={{ ...inputStyle, width: '100%', padding: '4px 8px', fontSize: '13px' }}
                />
              </div>
            );
          })}
        </div>
        {filtered.length === 0 ? (
          <div style={{ padding: '16px 0', color: V.subtle }}>No projects.</div>
        ) : visible.map((p) => {
          const href = `/dashboard?id=${encodeURIComponent(p.projectKey)}`;
          const link: React.CSSProperties = { color: V.link, textDecoration: 'none' };
          return (
            <div
              role="row"
              key={p.projectKey}
              className="dependencysearch-row"
              style={{ display: 'grid', gridTemplateColumns: cols, borderBottom: `1px solid ${V.border}` }}
            >
              <div role="cell" style={cell} title={p.projectKey}><a href={href} target="_blank" rel="noreferrer" style={link}>{p.projectKey}</a></div>
              <div role="cell" style={cell} title={p.projectName}><a href={href} target="_blank" rel="noreferrer" style={link}>{p.projectName}</a></div>
              {showFoundOn && <div role="cell" style={{ ...cell, color: V.subtle }} title={p.foundOn}>{p.foundOn}</div>}
            </div>
          );
        })}
      </div>
      {totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: V.space200, marginTop: V.space200 }}>
          <PageButton disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</PageButton>
          <span style={{ color: V.subtle, fontSize: '13px' }}>Page {page} of {totalPages}</span>
          <PageButton disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</PageButton>
        </div>
      )}
    </Card>
  );
}

export function OnboardingCoverage({ portfolioKey, throttleRps }: Readonly<{ portfolioKey: string; throttleRps: number }>) {
  const [projectCount, setProjectCount] = useState<number | null>(null);
  const [started, setStarted] = useState(false);
  const [results, setResults] = useState<ProjectCoverage[]>([]);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<PieCategory | null>(null);
  const [hovered, setHovered] = useState<PieCategory | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const abortRef = useRef({ aborted: false });

  useEffect(() => {
    let cancelled = false;
    fetchPortfolioLeafCount(portfolioKey).then((n) => { if (!cancelled) setProjectCount(n); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [portfolioKey]);

  useEffect(() => () => { abortRef.current.aborted = true; }, []);

  function run() {
    const signal = { aborted: false };
    abortRef.current = signal;
    setStarted(true);
    setResults([]);
    setSelected(null);
    setError(null);
    setProgress(null);
    const buffer: ProjectCoverage[] = [];
    computePortfolioCoverage(portfolioKey, signal, (r, done, total) => {
      buffer.push(r);
      // Batch UI updates: one state write per ~25 projects (and at the end), not per project.
      if (done % 25 === 0 || done === total) setResults([...buffer]);
      setProgress({ done, total });
    })
      .then(() => {
        // An empty portfolio never calls onResult — still say so instead of leaving the card blank.
        if (buffer.length === 0 && !signal.aborted) setProgress({ done: 0, total: 0 });
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }

  const counts: Record<PieCategory, number> = { main: 0, other: 0, none: 0 };
  let failed = 0;
  for (const r of results) {
    if (r.category === 'error') failed++;
    else counts[r.category]++;
  }
  const running = started && !error && progress !== null && progress.done < progress.total;
  const listed = selected ? results.filter((r) => r.category === selected) : [];
  const toggle = (c: PieCategory) => setSelected((cur) => (cur === c ? null : c));

  function renderDescription(): React.ReactNode {
    if (!started) {
      return (
        <>
          Projects of this portfolio with inventoried dependencies on their main branch, only on another branch or pull request, or nowhere.
          {projectCount !== null && (
            <> Needs at least <strong>{projectCount.toLocaleString()}</strong> requests at {throttleRps}/s (about {Math.max(1, Math.ceil(projectCount / throttleRps))}s), more for projects with nothing on their main branch.</>
          )}
        </>
      );
    }
    if (!progress) return undefined;
    return (
      <>
        {progress.done.toLocaleString()} / {progress.total.toLocaleString()} projects checked
        {running && <span style={{ marginLeft: 6, color: V.link }}>loading...</span>}
        {failed > 0 && <span style={{ marginLeft: 8, color: V.danger }}>{failed} could not be checked</span>}
      </>
    );
  }
  const description = renderDescription();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: V.space200, marginBottom: V.space300 }}>
      <Card title="Onboarding coverage" description={description} collapsible={{ collapsed, onToggle: () => setCollapsed((c) => !c) }}>
        {(!started || error) && (
          <PrimaryButton onClick={run}>{error ? 'Retry' : 'Compute coverage'}</PrimaryButton>
        )}
        {error && <div style={{ color: V.danger }}>Failed: {error}</div>}
        {started && results.length > 0 && (
          <div style={{ display: 'flex', gap: '32px', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-start' }}>
            <Donut counts={counts} selected={selected} hovered={hovered} onHover={setHovered} onSelect={toggle} />
            <Legend counts={counts} selected={selected} hovered={hovered} onHover={setHovered} onSelect={toggle} />
          </div>
        )}
      </Card>
      {selected && (
        <ProjectBreakdown
          key={selected}
          rows={listed}
          showFoundOn={selected === 'other'}
          label={SLICES.find((s) => s.key === selected)?.label ?? ''}
        />
      )}
    </div>
  );
}
