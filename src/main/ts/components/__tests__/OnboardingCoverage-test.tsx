import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { OnboardingCoverage } from '../OnboardingCoverage';
import { ProjectCoverage, computePortfolioCoverage } from '../../api/onboardingCoverage';
import { fetchPortfolioLeafCount } from '../../api/scopeResolver';

jest.mock('../../api/onboardingCoverage');
jest.mock('../../api/scopeResolver');

const compute = computePortfolioCoverage as jest.Mock;
const leafCount = fetchPortfolioLeafCount as jest.Mock;

function project(i: number, category: ProjectCoverage['category'], foundOn?: string): ProjectCoverage {
  const n = String(i).padStart(3, '0');
  return { projectKey: `key-${n}`, projectName: `Name ${n}`, category, foundOn };
}

function feed(results: ProjectCoverage[]) {
  compute.mockImplementation((_key: string, _signal: unknown, onResult: (r: ProjectCoverage, d: number, t: number) => void) => {
    results.forEach((r, i) => onResult(r, i + 1, results.length));
    return Promise.resolve();
  });
}

async function run(results: ProjectCoverage[]) {
  feed(results);
  render(<OnboardingCoverage portfolioKey="pf" throttleRps={10} />);
  await act(async () => { fireEvent.click(screen.getByText('Compute coverage')); await Promise.resolve(); });
}

beforeEach(() => {
  jest.resetAllMocks();
  leafCount.mockResolvedValue(200);
});

describe('OnboardingCoverage', () => {
  it('shows the request estimate before running, and does not compute yet', async () => {
    render(<OnboardingCoverage portfolioKey="pf" throttleRps={10} />);
    expect(await screen.findByText('200')).toBeTruthy();
    expect(screen.getByText(/about 20s/)).toBeTruthy();
    expect(compute).not.toHaveBeenCalled();
  });

  it('still renders when the project count cannot be fetched', () => {
    leafCount.mockRejectedValue(new Error('nope'));
    render(<OnboardingCoverage portfolioKey="pf" throttleRps={10} />);
    expect(screen.getByText('Compute coverage')).toBeTruthy();
  });

  it('computes, counts every slice and reports failures', async () => {
    await run([project(1, 'main'), project(2, 'main'), project(3, 'other', 'dev'), project(4, 'none'), project(5, 'error')]);
    expect(compute).toHaveBeenCalledWith('pf', expect.anything(), expect.any(Function));
    expect(screen.getByText(/5 \/ 5 projects checked/)).toBeTruthy();
    expect(screen.getByText('1 could not be checked')).toBeTruthy();
    const legend = screen.getByText('Dependencies on main branch').closest('button')!;
    expect(within(legend).getByText('2')).toBeTruthy();
    expect(screen.getByRole('img').getAttribute('aria-label')).toContain('Dependencies on main branch 2');
  });

  it('shows a failure message when the computation throws', async () => {
    compute.mockRejectedValue(new Error('boom'));
    render(<OnboardingCoverage portfolioKey="pf" throttleRps={10} />);
    await act(async () => { fireEvent.click(screen.getByText('Compute coverage')); await Promise.resolve(); });
    expect(screen.getByText('Failed: boom')).toBeTruthy();
  });

  it('offers a retry after a failure, and recovers', async () => {
    compute.mockRejectedValueOnce(new Error('boom'));
    render(<OnboardingCoverage portfolioKey="pf" throttleRps={10} />);
    await act(async () => { fireEvent.click(screen.getByText('Compute coverage')); await Promise.resolve(); });
    expect(screen.getByText('Failed: boom')).toBeTruthy();
    feed([project(1, 'main')]);
    await act(async () => { fireEvent.click(screen.getByText('Retry')); await Promise.resolve(); });
    expect(screen.queryByText(/Failed/)).toBeNull();
    expect(screen.getByText(/1 \/ 1 projects checked/)).toBeTruthy();
  });

  it('says so when the portfolio has no project', async () => {
    feed([]);
    render(<OnboardingCoverage portfolioKey="pf" throttleRps={10} />);
    await act(async () => { fireEvent.click(screen.getByText('Compute coverage')); await Promise.resolve(); });
    expect(screen.getByText(/0 \/ 0 projects checked/)).toBeTruthy();
  });

  it('lists the projects of a slice with links to their main branch overview', async () => {
    await run([project(1, 'main'), project(2, 'none')]);
    expect(screen.queryByText('Project breakdown')).toBeNull();
    fireEvent.click(screen.getByText('Dependencies on main branch'));
    expect(screen.getByText('Project breakdown')).toBeTruthy();
    const link = screen.getByText('key-001') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/dashboard?id=key-001');
    expect((screen.getByText('Name 001') as HTMLAnchorElement).getAttribute('href')).toBe('/dashboard?id=key-001');
    expect(screen.queryByText('key-002')).toBeNull();
    expect(screen.queryByText('Found on')).toBeNull();
  });

  it('shows where dependencies were found for the "other" slice', async () => {
    await run([project(1, 'other', 'PR #7 — fix')]);
    fireEvent.click(screen.getByText('Dependencies on another branch or PR only'));
    expect(screen.getByText('Found on')).toBeTruthy();
    expect(screen.getByText('PR #7 — fix')).toBeTruthy();
  });

  it('toggles the selection off when the same slice is clicked again', async () => {
    await run([project(1, 'main')]);
    fireEvent.click(screen.getByText('Dependencies on main branch'));
    expect(screen.getByText('Project breakdown')).toBeTruthy();
    fireEvent.click(screen.getByText('Dependencies on main branch'));
    expect(screen.queryByText('Project breakdown')).toBeNull();
  });

  it('selects a slice from the chart, by click and by keyboard', async () => {
    await run([project(1, 'main'), project(2, 'none')]);
    const slices = screen.getAllByRole('button', { pressed: false }).filter((el) => el.tagName.toLowerCase() === 'path');
    fireEvent.click(slices[0]);
    expect(screen.getByText('Project breakdown')).toBeTruthy();
    fireEvent.click(slices[0]);
    fireEvent.keyDown(slices[1], { key: 'Enter' });
    expect(screen.getByText('key-002')).toBeTruthy();
    fireEvent.keyDown(slices[1], { key: ' ' });
    expect(screen.queryByText('Project breakdown')).toBeNull();
  });

  it('shows a tooltip while hovering a slice, and hover state from the legend', async () => {
    await run([project(1, 'main'), project(2, 'none')]);
    const slice = screen.getAllByRole('button').find((el) => el.tagName.toLowerCase() === 'path')!;
    fireEvent.mouseEnter(slice, { clientX: 10, clientY: 10 });
    expect(screen.getByRole('tooltip').textContent).toContain('50%');
    fireEvent.mouseMove(slice, { clientX: 20, clientY: 20 });
    fireEvent.mouseLeave(slice);
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.focus(slice);
    fireEvent.blur(slice);
    const legend = screen.getByText('No dependency inventoried').closest('button')!;
    fireEvent.mouseEnter(legend);
    fireEvent.mouseLeave(legend);
  });

  it('renders a full circle when a single slice has every project', async () => {
    await run([project(1, 'none'), project(2, 'none')]);
    expect(screen.getAllByRole('button').filter((el) => el.tagName.toLowerCase() === 'path')).toHaveLength(1);
  });

  it('filters, sorts and paginates the project list', async () => {
    const many = Array.from({ length: 120 }, (_, i) => project(i + 1, 'main'));
    await run(many);
    fireEvent.click(screen.getByText('Dependencies on main branch'));
    expect(screen.getByText(/· 120 projects$/)).toBeTruthy();
    expect(screen.getByText(/Page 1 of 3/)).toBeTruthy();
    expect(screen.queryByText('key-051')).toBeNull();

    fireEvent.click(screen.getByText('Next'));
    expect(screen.getByText(/Page 2 of 3/)).toBeTruthy();
    expect(screen.getByText('key-051')).toBeTruthy();
    fireEvent.click(screen.getByText('Previous'));
    expect(screen.getByText('key-001')).toBeTruthy();

    fireEvent.click(screen.getByText(/Project key/)); // sort by key asc
    fireEvent.click(screen.getByText(/Project key/)); // desc
    expect(screen.getByText('key-120')).toBeTruthy();
    fireEvent.click(screen.getByText(/Project name/)); // switch column

    fireEvent.change(screen.getByLabelText('Filter by project key'), { target: { value: 'key-07' } });
    expect(screen.getByText(/· 10 projects$/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Filter by project name'), { target: { value: 'zzz' } });
    expect(screen.getByText('No projects.')).toBeTruthy();
    expect(screen.getByText(/· 0 projects$/)).toBeTruthy();
  });

  it('collapses and expands both cards', async () => {
    await run([project(1, 'main')]);
    fireEvent.click(screen.getByText('Dependencies on main branch'));
    const coverage = screen.getByText('Onboarding coverage').closest('button')!;
    expect(coverage.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(coverage);
    expect(coverage.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('Dependencies on main branch')).toBeNull();
    fireEvent.click(coverage);
    expect(screen.getByText('Dependencies on main branch')).toBeTruthy();

    const breakdown = screen.getByText('Project breakdown').closest('button')!;
    fireEvent.click(breakdown);
    expect(screen.queryByLabelText('Filter by project key')).toBeNull();
    fireEvent.click(breakdown);
    expect(screen.getByLabelText('Filter by project key')).toBeTruthy();
  });

  it('aborts the computation on unmount', async () => {
    let signal: { aborted: boolean } | undefined;
    compute.mockImplementation((_k: string, s: { aborted: boolean }) => { signal = s; return Promise.resolve(); });
    const { unmount } = render(<OnboardingCoverage portfolioKey="pf" throttleRps={10} />);
    await act(async () => { fireEvent.click(screen.getByText('Compute coverage')); await Promise.resolve(); });
    unmount();
    expect(signal?.aborted).toBe(true);
  });
});
