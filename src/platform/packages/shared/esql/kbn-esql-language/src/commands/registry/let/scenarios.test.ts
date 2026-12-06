/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { createEditor } from '../../../__tests__/editor/editor';

describe('LET in the editor', () => {
  const editor = createEditor();

  it('is written from its name by choosing suggestions', async () => {
    expect(await editor.choose('▮', 'LET', 'subquery0', '(FROM ...)')).toBe(
      'LET subquery0 = (FROM ▮);'
    );
  });

  it('starts with a name for the query, and proposes one', async () => {
    expect((await editor.at('LET ▮')).labels).toEqual(['subquery0']);
    expect((await editor.at('LET recent ▮')).labels).toEqual(['=']);
  });

  it('takes a query in brackets, started by a command that reads', async () => {
    expect((await editor.at('LET recent = ▮')).labels).toEqual([
      '(FROM ...)',
      '(ROW ...)',
      '(TS ...)',
    ]);
  });

  it('offers the query in its brackets what any query is offered', async () => {
    expect((await editor.at('LET recent = (FROM logs | KEEP ▮')).labels).toEqual(
      (await editor.at('FROM logs | KEEP ▮')).labels
    );
  });

  it('makes the name a source for the query after it, with the columns it leaves', async () => {
    const bound = 'LET recent = (FROM logs | KEEP message, status);';

    expect((await editor.at(`${bound} FROM ▮`)).labels).toContain('recent');
    expect((await editor.at(`${bound} FROM recent | KEEP ▮`)).labels).toEqual([
      'message',
      'status',
    ]);
    expect((await editor.at('FROM ▮')).labels).not.toContain('recent');
  });
});
