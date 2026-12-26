import {createHash} from 'node:crypto';
import {PRICING_ENTRIES} from './pricing.mjs';

const version = createHash('sha256').update(JSON.stringify(PRICING_ENTRIES)).digest('hex');

export function safeExport(report) {
  const {since, until, reconciliation:r} = report.meta;
  const view = v => Object.fromEntries(['tokens','records','recordedCostUsd','estimatedCostUsd','unpricedTokens',
    'unpricedRecords','cacheSavingsUsd','cachedInputTokens','cacheWriteTokens'].map(k=>[k,Number(v[k] ?? 0)]));
  return {schema:'usage/v1',since,until,pricing:{version,rates:PRICING_ENTRIES},subscriptionUsd:null,
    primary:view(r.views.primary),t3:view(r.views.t3),incomplete:r.incomplete,unresolvedTokens:r.unresolvedTokens};
}
