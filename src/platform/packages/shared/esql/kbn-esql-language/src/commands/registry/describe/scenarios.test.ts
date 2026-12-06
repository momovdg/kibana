/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { createEditor } from '../../../__tests__/editor/editor';

describe('DESCRIBE in the editor', () => {
  const editor = createEditor();

  it('takes nothing after its name', async () => {
    expect((await editor.at('FROM logs | DESCRIBE ▮')).labels).toEqual(['New line ⏎', '|']);
    expect(await editor.choose('FROM logs | ▮', 'DESCRIBE', '|')).toBe('FROM logs | DESCRIBE | ▮');
  });

  it('leaves the next command what it says of each column, and none of the query', async () => {
    const { labels } = await editor.at('FROM logs | DESCRIBE | KEEP ▮');

    expect(labels).toEqual([
      'description',
      'field',
      'interval',
      'metric_type',
      'name',
      'origin',
      'role',
      'time_zone',
      'type',
      'unit',
    ]);
  });
});
