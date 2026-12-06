/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { createEditor } from '../../../__tests__/editor/editor';

describe('SHOW in the editor', () => {
  const editor = createEditor();

  it('is written from its name to its end by choosing suggestions', async () => {
    expect(await editor.choose('▮', 'SHOW', 'INFO', '|')).toBe('SHOW INFO | ▮');
  });

  it('shows the one thing there is to show, whatever the case it is typed in', async () => {
    expect((await editor.at('SHOW ▮')).labels).toEqual(['INFO']);
    expect((await editor.typing('SHOW in▮')).shown).toEqual(['INFO']);
  });

  it('offers nothing after a word it does not know', async () => {
    expect((await editor.at('SHOW nothing ▮')).labels).toEqual([]);
  });

  it('gives the next command what it shows', async () => {
    expect((await editor.at('SHOW INFO | KEEP ▮')).labels).toEqual(['date', 'hash', 'version']);
  });
});
