/** localStorage that never throws (private mode, quota, blocked storage). */
export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`btci:${key}`);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function save(key: string, value: unknown): void {
  try {
    localStorage.setItem(`btci:${key}`, JSON.stringify(value));
  } catch {
    /* storage is a convenience; the app works without it */
  }
}
