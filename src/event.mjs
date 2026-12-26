import { nonEmptyString } from './utils.mjs';

export function providerNamespace(provider) {
  const name = nonEmptyString(provider)?.toLowerCase();
  return name && name !== 'unknown' ? name : null;
}

export function provenance(provider, counter, fields = {}) {
  const aggregate = counter === 'aggregate';
  return {
    kind: aggregate ? 'aggregate' : 'event',
    namespace: providerNamespace(provider),
    counter,
    requestId: aggregate ? null : nonEmptyString(fields.request_id) ?? nonEmptyString(fields.requestId),
    taskId: aggregate ? null : nonEmptyString(fields.task_id),
  };
}
