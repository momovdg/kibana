/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { createEditor } from '../../../__tests__/editor/editor';

describe('TS_INFO in the editor', () => {
  const editor = createEditor();

  it('comes after a source of time series only', async () => {
    expect((await editor.at('TS metrics | ▮')).labels).toContain('TS_INFO');
    expect((await editor.at('FROM logs | ▮')).labels).not.toContain('TS_INFO');
  });

  it('takes nothing after its name', async () => {
    expect((await editor.at('TS metrics | TS_INFO ▮')).labels).toEqual(['New line ⏎', '|']);
  });

  it('leaves the next command what it says of each series', async () => {
    const { labels } = await editor.at('TS metrics | TS_INFO | KEEP ▮');

    expect(labels).toEqual([
      'data_stream',
      'dimension_fields',
      'dimensions',
      'field_type',
      'metric_name',
      'metric_type',
      'unit',
    ]);
  });
});
