import { createHash } from 'node:crypto';
import { PRICING_ENTRIES } from './pricing.mjs';

const version = createHash('sha256').update(JSON.stringify(PRICING_ENTRIES)).digest('hex');

export function safeExport(report) {
  const { since, until, reconciliation: r } = report.meta;
  const view = (v) =>
    Object.fromEntries(
      [
        'tokens',
        'records',
        'recordedCostUsd',
        'estimatedCostUsd',
        'unpricedTokens',
        'unpricedRecords',
        'cacheSavingsUsd',
        'cachedInputTokens',
        'cacheCreationTokens',
      ].map((k) => [k, Number(v[k] ?? 0)]),
    );
  return {
    schema: 'usage/v1',
    since,
    until,
    pricing: { version, rates: PRICING_ENTRIES },
    subscriptionUsd: null,
    primary: view(r.views.primary),
    t3: view(r.views.t3),
    incomplete: r.primaryIncomplete ?? r.incomplete,
    unresolvedTokens: r.unresolvedTokens,
  };
}

export function compareInvoice(snapshot, invoice) {
  if (
    snapshot.schema !== 'usage/v1' ||
    !snapshot.since ||
    !snapshot.until ||
    !snapshot.pricing?.version ||
    !snapshot.primary
  )
    throw new Error('Unsupported snapshot');
  if (!invoice) return { synthetic: true, status: 'unknown', reasons: ['no statement'] };
  const view = snapshot.primary;
  const expected = {
    currency: 'USD',
    timezone: 'UTC',
    since: snapshot.since,
    until: snapshot.until,
    pricing: snapshot.pricing.version,
    cachedInputTokens: view.cachedInputTokens,
    cacheCreationTokens: view.cacheCreationTokens,
  };
  const reasons = Object.keys(expected).filter((key) => expected[key] !== invoice[key]);
  if (
    snapshot.incomplete !== false ||
    ![
      view.unpricedTokens,
      view.unpricedRecords,
      view.cachedInputTokens,
      view.cacheCreationTokens,
      view.recordedCostUsd,
      view.estimatedCostUsd,
    ].every((x) => Number.isFinite(x) && x >= 0) ||
    view.unpricedTokens ||
    view.unpricedRecords
  )
    reasons.push('incomplete');
  const local = view.recordedCostUsd + view.estimatedCostUsd;
  const difference =
    Number.isFinite(invoice.totalUsd) && Number.isFinite(local)
      ? Number((invoice.totalUsd - local).toFixed(10))
      : null;
  if (difference === null || (difference !== 0 && !reasons.length)) reasons.push('unexplained');
  return {
    synthetic: false,
    status: reasons.length ? 'unknown' : 'matched',
    reasons,
    differenceUsd: reasons.includes('currency') ? null : difference,
  };
}
