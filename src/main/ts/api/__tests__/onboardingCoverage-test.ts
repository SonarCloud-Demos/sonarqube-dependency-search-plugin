import { classifyProject } from '../onboardingCoverage';
import { fetchScaReleasesTotal } from '../scaReleases';
import { fetchAllBranches } from '../projectBranches';
import { fetchPullRequests } from '../projectPullRequests';

jest.mock('../scaReleases');
jest.mock('../projectBranches');
jest.mock('../projectPullRequests');
jest.mock('../scopeResolver', () => ({ resolvePortfolioLeafStubs: jest.fn() }));

const totals = fetchScaReleasesTotal as jest.Mock;
const branches = fetchAllBranches as jest.Mock;
const prs = fetchPullRequests as jest.Mock;
const stub = { projectKey: 'p', projectName: 'P' };

beforeEach(() => {
  jest.resetAllMocks();
  branches.mockResolvedValue([{ name: 'main', isMain: true }, { name: 'dev', isMain: false }]);
  prs.mockResolvedValue([{ key: '7', title: 'fix', branch: 'x', base: 'main' }]);
});

describe('classifyProject', () => {
  it('is main when the main branch has dependencies, without listing branches', async () => {
    totals.mockResolvedValue(3);
    expect(await classifyProject(stub)).toMatchObject({ category: 'main' });
    expect(branches).not.toHaveBeenCalled();
    expect(totals).toHaveBeenCalledTimes(1);
  });

  it('is other when only a non-main branch has dependencies, stopping at the first hit', async () => {
    totals.mockResolvedValueOnce(0).mockResolvedValueOnce(2);
    expect(await classifyProject(stub)).toEqual({ ...stub, category: 'other', foundOn: 'dev' });
    expect(totals).toHaveBeenCalledTimes(2);
  });

  it('is other when only a pull request has dependencies', async () => {
    totals.mockResolvedValueOnce(0).mockResolvedValueOnce(0).mockResolvedValueOnce(1);
    expect(await classifyProject(stub)).toMatchObject({ category: 'other', foundOn: 'PR #7 — fix' });
  });

  it('is none when nothing anywhere has dependencies', async () => {
    totals.mockResolvedValue(0);
    expect(await classifyProject(stub)).toMatchObject({ category: 'none' });
    expect(totals).toHaveBeenCalledTimes(3);
  });

  it('is error when a request fails', async () => {
    totals.mockRejectedValue(new Error('HTTP 500'));
    expect(await classifyProject(stub)).toMatchObject({ category: 'error' });
  });
});

describe('classifyProject abort handling', () => {
  it('stops probing branches and PRs once aborted', async () => {
    const signal = { aborted: false };
    totals.mockImplementation(() => { signal.aborted = true; return Promise.resolve(0); });
    expect(await classifyProject(stub, signal)).toMatchObject({ category: 'error' });
    expect(totals).toHaveBeenCalledTimes(1);
  });

  it('stops probing pull requests once aborted after the branches', async () => {
    const signal = { aborted: false };
    branches.mockResolvedValue([{ name: 'main', isMain: true }]);
    totals.mockImplementation(() => { signal.aborted = true; return Promise.resolve(0); });
    expect(await classifyProject(stub, signal)).toMatchObject({ category: 'error' });
  });

  it('labels a pull request without title using only its key', async () => {
    branches.mockResolvedValue([{ name: 'main', isMain: true }]);
    prs.mockResolvedValue([{ key: '9', branch: 'x', base: 'main' }]);
    totals.mockResolvedValueOnce(0).mockResolvedValueOnce(4);
    expect(await classifyProject(stub)).toMatchObject({ category: 'other', foundOn: 'PR #9' });
  });
});

describe('computePortfolioCoverage', () => {
  const { resolvePortfolioLeafStubs } = jest.requireMock('../scopeResolver') as { resolvePortfolioLeafStubs: jest.Mock };
  const { computePortfolioCoverage } = jest.requireActual('../onboardingCoverage') as typeof import('../onboardingCoverage');

  it('classifies every leaf project and reports progress', async () => {
    resolvePortfolioLeafStubs.mockResolvedValue([
      { projectKey: 'a', projectName: 'A' },
      { projectKey: 'b', projectName: 'B' },
    ]);
    totals.mockImplementation((q: { projectKey: string }) => Promise.resolve(q.projectKey === 'a' ? 5 : 0));
    branches.mockResolvedValue([{ name: 'main', isMain: true }]);
    prs.mockResolvedValue([]);
    const seen: Array<[string, string, number, number]> = [];
    await computePortfolioCoverage('portfolio', { aborted: false }, (r, done, total) => seen.push([r.projectKey, r.category, done, total]));
    expect(resolvePortfolioLeafStubs).toHaveBeenCalledWith('portfolio');
    expect(seen).toHaveLength(2);
    expect(seen.find((s) => s[0] === 'a')?.[1]).toBe('main');
    expect(seen.find((s) => s[0] === 'b')?.[1]).toBe('none');
    expect(seen.map((s) => s[2]).sort((x, y) => x - y)).toEqual([1, 2]);
    expect(seen.every((s) => s[3] === 2)).toBe(true);
  });

  it('reports nothing when aborted before any project starts', async () => {
    resolvePortfolioLeafStubs.mockResolvedValue([{ projectKey: 'a', projectName: 'A' }]);
    const onResult = jest.fn();
    await computePortfolioCoverage('portfolio', { aborted: true }, onResult);
    expect(onResult).not.toHaveBeenCalled();
    expect(totals).not.toHaveBeenCalled();
  });

  it('drops results of projects finishing after an abort', async () => {
    resolvePortfolioLeafStubs.mockResolvedValue([{ projectKey: 'a', projectName: 'A' }]);
    const signal = { aborted: false };
    totals.mockImplementation(() => { signal.aborted = true; return Promise.resolve(2); });
    const onResult = jest.fn();
    await computePortfolioCoverage('portfolio', signal, onResult);
    expect(onResult).not.toHaveBeenCalled();
  });
});
