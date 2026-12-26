export function taskCosts(rows) {
  const tasks = new Map();
  const empty = () => ({ attempts: 0, success: false, costUsd: 0, cacheTokens: 0, rereads: 0, unpriced: 0 });
  const unassigned = empty(),
    seen = new Set();
  for (const r of rows) {
    const id = r.task_id;
    if (
      id &&
      (typeof id !== 'string' || !r.attempt || !['success', 'failure', 'unknown'].includes(r.outcome))
    )
      throw new Error('Invalid attempt');
    if (id && !tasks.has(id)) tasks.set(id, empty());
    const key = JSON.stringify([id, r.attempt]);
    if (id && seen.has(key)) throw new Error('Duplicate attempt');
    seen.add(key);
    const row = id ? tasks.get(id) : unassigned;
    row.attempts++;
    row.success ||= r.outcome === 'success';
    for (const field of ['costUsd', 'cacheTokens', 'rereads']) {
      if (field === 'costUsd' && r[field] == null) {
        row.unpriced++;
        continue;
      }
      const value = r[field] ?? 0;
      if (!Number.isFinite(value) || value < 0) throw new Error('Invalid amount');
      row[field] += value;
    }
  }
  const bound = [...tasks.values()];
  const successes = bound.filter((t) => t.success).length;
  return {
    tasks: Object.fromEntries(tasks),
    unassigned,
    successes,
    costPerSuccess:
      successes && !bound.some((t) => t.unpriced)
        ? bound.reduce((total, t) => total + t.costUsd, 0) / successes
        : null,
  };
}
