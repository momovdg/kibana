/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { createEditor } from '../../../__tests__/editor/editor';

const TEXTS = ['agent', 'author', 'body', 'title', 'url'];

describe('URI_PARTS in the editor', () => {
  const editor = createEditor();

  it('is written from its name to its end by choosing suggestions', async () => {
    expect(await editor.choose('FROM articles | ▮', 'URI_PARTS', 'col0', 'url', '|')).toBe(
      'FROM articles | URI_PARTS col0 = url | ▮'
    );
  });

  it('starts with a name for what it reads out', async () => {
    expect((await editor.at('FROM articles | URI_PARTS ▮')).labels).toEqual(['col0']);
    expect((await editor.at('FROM articles | URI_PARTS parts ▮')).labels).toEqual(['=']);
  });

  it('reads a column that holds text', async () => {
    expect((await editor.at('FROM articles | URI_PARTS parts = ▮')).labels).toEqual(TEXTS);
  });

  it('ends after the column, typed in full or followed by a space', async () => {
    expect((await editor.at('FROM articles | URI_PARTS parts = url ▮')).labels).toEqual([
      'New line ⏎',
      '|',
    ]);
    expect((await editor.at('FROM articles | URI_PARTS parts = url▮')).labels).toEqual([
      'New line ⏎',
      '|',
    ]);
  });

  it('gives the next command the parts, under the name', async () => {
    const { shown } = await editor.typing('FROM articles | URI_PARTS parts = url | KEEP par▮');

    expect(shown).toEqual(expect.arrayContaining(['parts.domain', 'parts.path', 'parts.query']));
    expect(shown.every((label) => label.startsWith('parts.'))).toBe(true);
  });
});
