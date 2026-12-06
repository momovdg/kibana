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

describe('MV_EXPAND in the editor', () => {
  const editor = createEditor();

  it('is written from its name to its end by choosing suggestions', async () => {
    expect(await editor.choose('FROM logs | ▮', 'MV_EXPAND', 'host.name', '|')).toBe(
      'FROM logs | MV_EXPAND host.name | ▮'
    );
  });

  it('takes one column of the query', async () => {
    expect((await editor.at('FROM logs | MV_EXPAND ▮')).labels).toEqual(fieldsOf('logs'));
    expect((await editor.at('FROM logs | MV_EXPAND host.name ▮')).labels).toEqual([
      'New line ⏎',
      '|',
    ]);
  });

  it('shows the columns that what is typed can still be, and ends after one typed in full', async () => {
    expect((await editor.typing('FROM logs | MV_EXPAND ho▮')).shown).toEqual(['host.name']);
    expect((await editor.at('FROM logs | MV_EXPAND host.name▮')).labels).toEqual([
      'New line ⏎',
      '|',
    ]);
  });
});
