/** GET JSON with a timeout and exponential backoff. 4xx (except 429) is not retried. */
export async function getJson<T>(url: string, { timeout = 12_000, retries = 2 } = {}): Promise<T> {
  let error: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeout);
    try {
      const res = await fetch(url, { signal: ctl.signal });
      if (res.ok) return (await res.json()) as T;
      error = new Error(`HTTP ${res.status}`);
      if (res.status < 500 && res.status !== 429) break;
    } catch (e) {
      error = e;
    } finally {
      clearTimeout(timer);
    }
    if (attempt < retries) await new Promise((r) => setTimeout(r, 800 * 2 ** attempt));
  }
  throw error instanceof Error ? error : new Error(String(error));
}
