/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { fieldsOf } from '../cluster';
import { createEditor } from '../editor';

const LOGS = fieldsOf('logs');
const ARTICLES = fieldsOf('articles');
const without = (names: string[], ...left: string[]) =>
  names.filter((name) => !left.includes(name));
const sorted = (names: string[]) => [...names].sort((a, b) => a.localeCompare(b));

/**
 * What each command does to the columns of a query, read where the next command lists them.
 * A row is the query so far, and the columns the command after it can name.
 */
const AFTER: Array<[query: string, columns: string[]]> = [
  // Reading
  ['FROM logs', LOGS],
  ['FROM all_logs', LOGS],
  ['FROM logs, logs-archive', [...LOGS, 'archived_by']],
  ['FROM logs*', [...LOGS, 'archived_by']],
  ['FROM logs METADATA _id, _score', [...LOGS, '_id', '_score']],
  ['TS metrics', fieldsOf('metrics')],
  ['ROW a = 1, b = "x"', ['a', 'b']],
  // Leaving out and renaming
  ['FROM logs | KEEP message, bytes', ['bytes', 'message']],
  ['FROM logs | DROP bytes, message', without(LOGS, 'bytes', 'message')],
  ['FROM logs | KEEP mess*, b*', ['bytes', 'message']],
  ['FROM logs | KEEP *.name, status', ['host.name', 'status']],
  ['FROM logs | DROP *.name, client*', without(LOGS, 'host.name', 'client.ip')],
  ['FROM logs | RENAME bytes AS size', [...without(LOGS, 'bytes'), 'size']],
  ['FROM logs | RENAME size = bytes', [...without(LOGS, 'bytes'), 'size']],
  ['FROM logs | MV_EXPAND host.name', LOGS],
  // Adding
  ['FROM logs | EVAL kb = bytes / 1024', [...LOGS, 'kb']],
  ['FROM logs | EVAL status = TO_STRING(status)', LOGS],
  ['FROM logs | DISSECT message "%{verb} %{path}"', [...LOGS, 'verb', 'path']],
  ['FROM logs | GROK message "%{WORD:verb}"', [...LOGS, 'verb']],
  ['FROM logs | CHANGE_POINT bytes ON @timestamp', [...LOGS, 'type', 'pvalue']],
  ['FROM logs | CHANGE_POINT bytes ON @timestamp AS kind, p', [...LOGS, 'kind', 'p']],
  ['FROM logs | INLINE STATS total = SUM(bytes) BY host.name', [...LOGS, 'total']],
  [
    'FROM logs | COMPLETION answer = message WITH { "inference_id": "my_completion" }',
    [...LOGS, 'answer'],
  ],
  // Adding from somewhere else
  ['FROM logs | LOOKUP JOIN hosts ON host.name', [...LOGS, 'cores', 'os', 'region']],
  ['FROM logs | ENRICH hosts_policy', [...LOGS, 'os', 'region']],
  ['FROM logs | ENRICH hosts_policy WITH os, where = region', [...LOGS, 'os', 'where']],
  // Replacing
  ['FROM logs | STATS total = SUM(bytes) BY host.name', ['host.name', 'total']],
  ['FROM logs | STATS SUM(bytes), c = COUNT(*) BY host = host.name', ['c', 'host', 'SUM(bytes)']],
  // Branching
  ['FROM logs | FORK (WHERE status == 200) (STATS c = COUNT(*))', [...LOGS, 'c', '_fork']],
  [
    'FROM logs | FORK (STATS c = COUNT(*) BY host.name) (STATS m = MAX(bytes))',
    ['c', 'host.name', 'm', '_fork'],
  ],
  // Reading what another query gives
  ['FROM (FROM logs | KEEP message), logs-archive', ['@timestamp', 'archived_by', 'message']],
  ['LET a = (FROM logs | KEEP message); FROM a', ['message']],
  ['SET unmapped_fields = "LOAD"; FROM logs', LOGS],
  ['SHOW INFO', ['date', 'hash', 'version']],
  ['PROMQL index=metrics step=5m r = (rate(requests[5m]))', ['r', 'step']],
  ['TS metrics | STATS m = MAX(cpu) BY host.name', ['host.name', 'm']],
  // Leaving the columns as they are
  [
    'FROM logs | SORT bytes | LIMIT 5 | WHERE status == 200 | SAMPLE 0.5 | FILLNULL 0 ON bytes',
    LOGS,
  ],
  // Adding what is read out of a column, or inferred from it
  [
    'FROM articles | RERANK "q" ON title WITH { "inference_id": "my_rerank" }',
    [...ARTICLES, '_score'],
  ],
  [
    'FROM articles | DENSE_VECTOR title WITH { "inference_id": "my_embedding" }',
    [...ARTICLES, 'title_dense_vector'],
  ],
  [
    'FROM articles | USER_AGENT ua = agent',
    [
      ...ARTICLES,
      ...['device.name', 'name', 'os.full', 'os.name', 'os.version', 'version'].map(
        (part) => `ua.${part}`
      ),
    ],
  ],
  [
    'FROM logs | IP_LOCATION geo = client.ip',
    [
      ...LOGS,
      ...[
        'city_name',
        'continent_name',
        'country_iso_code',
        'country_name',
        'location',
        'region_iso_code',
        'region_name',
      ].map((part) => `geo.${part}`),
    ],
  ],
  [
    'FROM articles | REGISTERED_DOMAIN d = url',
    [
      ...ARTICLES,
      ...['domain', 'registered_domain', 'subdomain', 'top_level_domain'].map(
        (part) => `d.${part}`
      ),
    ],
  ],
  [
    'FROM logs METADATA _id, _index, _score | FORK (WHERE status == 200) (WHERE status == 500) | FUSE',
    [...LOGS, '_fork', '_id', '_index', '_score'],
  ],
  // One after another
  ['FROM logs | EVAL a = 1, b = a + 1', [...LOGS, 'a', 'b']],
  ['FROM logs | EVAL a = 1 | STATS BY a', ['a']],
  ['FROM logs | STATS total = SUM(bytes) BY host.name | DROP total', ['host.name']],
  ['FROM logs | STATS t = SUM(bytes) BY host.name | RENAME t AS total', ['host.name', 'total']],
  ['FROM logs | KEEP message, bytes | EVAL x = 1 | DROP message', ['bytes', 'x']],
  [
    'FROM logs | LOOKUP JOIN hosts ON host.name | KEEP os, bytes | RENAME os AS system',
    ['bytes', 'system'],
  ],
  ['FROM logs | ENRICH hosts_policy ON host.name WITH os | STATS c = COUNT(*) BY os', ['c', 'os']],
  [
    'FROM logs | WHERE host.name == "a" | STATS c = COUNT(*) BY status | WHERE c > 10',
    ['c', 'status'],
  ],
  [
    'FROM logs | MV_EXPAND host.name | RENAME host.name AS host | DROP bytes',
    [...without(LOGS, 'host.name', 'bytes'), 'host'],
  ],
  [
    'FROM logs | EVAL kb = bytes / 1024 | KEEP kb, host.name | LOOKUP JOIN hosts ON host.name',
    ['kb', 'host.name', 'cores', 'os', 'region'],
  ],
  [
    'FROM logs | STATS total = SUM(bytes) BY host.name | ENRICH hosts_policy | DROP region',
    ['host.name', 'total', 'os'],
  ],
  [
    'FROM logs | DISSECT message "%{verb} %{path}" | STATS hits = COUNT(*) BY verb | EVAL share = hits / 100',
    ['verb', 'hits', 'share'],
  ],
];

describe('the columns a command leaves for the next one', () => {
  const editor = createEditor();
  const columnsAt = async (query: string) => sorted((await editor.at(query)).labels);

  describe.each(AFTER)('%s', (query, columns) => {
    it('are listed by the command after it', async () => {
      expect(await columnsAt(`${query} | KEEP ▮`)).toEqual(sorted(columns));
    });

    it('are the same with more of the query after the cursor', async () => {
      expect(await columnsAt(`${query} | KEEP ▮ | LIMIT 10`)).toEqual(sorted(columns));
    });

    // One query branches once.
    if (!query.includes('FORK')) {
      it('are the same in a branch', async () => {
        expect(await columnsAt(`${query} | FORK (KEEP ▮) (LIMIT 10)`)).toEqual(sorted(columns));
      });
    }
  });

  it('keep the type the command gave them', async () => {
    const operatorsAfter = async (query: string) => (await editor.at(query)).ofKind('Operator');
    const afterNumber = await operatorsAfter('FROM logs | WHERE status ▮');
    const afterText = await operatorsAfter('FROM logs | WHERE host.name ▮');

    expect(afterNumber).not.toEqual(afterText);
    expect(
      await operatorsAfter('FROM logs | EVAL status = TO_STRING(status) | WHERE status ▮')
    ).toEqual(afterText);
    expect(
      await operatorsAfter('FROM logs | LOOKUP JOIN hosts ON host.name | WHERE cores ▮')
    ).toEqual(afterNumber);
    expect(
      await operatorsAfter('FROM logs | STATS total = SUM(bytes) BY host.name | WHERE total ▮')
    ).toEqual(afterNumber);
    expect(
      await operatorsAfter('FROM logs | STATS total = SUM(bytes) BY host.name | WHERE host.name ▮')
    ).toEqual(afterText);
    expect(await operatorsAfter('FROM logs | RENAME bytes AS size | WHERE size ▮')).toEqual(
      afterNumber
    );
  });

  it('are read through a comment', async () => {
    expect(await columnsAt('FROM logs /* all of them */ | KEEP ▮')).toEqual(LOGS);
    expect((await editor.at('FROM logs // nothing is offered in a comment ▮')).labels).toEqual([]);
  });

  it('are those of the branch so far, inside it', async () => {
    expect(await columnsAt('FROM logs | FORK (EVAL x = 1 | KEEP ▮')).toEqual(
      sorted([...LOGS, 'x'])
    );
    expect(
      await columnsAt('FROM logs | STATS total = SUM(bytes) BY host.name | FORK (KEEP ▮')
    ).toEqual(['host.name', 'total']);
  });
});
