import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReport } from '../src/aggregate.mjs';
import { validateGuardrailsConfig } from '../src/guardrails.mjs';

const day = '2026-10-11';
const policy = validateGuardrailsConfig({ version:1, name:'budget', rules:[{id:'cap',type:'cost',maxCostUsd:1}] });
const event = id => ({day,provider:'openai',model:'demo',records:1,totals:{uncachedInputTokens:10},
  hasRecordedCost:true,recordedCostUsd:0.1,provenance:{kind:'event',namespace:'openai',requestId:id}});
function report(sourceResults, budgetSource) {
  return buildReport({sourceResults, since:day,until:day,guardrails:policy,budgetSource});
}

test('exact provider identity is required, equal counters and anonymous events stay', () => {
  const r = report([{source:'codex',records:[event('a'),event('b'),event(null),event(null)]},
    {source:'opencode',records:[event('a')]}]);
  assert.equal(r.totals.costUsd,0.4);
  assert.equal(r.meta.reconciliation.duplicates,1);
  assert.equal(r.totals.tokens,40);
  assert.equal(r.guardrails.ok,true);
});

test('separate views and no unconditional approval for overlap or unknown prices', () => {
  const rows = [{source:'t3',records:[{...event(null),recordedCostUsd:5}]},
    {source:'codex',records:[event('a')]}];
  const mixed = report(rows);
  assert.equal(mixed.meta.reconciliation.unresolvedPct,50);
  assert.equal(mixed.guardrails.ok,false);
  const selected = report(rows,'primary');
  assert.equal(selected.guardrails.rules[0].costUsd,0.1);
  assert.equal(selected.guardrails.ok,true);
  assert.equal(report(rows,'t3').guardrails.rules[0].costUsd,5);
  rows[1].records[0].hasRecordedCost = false;
  assert.equal(report(rows,'primary').guardrails.status,'WARN');
  assert.equal(report(rows,'primary').guardrails.ok,false);
  assert.equal(report([rows[0]],'primary').guardrails.ok,false);
});

test('prefer recorded price regardless of load order and flag contradictory billable records', () => {
  const a = {source:'codex',records:[{...event('a'),hasRecordedCost:false}]};
  const b = {source:'opencode',records:[event('a')]};
  for (const rows of [[a,b],[b,a]]) {
    assert.equal(report(rows).totals.recordedCostUsd,0.1);
    assert.equal(report(rows).totals.records,1);
  }
  const conflict = report([b,{source:'codex',records:[{...event('a'),recordedCostUsd:0.2}]}]);
  assert.equal(conflict.meta.reconciliation.conflicts,1);
  assert.equal(conflict.meta.reconciliation.unresolvedPct,100);
  assert.equal(conflict.guardrails.ok,false);
});

test('policy compares the selected total before rounding individual model rows', () => {
  const records = ['one','two'].map(model => ({...event(model), model, recordedCostUsd:0.50000000004}));
  const r = report([{source:'codex',records}], 'primary');
  assert.ok(r.meta.reconciliation.views.primary.costUsd > 1);
  assert.equal(r.guardrails.rules[0].costUsd,r.meta.reconciliation.views.primary.costUsd);
  assert.equal(r.guardrails.rules[0].status,'WARN');
});

test('a healthy T3 budget cannot hide incomplete primary invoice data', async () => {
  const { safeExport } = await import('../src/export.mjs');
  const rows = [
    {source:'codex',records:[event('a')],warnings:['missing record']},
    {source:'t3',records:[event('b')]},
  ];
  assert.equal(safeExport(report(rows, 't3')).incomplete, true);
  rows[0].warnings = [];
  assert.equal(safeExport(report(rows, 't3')).incomplete, false);
  rows[0].records.push({...event('a'), recordedCostUsd:2});
  assert.equal(safeExport(report(rows, 't3')).incomplete, true);
});
