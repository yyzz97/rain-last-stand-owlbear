const probes = [
  {
    request: 'com.obr-suite/module-status/query',
    response: 'com.obr-suite/module-status',
    matches: data => Array.isArray(data?.modules),
  },
  {
    // Older Full Suite builds answer this read-only request through Bestiary.
    request: 'com.obr-suite/bestiary-group-save-state-request',
    response: 'com.obr-suite/bestiary-group-save-state',
    matches: data => Number.isInteger(data?.count) && Array.isArray(data?.names),
  },
];

export function checkFullSuite(broadcast, connectionId, timeoutMs = 1500) {
  return new Promise(resolve => {
    const unsubscribe = [];
    function finish(detected) {
      clearTimeout(timeout);
      for (const off of unsubscribe) off();
      resolve(detected);
    }
    const timeout = setTimeout(() => finish(false), timeoutMs);
    for (const { response, matches } of probes) {
      unsubscribe.push(broadcast.onMessage(response, event => {
        if (event.connectionId === connectionId && matches(event.data)) finish(true);
      }));
    }
    for (const { request } of probes) {
      void broadcast.sendMessage(request, {}, { destination: 'LOCAL' }).catch(() => {});
    }
  });
}
