/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { fieldsOf } from '../../../__tests__/editor/cluster';
import { createEditor } from '../../../__tests__/editor/editor';

// The queries Kibana recommends for any source, offered where the query is only a source.
const RECOMMENDED = [
  'Search all fields',
  'Aggregate with STATS',
  'Calculate the event rate',
  'Create 5 minute time buckets with EVAL',
  'Create a conditional with CASE',
  'Create a date histogram',
  'Detect change points',
  'Identify patterns',
  'Sort by time',
  'Total count vs count last hour',
];

const SOURCES = [
  'all_logs',
  'articles',
  'hosts',
  'hosts_source',
  'logs',
  'logs-archive',
  'metrics',
];
const SUBQUERIES = ['(FROM ...)', '(ROW ...)', '(TS ...)'];

describe('FROM in the editor', () => {
  const editor = createEditor();

  it('is written from nothing to its end by choosing suggestions', async () => {
    expect(
      await editor.choose('▮', 'FROM', 'logs', ',', 'logs-archive', 'METADATA', '_id', '|')
    ).toBe('FROM logs, logs-archive METADATA _id | ▮');
  });

  it('lists the sources there are, whatever their kind, but for a hidden index', async () => {
    expect((await editor.at('FROM ▮')).labels).toEqual([...SUBQUERIES, ...SOURCES]);
  });

  it('shows the sources that what is typed can still be', async () => {
    expect((await editor.typing('FROM l▮')).shown).toEqual(['logs', 'logs-archive', 'all_logs']);
    expect((await editor.typing('FROM logs-▮')).shown).toEqual(['logs-archive']);
  });

  it('reads a source once', async () => {
    expect((await editor.at('FROM logs, ▮')).labels).toEqual([
      ...SUBQUERIES,
      ...SOURCES.filter((name) => name !== 'logs'),
    ]);
  });

  it('goes on after a source: its metadata, the end, another source, a query to start from', async () => {
    const { labels } = await editor.at('FROM logs ▮');

    expect(labels.slice(0, 4)).toEqual(['METADATA', 'New line ⏎', '|', ',']);
    expect(labels).toContain('Aggregate with STATS');
  });

  it('keeps a longer name on offer next to what follows a shorter one', async () => {
    const { labels } = await editor.at('FROM logs▮');

    // The end, and what follows `logs`, in front of the longer name; then Kibana's queries.
    expect(labels.filter((label) => !RECOMMENDED.includes(label))).toEqual([
      'METADATA',
      'New line ⏎',
      '|',
      ',',
      'logs-archive',
    ]);
  });

  it('writes a query to start from on the line after the source', async () => {
    const started = (await editor.at('FROM logs▮')).accept('Aggregate with STATS');

    expect(started.startsWith('FROM logs\n| STATS count = COUNT(*')).toBe(true);
  });

  it('leaves no space at the end of the line of the source, where one was typed', async () => {
    const started = (await editor.at('FROM logs ▮')).accept('Aggregate with STATS');

    expect(started.startsWith('FROM logs\n| STATS count = COUNT(*')).toBe(true);
  });

  it('lists the fields kept about each document, each once', async () => {
    const { labels } = await editor.at('FROM logs METADATA ▮');

    expect(labels).toEqual([
      '_class',
      '_id',
      '_ignored',
      '_index',
      '_index_mode',
      '_name',
      '_score',
      '_size',
      '_slice',
      '_source',
      '_version',
    ]);
    expect((await editor.at('FROM logs METADATA _id, ▮')).labels).toEqual(
      labels.filter((name) => name !== '_id')
    );
    expect((await editor.at('FROM logs METADATA _id ▮')).labels).toEqual(['New line ⏎', '|', ',']);
  });

  it('reads from a query in brackets, which is offered what any query is', async () => {
    expect((await editor.at('FROM (▮')).labels).toEqual(['FROM', 'ROW', 'TS']);
    expect((await editor.at('FROM logs, (FROM logs-archive | KEEP ▮')).labels).toEqual(
      fieldsOf('logs-archive')
    );
    expect(
      (await editor.at('FROM (FROM logs | WHERE status == 200) ▮')).labels.slice(0, 4)
    ).toEqual(['METADATA', 'New line ⏎', '|', ',']);
  });

  it('offers nothing inside a name in quotes', async () => {
    expect((await editor.at('FROM "▮')).labels).toEqual([]);
  });

  it('offers the queries Kibana recommends for the source', async () => {
    const recommending = createEditor({
      recommendedQueries: {
        logs: [{ name: 'Slow requests', query: 'FROM logs | WHERE duration > 1' }],
      },
    });

    expect((await recommending.at('FROM logs ▮')).labels).toContain('Slow requests');
    expect((await recommending.at('FROM articles ▮')).labels).not.toContain('Slow requests');
  });

  it('offers a recommended query that stands alone as the whole query, with what Kibana says of it', async () => {
    const recommending = createEditor({
      recommendedQueries: {
        logs: [
          { name: 'Slow requests', query: 'FROM logs | WHERE duration > 1' },
          {
            name: 'Errors by host',
            query: 'FROM logs | WHERE status >= 500 | STATS COUNT(*) BY host.name',
            description: 'Counts the failed requests of each host',
            isStandalone: true,
          },
        ],
      },
    });
    const { item, accept } = await recommending.at('FROM logs ▮');

    // A query that goes on from the source is written after it.
    expect(accept('Slow requests')).toBe('FROM logs\n| WHERE duration > 1▮');
    expect(item('Slow requests').command).toBeUndefined();
    // One that stands alone writes nothing: the editor is told to put it in place of the query.
    expect(accept('Errors by host')).toBe('FROM logs▮');
    expect(item('Errors by host')).toMatchObject({
      text: '',
      documentation: { value: 'Counts the failed requests of each host' },
      command: {
        id: 'esql.recommendedQuery.accept',
        arguments: [
          {
            queryLabel: 'Errors by host',
            queryText: 'FROM logs\n  | WHERE status >= 500\n  | STATS COUNT(*) BY host.name',
          },
        ],
      },
    });
  });

  it('reads a query in brackets as a source, among others', async () => {
    expect((await editor.at('FROM ▮')).accept('(FROM ...)')).toBe('FROM (FROM ▮)');
    expect((await editor.at('FROM (FROM logs | WHERE status == 200), ▮')).labels).toEqual([
      ...SUBQUERIES,
      ...SOURCES,
    ]);
  });

  it('does not offer again what is written after the cursor', async () => {
    expect((await editor.at('FROM logs ▮METADATA _id')).labels).not.toContain('METADATA');
  });

  describe('an integration', () => {
    const integrating = createEditor({
      integrations: { nginx: { title: 'Nginx', dataStreams: ['nginx.access', 'nginx.error'] } },
    });

    it('is listed among the sources by its title, and written by its name', async () => {
      const { labels } = await integrating.at('FROM ▮');

      expect(labels).toEqual([...SUBQUERIES, ...SOURCES, 'Nginx']);
    });

    it('stands for its data streams, offered once its name is written', async () => {
      expect((await integrating.at('FROM nginx▮')).labels).toEqual(['nginx.access', 'nginx.error']);
    });
  });

  describe('where there are views and datasets', () => {
    const reading = createEditor({
      views: [
        { name: 'my_saved_view', query: 'FROM logs | LIMIT 10' },
        { name: 'my-view', query: 'FROM metrics' },
      ],
      datasets: [
        { name: 'my_dataset', data_source: 'prod_s3_logs', resource: 's3://logs-bucket/*.parquet' },
      ],
    });

    it('lists them among the sources, each of its own kind', async () => {
      const offered = await reading.at('FROM ▮');

      expect(offered.labels).toEqual([
        ...SUBQUERIES,
        ...SOURCES,
        'my_dataset',
        'my_saved_view',
        'my-view',
      ]);
      expect(offered.item('my_saved_view').detail).toBe('View');
      expect(offered.item('my_dataset').detail).toBe('Dataset');
    });

    it('offers them while their name is typed, and writes one with a dash as it is', async () => {
      expect((await reading.typing('FROM my_▮')).shown).toEqual(['my_dataset', 'my_saved_view']);
      expect((await reading.at('FROM ▮')).accept('my-view')).toBe('FROM my-view▮');
    });
  });

  it('offers nothing of the command right against the `::` of a selector', async () => {
    expect((await editor.at('FROM logs::▮')).labels).not.toContain('METADATA');
  });

  it('proposes no query to go on with while a word is typed after the sources', async () => {
    const QUERIES = ['Search all fields', 'Aggregate with STATS'];

    expect((await editor.at('FROM logs MET▮')).labels).not.toEqual(expect.arrayContaining(QUERIES));
    expect((await editor.at('FROM logs METADATA▮')).labels).toEqual([
      'METADATA',
      'New line ⏎',
      '|',
      ',',
    ]);
    // Once the source is whole, and after a space, they are proposed.
    expect((await editor.at('FROM logs▮')).labels).toContain('Search all fields');
    expect((await editor.at('FROM logs ▮')).labels).toContain('Search all fields');
  });
});
