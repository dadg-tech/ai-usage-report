import test from 'node:test';
import assert from 'node:assert/strict';
import { taskCosts } from '../src/tasks.mjs';
test('bill retries once per attempt and count successful tasks once', () => {
  const row = { task_id: 't', costUsd: 2, cacheTokens: 5, rereads: 1, outcome: 'success' };
  const result = taskCosts([
    { ...row, attempt: 1, outcome: 'failure' },
    { ...row, attempt: 2 },
    { ...row, attempt: 3 },
    { costUsd: 7 },
  ]);
  assert.equal(result.costPerSuccess, 6);
  assert.equal(result.tasks.t.cacheTokens, 15);
  assert.equal(result.unassigned.costUsd, 7);
  assert.equal(taskCosts([{ ...row, attempt: 1, costUsd: null }]).costPerSuccess, null);
});

import { compareInvoice } from '../src/export.mjs';
test('only matching periods, rates and cache quantities reconcile', () => {
  const data = {
    schema: 'usage/v1',
    incomplete: false,
    since: '2026-01-01',
    until: '2026-01-02',
    pricing: { version: 'a' },
    primary: {
      unpricedTokens: 0,
      unpricedRecords: 0,
      recordedCostUsd: 3,
      estimatedCostUsd: 2,
      cachedInputTokens: 5,
      cacheCreationTokens: 1,
    },
  };
  const bill = {
    since: data.since,
    until: data.until,
    currency: 'USD',
    timezone: 'UTC',
    pricing: 'a',
    cachedInputTokens: 5,
    cacheCreationTokens: 1,
    totalUsd: 5,
  };
  assert.equal(compareInvoice(data, null).synthetic, true);
  assert.equal(compareInvoice(data, bill).status, 'matched');
  for (const key of Object.keys(bill))
    assert.equal(compareInvoice(data, { ...bill, [key]: null }).status, 'unknown');
});
