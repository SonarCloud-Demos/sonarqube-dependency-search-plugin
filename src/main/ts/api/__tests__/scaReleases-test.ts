import { fetchScaReleasesTotal } from '../scaReleases';

function mockFetch(response: Partial<Response> & { json?: () => Promise<unknown> }) {
  const fn = jest.fn().mockResolvedValue({ ok: true, status: 200, text: () => Promise.resolve(''), ...response });
  (globalThis as { fetch: unknown }).fetch = fn;
  return fn;
}

describe('fetchScaReleasesTotal', () => {
  it('asks for a single row and returns page.total', async () => {
    const fetchMock = mockFetch({ json: () => Promise.resolve({ releases: [{ key: 'k' }], page: { pageIndex: 1, pageSize: 1, total: 42 } }) });
    expect(await fetchScaReleasesTotal({ projectKey: 'my proj' })).toBe(42);
    const url = new URL(fetchMock.mock.calls[0][0], 'http://localhost');
    expect(url.pathname).toBe('/api/v2/sca/releases');
    expect(url.searchParams.get('projectKey')).toBe('my proj');
    expect(url.searchParams.get('pageSize')).toBe('1');
    expect(url.searchParams.has('branchKey')).toBe(false);
  });

  it('passes the branch or pull request key when given', async () => {
    const fetchMock = mockFetch({ json: () => Promise.resolve({ page: { pageIndex: 1, pageSize: 1, total: 1 } }) });
    await fetchScaReleasesTotal({ projectKey: 'p', branchKey: 'dev' });
    await fetchScaReleasesTotal({ projectKey: 'p', pullRequestKey: '7' });
    expect(new URL(fetchMock.mock.calls[0][0], 'http://localhost').searchParams.get('branchKey')).toBe('dev');
    expect(new URL(fetchMock.mock.calls[1][0], 'http://localhost').searchParams.get('pullRequestKey')).toBe('7');
  });

  it('falls back to the number of returned releases, then to 0, when page is missing', async () => {
    mockFetch({ json: () => Promise.resolve({ releases: [{ key: 'a' }, { key: 'b' }] }) });
    expect(await fetchScaReleasesTotal({ projectKey: 'p' })).toBe(2);
    mockFetch({ json: () => Promise.resolve({}) });
    expect(await fetchScaReleasesTotal({ projectKey: 'p' })).toBe(0);
  });

  it('throws with the HTTP status and body on failure', async () => {
    mockFetch({ ok: false, status: 400, text: () => Promise.resolve('bad page size') });
    await expect(fetchScaReleasesTotal({ projectKey: 'p' })).rejects.toThrow('HTTP 400 — bad page size');
  });

  it('throws with just the status when the body is unreadable', async () => {
    mockFetch({ ok: false, status: 500, text: () => Promise.reject(new Error('x')) });
    await expect(fetchScaReleasesTotal({ projectKey: 'p' })).rejects.toThrow(/HTTP 500$/);
  });
});
