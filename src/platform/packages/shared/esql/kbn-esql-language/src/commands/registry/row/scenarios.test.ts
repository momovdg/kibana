/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { createEditor } from '../../../__tests__/editor/editor';

describe('ROW in the editor', () => {
  const editor = createEditor();

  it('is written from its name by choosing suggestions, the values typed', async () => {
    const named = await editor.choose('▮', 'ROW', 'col0');

    expect(named).toBe('ROW col0 = ▮');
    expect(await editor.choose(named.replace('▮', '1 ▮'), ',', 'col1')).toBe(
      'ROW col0 = 1, col1 = ▮'
    );
  });

  it('starts with a name or a function: there is no column to read', async () => {
    const { labels, ofKind } = await editor.at('ROW ▮');

    expect(labels[0]).toBe('col0');
    expect(ofKind('Function')).toContain('NOW');
    // The one name there is, is the one it makes up.
    expect(ofKind('Variable')).toEqual(['col0']);
  });

  it('does not read the names it defined itself', async () => {
    expect((await editor.at('ROW a = 1, b = ▮')).labels).not.toContain('a');
  });

  it('goes on after a value', async () => {
    expect((await editor.at('ROW a = 1 ▮')).labels).toEqual(
      expect.arrayContaining(['New line ⏎', '|', ',', '+'])
    );
  });

  it('gives the next command the names it defined', async () => {
    expect((await editor.at('ROW a = 1, b = "x" | EVAL c = ▮')).labels.slice(0, 2)).toEqual([
      'a',
      'b',
    ]);
  });
});
