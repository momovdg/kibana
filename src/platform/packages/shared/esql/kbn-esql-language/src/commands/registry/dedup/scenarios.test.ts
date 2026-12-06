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

describe('DEDUP in the editor', () => {
  const editor = createEditor();

  it('takes nothing after its name', async () => {
    expect((await editor.at('FROM logs | DEDUP ▮')).labels).toEqual(['New line ⏎', '|']);
  });

  it('leaves the columns as they are', async () => {
    expect((await editor.at('FROM logs | DEDUP | KEEP ▮')).labels).toEqual(fieldsOf('logs'));
  });
});
