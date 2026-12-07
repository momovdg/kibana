/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { createEditor } from '../editor';

describe('what an item says besides its label', () => {
  const editor = createEditor();

  it('is, for a column, its type, and that choosing it opens the suggestions again', async () => {
    const offered = await editor.at('FROM logs | KEEP ▮');

    expect(offered.item('bytes')).toEqual(
      expect.objectContaining({
        kind: 'Variable',
        text: 'bytes',
        detail: 'bytes (Long)',
        rangeToReplace: { start: 17, end: 17 },
      })
    );
    expect(offered.reopens('bytes')).toBe(true);
  });

  it('is, for a function, a call with its place to fill in', async () => {
    const offered = await editor.at('FROM logs | EVAL x = ▮');

    expect(offered.item('ABS')).toEqual(
      expect.objectContaining({ kind: 'Function', text: 'ABS($0)', asSnippet: true })
    );
  });

  it('is, for the end of a command, a new line and a pipe', async () => {
    const offered = await editor.at('FROM logs | LIMIT 10 ▮');

    expect(offered.item('|')).toEqual(expect.objectContaining({ text: '| ' }));
    expect(offered.item('New line ⏎').text).toBe('\n');
  });

  it('is listed in full by dump, one to a line', async () => {
    const lines = (await editor.dump('FROM logs | SORT bytes ▮')).split('\n');

    expect(lines.slice(0, 2)).toEqual([
      expect.stringMatching(/^ASC \| .*text="ASC /),
      expect.stringMatching(/^DESC \| .*text="DESC /),
    ]);
  });
});

describe('the fields Kibana recommends', () => {
  it('come first among the columns of the indices they are recommended for', async () => {
    const recommending = createEditor({ recommendedFields: [{ name: 'bytes', pattern: 'logs' }] });

    expect((await recommending.at('FROM logs | KEEP ▮')).labels[0]).toBe('bytes');
    expect((await recommending.at('FROM articles | KEEP ▮')).labels[0]).toBe('agent');
  });
});
