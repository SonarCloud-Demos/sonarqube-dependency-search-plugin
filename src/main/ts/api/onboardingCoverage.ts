import { ProjectStub, resolvePortfolioLeafStubs } from './scopeResolver';
import { fetchScaReleasesTotal } from './scaReleases';
import { fetchAllBranches } from './projectBranches';
import { fetchPullRequests } from './projectPullRequests';
import { concurrentMap } from '../utils/concurrentMap';

/** main    — has at least one inventoried dependency on its main branch.
 *  other   — none on main, but some on another branch or a pull request.
 *  none    — no inventoried dependency anywhere.
 *  error   — the project could not be checked (e.g. a failed request). */
export type CoverageCategory = 'main' | 'other' | 'none' | 'error';

export interface ProjectCoverage extends ProjectStub {
  category: CoverageCategory;
  /** For 'other': the first branch or PR found carrying dependencies. */
  foundOn?: string;
}

export const COVERAGE_CONCURRENCY = 20;

/**
 * Classifies one project with the fewest requests possible. Main branch is probed without
 * a branchKey (the server defaults to main — same assumption as the targeted search). Only
 * projects empty on main pay for the branch/PR listing and per-branch probes, which stop at
 * the first hit.
 */
export async function classifyProject(stub: ProjectStub, abortSignal?: { aborted: boolean }): Promise<ProjectCoverage> {
  try {
    if ((await fetchScaReleasesTotal({ projectKey: stub.projectKey })) > 0) return { ...stub, category: 'main' };

    const [branches, prs] = await Promise.all([fetchAllBranches(stub.projectKey), fetchPullRequests(stub.projectKey)]);
    for (const b of branches.filter((x) => !x.isMain)) {
      if (abortSignal?.aborted) return { ...stub, category: 'error' };
      if ((await fetchScaReleasesTotal({ projectKey: stub.projectKey, branchKey: b.name })) > 0) {
        return { ...stub, category: 'other', foundOn: b.name };
      }
    }
    for (const pr of prs) {
      if (abortSignal?.aborted) return { ...stub, category: 'error' };
      if ((await fetchScaReleasesTotal({ projectKey: stub.projectKey, pullRequestKey: pr.key })) > 0) {
        return { ...stub, category: 'other', foundOn: `PR #${pr.key}${pr.title ? ' — ' + pr.title : ''}` };
      }
    }
    return { ...stub, category: 'none' };
  } catch {
    return { ...stub, category: 'error' };
  }
}

/** Classifies every leaf project of a portfolio. `onResult` fires per project so the pie fills in live. */
export async function computePortfolioCoverage(
  portfolioKey: string,
  abortSignal: { aborted: boolean },
  onResult: (result: ProjectCoverage, done: number, total: number) => void
): Promise<void> {
  const stubs = await resolvePortfolioLeafStubs(portfolioKey);
  let done = 0;
  await concurrentMap(stubs, COVERAGE_CONCURRENCY, async (stub) => {
    if (abortSignal.aborted) return;
    const result = await classifyProject(stub, abortSignal);
    if (abortSignal.aborted) return;
    onResult(result, ++done, stubs.length);
  });
}
