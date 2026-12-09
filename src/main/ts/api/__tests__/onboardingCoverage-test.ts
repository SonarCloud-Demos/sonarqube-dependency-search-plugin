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
