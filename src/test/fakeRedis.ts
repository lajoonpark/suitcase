/** In-memory stand-in for the few Upstash Redis commands the quota uses. */
export class FakeRedis {
  store = new Map<string, unknown>();
  /** Seconds each value written with set() is kept. */
  ttl = new Map<string, number>();
  async get<T = unknown>(key: string): Promise<T | null> {
    return (this.store.has(key) ? this.store.get(key) : null) as T | null;
  }
  async set(key: string, value: unknown, { ex }: { ex: number }): Promise<string> {
    this.store.set(key, value);
    this.ttl.set(key, ex);
    return "OK";
  }
  async incr(key: string): Promise<number> {
    const v = Number(this.store.get(key) ?? 0) + 1;
    this.store.set(key, v);
    return v;
  }
  async decr(key: string): Promise<number> {
    const v = Number(this.store.get(key) ?? 0) - 1;
    this.store.set(key, v);
    return v;
  }
  async incrbyfloat(key: string, by: number): Promise<number> {
    const v = Number(this.store.get(key) ?? 0) + by;
    this.store.set(key, v);
    return v;
  }
  async expire(): Promise<number> {
    return 1;
  }
}
