import test from 'node:test';
import assert from 'node:assert/strict';
import {taskCosts} from '../src/tasks.mjs';
test('bill retries once per attempt and count successful tasks once',()=>{
  const row={task_id:'t',costUsd:2,cacheTokens:5,rereads:1,outcome:'success'};
  const result=taskCosts([{...row,attempt:1,outcome:'failure'},{...row,attempt:2},{...row,attempt:3},{costUsd:7}]);
  assert.equal(result.costPerSuccess,6); assert.equal(result.tasks.t.cacheTokens,15); assert.equal(result.unassigned.costUsd,7);
  assert.equal(taskCosts([{...row,attempt:1,costUsd:null}]).costPerSuccess,null);
});
