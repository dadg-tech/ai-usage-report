import { safeExport } from '../src/export.mjs';
import { parseArgs } from '../src/cli.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
test('share only numeric usage and the pinned tariff', () => {
  assert.ok(parseArgs(['--safe-json']).safe);
  const privateView = { tokens: 30, path: '/secret', requestId: 'secret', model: 'secret' };
  const exportData = safeExport({
    meta: { warnings: ['secret'], reconciliation: { views: { primary: privateView, t3: {} } } },
  });
  assert.equal(exportData.primary.tokens, 30);
  assert.doesNotMatch(JSON.stringify(exportData), /secret/);
  assert.equal(exportData.pricing.version.length, 64);
  assert.throws(() => {
    exportData.pricing.rates[0].inputPerMTok = 0;
  });
});
