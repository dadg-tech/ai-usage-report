import assert from 'node:assert/strict';
import test from 'node:test';
import { loadClaude } from '../src/parsers/claude.mjs';
import { loadCodex } from '../src/parsers/codex.mjs';
import { loadT3 } from '../src/parsers/t3.mjs';
import { tempDir, writeJson, writeJsonl } from './helpers.mjs';

const timestamp = '2026-02-02T12:00:00Z';
test('copied requests share identity, equal usage and other providers stay distinct', t => {
  const dir = tempDir(t);
  const event = { timestamp, requestId: 'one', task_id: 'fix', sessionId: 'original',
    message: { model: 'unpriced-test', usage: { input_tokens: 100, cache_read_input_tokens: 20 } } };
  writeJsonl(dir, 'a.jsonl', [event, { ...event, requestId: 'two' }]);
  writeJsonl(dir, 'copy.jsonl', [{ ...event, sessionId: 'copy' }, { ...event, provider: 'other' }]);
  const { records } = loadClaude(dir);
  assert.equal(records.length, 3);
  assert.deepEqual(records.map(r => [r.provenance.namespace, r.provenance.requestId]).sort(),
    [['anthropic', 'one'], ['anthropic', 'two'], ['other', 'one']]);
  assert.equal(records[0].provenance.taskId, 'fix');
  assert.equal(records[0].totals.cachedInputTokens, 20);
});

test('Codex deltas retain the original counter type without inventing request IDs', t => {
  const dir = tempDir(t);
  writeJsonl(dir, 'a.jsonl', [100, 150].map(input_tokens => ({
    timestamp, type: 'event_msg', payload: { type: 'token_count', info: { total_token_usage: { input_tokens } } },
  })));
  const { records } = loadCodex(dir);
  assert.deepEqual(records.map(r => r.totals.uncachedInputTokens), [100, 50]);
  assert.deepEqual(records[1].provenance, { kind: 'event', counter: 'cumulative',
    taskId: null, namespace: 'openai', requestId: null });
});

test('T3 daily buckets remain aggregates even when there is only one request', t => {
  const bucket = { day: '2026-02-02', provider: 'codex', model: 'unpriced-test', records: 1,
    totals: { uncachedInputTokens: 150 }, unpricedRecords: 1, unpricedTokens: 150 };
  const path = writeJson(tempDir(t), 'cache.json', { version: 1, entries: [{ summary: { buckets: [bucket] } }] });
  const { records } = loadT3(path);
  assert.deepEqual(records[0].provenance, { kind: 'aggregate', namespace: 'codex',
    counter: 'aggregate', taskId: null, requestId: null });
  assert.equal(records[0].unpricedTokens, 150);
});

test('a later snapshot retains the sole explicit request alias', t=>{
  const dir=tempDir(t);
  writeJsonl(dir,'stream.jsonl',[1,10].map(n=>({timestamp,requestId:n===1?'known':undefined,
    message:{id:'message',model:'demo',usage:{input_tokens:100,output_tokens:n}}})));
  const {records}=loadClaude(dir);
  assert.equal(records[0].totals.outputTokens,10);
  assert.equal(records[0].provenance.requestId,'known');
});
