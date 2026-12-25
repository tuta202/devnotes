/** A cache bounded by the sum of its entries' weights, dropping the least recently used first. In memory, per server process. */
export function weightedCache<V>(maxWeight: number) {
  const entries = new Map<string, { value: V; weight: number }>();
  let total = 0;
  const remove = (key: string) => {
    const found = entries.get(key);
    if (!found) return;
    total -= found.weight;
    entries.delete(key);
  };
  return {
    get(key: string): V | undefined {
      const found = entries.get(key);
      if (!found) return undefined;
      // a Map keeps insertion order: putting it back makes it the newest
      entries.delete(key);
      entries.set(key, found);
      return found.value;
    },
    set(key: string, value: V, weight: number) {
      remove(key);
      if (weight > maxWeight) return;
      entries.set(key, { value, weight });
      total += weight;
      for (const oldest of entries.keys()) {
        if (total <= maxWeight) break;
        remove(oldest);
      }
    },
    delete: remove,
  };
}
