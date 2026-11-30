import test from 'node:test';
import assert from 'node:assert/strict';
import { checkFullSuite } from '../src/full-suite.js';

for (const [name, reply, expected] of [
  ['module status', ['com.obr-suite/module-status', 'local', { modules: [] }], true],
  ['legacy Bestiary status', ['com.obr-suite/bestiary-group-save-state', 'local', { count: 0, names: [] }], true],
  ['no reply', null, false],
  ['remote reply', ['com.obr-suite/module-status', 'remote', { modules: [] }], false],
]) {
  test(`Full Suite check handles ${name}`, async () => {
    const listeners = new Map();
    const queries = [];
    const broadcast = {
      onMessage(channel, callback) {
        listeners.set(channel, callback);
        return () => listeners.delete(channel);
      },
      async sendMessage(channel, data, options) {
        assert.equal(options.destination, 'LOCAL');
        queries.push(channel);
        if (reply && queries.length === 2) {
          const [response, connectionId, payload] = reply;
          listeners.get(response)?.({ connectionId, data: payload });
        }
      },
    };
    assert.equal(await checkFullSuite(broadcast, 'local', 25), expected);
    assert.deepEqual(queries, ['com.obr-suite/module-status/query', 'com.obr-suite/bestiary-group-save-state-request']);
    assert.equal(listeners.size, 0);
  });
}
