/** In-memory stand-in for the few Upstash Redis commands the quota uses. */
export class FakeRedis {
  store = new Map<string, number>();
  async get<T = unknown>(key: string): Promise<T | null> {
    return (this.store.has(key) ? this.store.get(key) : null) as T | null;
  }
  async incr(key: string): Promise<number> {
    const v = (this.store.get(key) ?? 0) + 1;
    this.store.set(key, v);
    return v;
  }
  async incrbyfloat(key: string, by: number): Promise<number> {
    const v = (this.store.get(key) ?? 0) + by;
    this.store.set(key, v);
    return v;
  }
  async expire(): Promise<number> {
    return 1;
  }
}
