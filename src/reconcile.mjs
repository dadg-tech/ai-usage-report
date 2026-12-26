import { TOKEN_FIELDS } from './constants.mjs';
import { isValidDay, tokensOf } from './utils.mjs';

export function reconcile(results, since, until, budgetSource) {
  if (budgetSource != null && !['primary', 't3'].includes(budgetSource)) throw new Error('Invalid budget source');
  const seen = new Map();
  let duplicates = 0;
  const selected = results.map(result => ({ ...result, records: [] }));
  for (const [i, result] of results.entries()) {
    const output = selected[i].records;
    for (const record of result.records ?? []) {
      if (!record || !isValidDay(record.day) || record.day < since || record.day > until) continue;
      const p = record.provenance;
      if (result.source === 't3' || p?.kind !== 'event' || !p.namespace || !p.requestId) {
        output.push(record);
        continue;
      }
      const id = JSON.stringify([p.namespace, p.requestId]);
      const fingerprint = JSON.stringify([record.model, record.day, ...TOKEN_FIELDS.map(k => record.totals?.[k] ?? 0)]);
      if (!seen.has(id)) seen.set(id, new Map());
      const variants = seen.get(id);
      const prior = variants.get(fingerprint);
      if (prior) {
        duplicates++;
        if (!record.hasRecordedCost) continue;
        if (prior.record.hasRecordedCost) {
          if (record.recordedCostUsd !== prior.record.recordedCostUsd) prior.conflict = true;
          if (record.recordedCostUsd <= prior.record.recordedCostUsd) continue;
        }
        prior.output[prior.index] = null;
      }
      variants.set(fingerprint, { output, index:output.length, record, conflict:prior?.conflict });
      output.push(record);
    }
  }
  let conflicts = 0;
  let conflictTokens = 0;
  for (const variants of seen.values()) {
    if (variants.size === 1 && !variants.values().next().value.conflict) continue;
    conflicts++;
    for (const {record} of variants.values()) conflictTokens += tokensOf(record.totals);
  }
  for (const result of selected) result.records = result.records.filter(Boolean);
  const events = selected.some(r => r.source !== 't3' && r.records.length);
  const aggregates = selected.some(r => r.source === 't3' && r.records.length);
  const mixed = events && aggregates;
  const source = budgetSource ?? (mixed ? 'combined-unverified' : aggregates ? 't3' : 'primary');
  return { results:selected, duplicates, conflicts, conflictTokens, mixed, source };
}
