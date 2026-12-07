/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { createEditor } from '../editor';

describe('what is written around the cursor', () => {
  const editor = createEditor();

  // A symbol written against the word before it is the user's way to write it: what follows
  // comes against it too. A comma always has a space after it.
  it.each([
    ['FROM logs | EVAL x=▮', 'bytes', 'FROM logs | EVAL x=bytes ▮'],
    ['FROM logs | EVAL x =▮', 'bytes', 'FROM logs | EVAL x = bytes ▮'],
    ['FROM logs | WHERE status==▮', 'bytes', 'FROM logs | WHERE status==bytes ▮'],
    ['FROM logs | WHERE status ==▮', 'bytes', 'FROM logs | WHERE status == bytes ▮'],
    ['PROMQL index=▮', 'metrics', 'PROMQL index=metrics▮'],
    ['PROMQL index=metrics col0=▮', 'cpu', 'PROMQL index=metrics col0=(cpu)▮'],
    ['SET unmapped_fields=▮', 'LOAD', 'SET unmapped_fields="LOAD";▮'],
    ['FROM logs | KEEP bytes,▮', 'status', 'FROM logs | KEEP bytes, status▮'],
  ])('follows how a symbol is written: %s', async (query, label, written) => {
    expect(await editor.choose(query, label)).toBe(written);
  });

  // A text that is still open is not a value yet: no comma follows what is typed in it.
  it.each([
    'FROM logs | WHERE MATCH(message, "foo ▮")',
    'FROM logs | WHERE MATCH(message, "foo ▮',
    'FROM logs | EVAL x = CONCAT("a ▮", message)',
  ])('offers no comma in a text that is being typed: %s', async (query) => {
    expect((await editor.typing(query)).shown).not.toContain(',');
  });

  // The text is the value being written: nothing is offered that would be written over it.
  it.each([
    'FROM logs | WHERE KQL("status: ▮',
    'FROM logs | WHERE message == "a ▮',
    'FROM logs | WHERE message LIKE "▮',
    'FROM logs | EVAL x = "a ▮',
    'FROM logs | SORT message, "a ▮',
    'FROM logs | STATS a = COUNT() BY "a ▮',
  ])('offers nothing in place of a text that is being typed: %s', async (query) => {
    expect((await editor.at(query)).labels).toEqual([]);
  });

  it('offers what a map takes in a text of it: that takes the place of the text', async () => {
    const query = 'FROM logs | WHERE MATCH(message, "a", {"operator": "▮';
    const { labels, accept } = await editor.at(query);

    expect(labels).toEqual(['Insert value placeholder', 'AND', 'OR']);
    expect(accept('AND')).toBe('FROM logs | WHERE MATCH(message, "a", {"operator": "AND"▮');
  });

  it('takes a name that starts with @ as one word, which what is chosen takes the place of', async () => {
    for (const written of ['WHERE @t▮', 'KEEP @t▮', 'SORT @ti▮', 'EVAL x = @t▮']) {
      const typed = await editor.typing(`FROM logs | ${written}`);

      expect(typed.shown).toEqual(['@timestamp']);
      expect(typed.accept('@timestamp').replace(/ ?▮$/, '')).toBe(
        `FROM logs | ${written.replace(/@\w+▮/, '@timestamp')}`
      );
    }
  });
});
