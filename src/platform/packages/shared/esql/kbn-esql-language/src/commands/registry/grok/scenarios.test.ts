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

describe('GROK in the editor', () => {
  const editor = createEditor();

  it('is written from its name to its end by choosing suggestions', async () => {
    expect(
      await editor.choose(
        'FROM logs | ▮',
        'GROK',
        'message',
        '"%{WORD:firstWord}"',
        ',',
        '"%{WORD:nextWord}"',
        '|'
      )
    ).toBe('FROM logs | GROK message "%{WORD:firstWord}", "%{WORD:nextWord}" | ▮');
  });

  it('reads a column that holds text', async () => {
    expect((await editor.at('FROM logs | GROK ▮')).labels).toEqual(['host.name', 'message']);
  });

  it('takes one pattern after another', async () => {
    expect((await editor.at('FROM logs | GROK message ▮')).labels).toEqual(['"%{WORD:firstWord}"']);
    expect((await editor.at('FROM logs | GROK message "%{WORD:verb}" ▮')).labels).toEqual([
      'New line ⏎',
      '|',
      ',',
    ]);
    expect((await editor.at('FROM logs | GROK message "%{WORD:verb}", ▮')).labels).toEqual([
      '"%{WORD:nextWord}"',
    ]);
  });

  it('gives the next command a column for each name in the patterns', async () => {
    expect((await editor.at('FROM logs | GROK message "%{WORD:verb}" | KEEP ▮')).labels).toEqual([
      ...fieldsOf('logs'),
      'verb',
    ]);
  });
});
