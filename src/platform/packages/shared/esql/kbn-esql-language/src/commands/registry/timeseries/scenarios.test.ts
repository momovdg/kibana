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

describe('TS in the editor', () => {
  const editor = createEditor();

  it('is written from nothing to its end by choosing suggestions', async () => {
    expect(await editor.choose('▮', 'TS', 'metrics')).toBe('TS metrics▮');
    expect(await editor.choose('TS metrics ▮', 'METADATA', '_index', '|')).toBe(
      'TS metrics METADATA _index | ▮'
    );
  });

  it('lists the indices that hold time series, and no other', async () => {
    expect((await editor.at('TS ▮')).labels).toEqual(['metrics']);
  });

  it('goes on after an index: its metadata or the end, no comma once all are listed', async () => {
    expect((await editor.at('TS metrics ▮')).labels).toEqual(['METADATA', 'New line ⏎', '|']);
    expect((await editor.at('TS metrics▮')).labels).toEqual(['METADATA', 'New line ⏎', '|']);
  });

  it('lists the fields kept about each document', async () => {
    expect((await editor.at('TS metrics METADATA ▮')).labels).toEqual(
      (await editor.at('FROM logs METADATA ▮')).labels
    );
  });

  it('gives the query the columns of the index, and the commands for time series', async () => {
    expect((await editor.at('TS metrics | KEEP ▮')).labels).toEqual(fieldsOf('metrics'));
    expect((await editor.at('TS metrics | ▮')).labels).toContain('TS_INFO');
  });
});
