/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { createEditor } from '../../../__tests__/editor/editor';

/**
 * Where the cursor can be in a PROMQL query, and what is offered there besides the functions:
 * the parameters, the metrics, the labels, the operators, the end. The last column says whether
 * the functions are offered. Each row was found the same as main offers it, by the probes run
 * on both; the places where the editor now offers other things are in the scenarios of PROMQL.
 */
const POSITIONS: Array<[query: string, others: string[], offersFunctions: boolean]> = [
  [
    'PROMQL ▮',
    ['buckets', 'end', 'index', 'scrape_interval', 'start', 'step', 'col0', 'cpu', 'requests'],
    true,
  ],
  ['PROMQL (▮', ['cpu', 'requests'], true],
  ['PROMQL sum(▮', ['cpu', 'requests'], true],
  ['PROMQL sum()▮', ['New line ⏎', '|', '-', '*', '/', '%', '^', '+'], false],
  ['PROMQL sum(rate(▮', ['cpu', 'requests'], false],
  [
    'PROMQL index=metrics step=5m ▮',
    ['end', 'scrape_interval', 'start', 'col0', 'cpu', 'requests'],
    true,
  ],
  [
    'PROMQL index=metrics step=5m start=?_tstart end=?_tend ▮',
    ['scrape_interval', 'col0', 'cpu', 'requests'],
    true,
  ],
  ['PROMQL index=metrics (▮', ['cpu', 'requests'], true],
  [
    'PROMQL index=metrics cpu ▮',
    ['New line ⏎', '|', 'Add selector', '-', '*', '/', '%', '^', '+'],
    false,
  ],
  ['PROMQL index=metrics cpu{host.name ▮', ['!=', '!~', '=', '=~'], false],
  ['PROMQL index=metrics cpu{host.name=▮', ['Insert value placeholder'], false],
  ['PROMQL index=metrics cpu{host.name= ▮', ['Insert value placeholder'], false],
  ['PROMQL index=metrics cpu{host.name!=▮', ['Insert value placeholder'], false],
  ['PROMQL index=metrics cpu{host.name=~▮', ['Insert value placeholder'], false],
  ['PROMQL index=metrics cpu{host.name="a"▮', [','], false],
  ['PROMQL index=metrics cpu{host.name="a" ▮', [','], false],
  ['PROMQL index=metrics cpu{host.name="a",▮', ['host.name'], false],
  ['PROMQL index=metrics cpu{host.name="a", ▮', ['host.name'], false],
  [
    'PROMQL index=metrics cpu{host.name="a"}▮',
    ['New line ⏎', '|', '-', '*', '/', '%', '^', '+'],
    false,
  ],
  [
    'PROMQL index=metrics cpu{host.name="a"} ▮',
    ['New line ⏎', '|', '-', '*', '/', '%', '^', '+'],
    false,
  ],
  ['PROMQL index=metrics cpu{host.name="a"}[▮', ['-', '*', '/', '%', '^', '+'], false],
  [
    'PROMQL index=metrics cpu{host.name="a"}[5m]▮',
    ['New line ⏎', '|', '-', '*', '/', '%', '^', '+'],
    false,
  ],
  [
    'PROMQL index=metrics cpu{host.name="a"}[5m] ▮',
    ['New line ⏎', '|', '-', '*', '/', '%', '^', '+'],
    false,
  ],
  ['PROMQL index=metrics rate(requests[▮', ['-', '*', '/', '%', '^', '+'], false],
  ['PROMQL index=metrics rate(requests[5m]▮', [], false],
  [
    'PROMQL index=metrics rate(requests[5m])▮',
    ['New line ⏎', '|', '-', '*', '/', '%', '^', '+'],
    false,
  ],
  [
    'PROMQL index=metrics rate(requests[5m]) ▮',
    ['New line ⏎', '|', '-', '*', '/', '%', '^', '+'],
    false,
  ],
  ['PROMQL index=metrics rate(requests[5m])[▮', ['-', '*', '/', '%', '^', '+'], false],
  ['PROMQL index=metrics rate(requests[5m])[30m:▮', ['-', '*', '/', '%', '^', '+'], false],
  [
    'PROMQL index=metrics rate(requests[5m])[30m:1m]▮',
    ['New line ⏎', '|', '-', '*', '/', '%', '^', '+'],
    false,
  ],
  ['PROMQL index=metrics sum(rate(requests[5m])) by (▮', ['host.name'], false],
  ['PROMQL index=metrics sum(rate(requests[5m])) by (host.name, ▮', ['host.name'], false],
  [
    'PROMQL index=metrics sum(rate(requests[5m])) by (host.name) ▮',
    ['New line ⏎', '|', '-', '*', '/', '%', '^', '+'],
    false,
  ],
  ['PROMQL index=metrics sum by (▮', ['host.name'], false],
  ['PROMQL index=metrics sum by (host.name) ▮', ['cpu', 'requests'], true],
  ['PROMQL index=metrics sum by (host.name) (▮', ['cpu', 'requests'], true],
  [
    'PROMQL index=metrics sum by (host.name) (rate(requests[5m])) ▮',
    ['New line ⏎', '|', '-', '*', '/', '%', '^', '+'],
    false,
  ],
  [
    'PROMQL index=metrics sum(rate(requests[5m])) + ▮',
    ['Insert number placeholder', 'cpu', 'requests'],
    true,
  ],
  [
    'PROMQL index=metrics sum(rate(requests[5m])) * rate(requests[5m]) + ▮',
    ['Insert number placeholder', 'cpu', 'requests'],
    true,
  ],
  ['PROMQL index=metrics cpu - ▮', ['Insert number placeholder', 'cpu', 'requests'], true],
  ['PROMQL index=metrics cpu + ▮', ['Insert number placeholder', 'cpu', 'requests'], true],
  [
    'PROMQL index=metrics (sum(rate(requests[5m]))) + ▮',
    ['Insert number placeholder', 'cpu', 'requests'],
    true,
  ],
  ['PROMQL index=metrics quantile(0.9, ▮', ['cpu', 'requests'], true],
  ['PROMQL index=metrics quantile(0.9 ▮', [',', '-', '*', '/', '%', '^', '+'], false],
  [
    'PROMQL index=metrics quantile(0, cpu{host.name!~"a"} * ▮',
    ['Insert number placeholder', 'cpu', 'requests'],
    true,
  ],
  ['PROMQL index=metrics quantile_over_time(0, ▮', ['cpu', 'requests'], false],
  ['PROMQL index=metrics quantile_over_time(0, cpu[▮', ['-', '*', '/', '%', '^', '+'], false],
  ['PROMQL index=metrics round(cpu, ▮', ['Add selector', '-', '*', '/', '%', '^', '+'], false],
  ['PROMQL index=metrics round(cpu ▮', ['Add selector', '-', '*', '/', '%', '^', '+'], false],
  ['PROMQL index=metrics col0 = (▮', ['cpu', 'requests'], true],
  ['PROMQL index=metrics col0 = ▮', ['cpu', 'requests'], true],
  [
    'PROMQL index=metrics col0=(rate(requests[5m])) ▮',
    ['New line ⏎', '|', '-', '*', '/', '%', '^', '+'],
    false,
  ],
  [
    'PROMQL index=metrics col0=(rate(requests[5m])) | ▮',
    [
      'CHANGE_POINT',
      'COMPLETION',
      'DEDUP',
      'DENSE_VECTOR',
      'DESCRIBE',
      'DISSECT',
      'DROP',
      'ENRICH',
      'EVAL',
      'FILLNULL',
      'FORK',
      'FUSE',
      'GROK',
      'HIGHLIGHT',
      'INLINE STATS',
      'IP_LOCATION',
      'KEEP',
      'LIMIT',
      'LOOKUP JOIN',
      'MMR',
      'MV_EXPAND',
      'REGISTERED_DOMAIN',
      'RENAME',
      'RERANK',
      'SAMPLE',
      'SORT',
      'STATS',
      'URI_PARTS',
      'USER_AGENT',
      'WHERE',
    ],
    false,
  ],
  ['PROMQL index=metrics step=▮', ['Insert duration'], false],
  [
    'PROMQL index=metrics step=5m start=▮',
    ['Choose from the time picker', '?_tend', '?_tstart'],
    false,
  ],
  ['PROMQL index=metrics time=▮', ['Choose from the time picker', '?_tend', '?_tstart'], false],
  [
    'PROMQL index=metrics end="2026-01-13T11:30:00.000Z" start▮',
    ['buckets', 'scrape_interval', 'start', 'step', 'col0', 'cpu', 'requests'],
    true,
  ],
  ['PROMQL index=▮', ['metrics'], false],
  ['PROMQL index = ▮', ['metrics'], false],
  ['PROMQL index=metrics step=5m cpu{host.name="a", ▮', ['host.name'], false],
  [
    'PROMQL index=metrics cpu{host.name="a|"} ▮',
    ['New line ⏎', '|', '-', '*', '/', '%', '^', '+'],
    false,
  ],
  [
    'PROMQL index=metrics cpu{host.name="a(v1)"}▮',
    ['New line ⏎', '|', '-', '*', '/', '%', '^', '+'],
    false,
  ],
  [
    'PROMQL index=metrics sum(avg(rate(requests[5m]))) ▮',
    ['New line ⏎', '|', 'by', '-', '*', '/', '%', '^', '+'],
    false,
  ],
  ['PROMQL index=metrics abs(cpu) ▮', ['New line ⏎', '|', '-', '*', '/', '%', '^', '+'], false],
  [
    'PROMQL index=metrics step=5m rate(requests[5m]) ▮',
    ['New line ⏎', '|', '-', '*', '/', '%', '^', '+'],
    false,
  ],
];

describe('PROMQL at each place the cursor can be in a query', () => {
  const editor = createEditor();

  it.each(POSITIONS)('%s', async (query, others, offersFunctions) => {
    const { labels, ofKind } = await editor.at(query);
    const functions = ofKind('Function');

    expect(labels.filter((label) => !functions.includes(label))).toEqual(others);
    expect(functions.length > 0).toBe(offersFunctions);
  });
});
