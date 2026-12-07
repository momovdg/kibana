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

describe('SET in the editor', () => {
  const editor = createEditor();

  it('is written from its name to its end by choosing suggestions', async () => {
    expect(await editor.choose('▮', 'SET', 'unmapped_fields', 'LOAD')).toBe(
      'SET unmapped_fields = "LOAD";▮'
    );
  });

  it('lists the settings, and shows the ones that what is typed can still be', async () => {
    const { labels } = await editor.at('SET ▮');

    expect(labels).toEqual([
      'approximation',
      'column_metadata',
      'exemplars',
      'time_series_reduce_per_index',
      'unmapped_fields',
      'wildcards_match_datasets',
      'wildcards_match_views',
    ]);
    expect((await editor.typing('SET un▮')).shown).toEqual(['unmapped_fields']);
  });

  it('writes a setting with its symbol, and offers the symbol where it is missing', async () => {
    expect((await editor.at('SET ▮')).accept('unmapped_fields')).toBe('SET unmapped_fields = ▮');
    expect((await editor.at('SET unmapped_fields ▮')).labels).toEqual(['=']);
  });

  it('lists the values of the setting that is written, with or without the quote', async () => {
    const values = ['DEFAULT', 'LOAD', 'LOAD_ALL', 'NULLIFY'];

    expect((await editor.at('SET unmapped_fields = ▮')).labels).toEqual(values);
    expect((await editor.at('SET unmapped_fields = "▮')).labels).toEqual(values);
    expect((await editor.at('SET approximation = ▮')).labels).toEqual(['false', 'true', '{ }']);
  });

  it('lists the keys a setting takes as options, and their values', async () => {
    expect((await editor.at('SET approximation = { ▮')).labels).toEqual([
      'confidence_level',
      'rows',
    ]);
    const rows = await editor.at('SET approximation = { "rows": ▮');

    // Numbers are listed by their size, whatever they are called.
    expect(rows.labels).toEqual(['100K rows', '500K rows', '1M rows']);
    expect(rows.accept('1M rows')).toBe('SET approximation = { "rows": 1000000▮');
    expect((await editor.at('SET approximation = { "confidence_level": ▮')).labels).toEqual([
      'Exploratory',
      'Standard',
      'High precision',
    ]);
  });

  it('ends with its symbol, and then a query can start', async () => {
    expect((await editor.at('SET unmapped_fields = "LOAD" ▮')).labels).toEqual([';']);
    expect((await editor.at('SET unmapped_fields = "LOAD"; ▮')).labels).toEqual(
      expect.arrayContaining(['FROM', 'TS', 'SET'])
    );
  });

  it('changes what the query after it can read: a field no index has is loaded', async () => {
    const loading = 'SET unmapped_fields = "LOAD"; FROM logs | WHERE nowhere == 1 | KEEP ▮';

    expect((await editor.at(loading)).labels).toEqual(
      [...fieldsOf('logs'), 'nowhere'].sort((a, b) => a.localeCompare(b))
    );
    expect((await editor.at('FROM logs | WHERE nowhere == 1 | KEEP ▮')).labels).toEqual(
      fieldsOf('logs')
    );
  });
  it('goes on with the keys not written yet, and ends once its options are closed', async () => {
    expect((await editor.at('SET approximation = { "rows": 100000, ▮')).labels).toEqual([
      'confidence_level',
    ]);
    expect((await editor.at('SET approximation = { "rows": 100000 } ▮')).labels).toEqual([';']);
    expect(
      await editor.choose(
        'SET approximation = ▮',
        '{ }',
        'rows',
        '1M rows',
        ',',
        'confidence_level'
      )
    ).toBe('SET approximation = { "rows": 1000000, "confidence_level": ▮ };');
    expect(
      (await editor.at('SET approximation = { "rows": 1000000, "confidence_level": 0.9 ▮ };'))
        .labels
    ).toEqual(['}']);
    expect((await editor.at('SET approximation = ▮')).accept('{ }')).toBe(
      'SET approximation = { ▮ };'
    );
  });

  it('routes a query to projects where there are projects', async () => {
    const serverless = createEditor({ isServerless: true });
    const { labels, accept } = await serverless.at('SET project_routing = ▮');

    expect((await serverless.at('SET ▮')).labels).toContain('project_routing');
    expect((await editor.at('SET ▮')).labels).not.toContain('project_routing');
    expect(labels).toEqual(['_alias:_origin', '_alias:*']);
    expect(accept('_alias:*')).toBe('SET project_routing = "_alias:*";▮');
  });

  it('is not offered once a query is bound to a name', async () => {
    const afterBinding = (await editor.at('LET a = (FROM logs); ▮')).ofKind('Method');

    expect(afterBinding).toEqual(['FROM', 'LET', 'PROMQL', 'ROW', 'SHOW', 'TS']);
  });

  it('reads the name of a setting in either case', async () => {
    expect((await editor.at('SET UNMAPPED_FIELDS = ▮')).labels).toEqual(
      (await editor.at('SET unmapped_fields = ▮')).labels
    );
    expect((await editor.at('SET Unmapped_Fields▮')).labels).toEqual(['=']);
  });

  it('offers the values of a setting by what the setting is', async () => {
    expect((await editor.at('SET project_routing = ▮')).labels).toEqual([
      '_alias:_origin',
      '_alias:*',
    ]);
  });

  it('proposes both values of a setting that is on or off', async () => {
    expect((await editor.at('SET column_metadata = ▮')).labels).toEqual(['false', 'true']);
    expect((await editor.at('SET wildcards_match_views = ▮')).labels).toEqual(['false', 'true']);
    expect(await editor.choose('SET column_metadata = ▮', 'true')).toBe(
      'SET column_metadata = true;▮'
    );
  });
});
