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

const LOGS = fieldsOf('logs');

describe('KEEP in the editor', () => {
  const editor = createEditor();

  it('is written from its name to its end by choosing suggestions', async () => {
    expect(
      await editor.choose('FROM logs | ▮', 'KEEP', 'message', ',', 'bytes', ',', 'status', '|')
    ).toBe('FROM logs | KEEP message, bytes, status | ▮');
  });

  it('lists the columns of the query, in their order', async () => {
    expect((await editor.at('FROM logs | KEEP ▮')).labels).toEqual(LOGS);
  });

  it('lists a column once', async () => {
    const { labels } = await editor.at('FROM logs | KEEP message, bytes, ▮');

    expect(labels).toEqual(LOGS.filter((name) => name !== 'message' && name !== 'bytes'));
  });

  it('leaves out a column that is listed after the cursor', async () => {
    expect((await editor.at('FROM logs | KEEP ▮, message')).labels).not.toContain('message');
  });

  it('shows the columns that what is typed can still be', async () => {
    const { shown, accept } = await editor.typing('FROM logs | KEEP message, st▮');

    expect(shown).toEqual(['status']);
    expect(accept('status')).toBe('FROM logs | KEEP message, status▮');
  });

  it('goes on after a column that is typed in full, or after a space', async () => {
    expect((await editor.at('FROM logs | KEEP message▮')).labels).toEqual(['New line ⏎', '|', ',']);
    expect((await editor.at('FROM logs | KEEP message ▮')).labels).toEqual([
      'New line ⏎',
      '|',
      ',',
    ]);
  });

  it('writes the comma against the column, wherever the cursor was', async () => {
    expect((await editor.at('FROM logs | KEEP message▮')).accept(',')).toBe(
      'FROM logs | KEEP message, ▮'
    );
    expect((await editor.at('FROM logs | KEEP message ▮')).accept(',')).toBe(
      'FROM logs | KEEP message, ▮'
    );
  });

  it('offers no comma once every column is listed', async () => {
    const { labels } = await editor.at('FROM logs | KEEP bytes, message | KEEP bytes, message ▮');

    expect(labels).toEqual(['New line ⏎', '|']);
  });

  it('keeps a longer name on offer next to what follows a shorter one', async () => {
    const { labels } = await editor.at('FROM logs | EVAL status_text = "ok" | KEEP status▮');

    expect(labels).toEqual(expect.arrayContaining(['status_text', '|', ',']));
  });

  it('writes a name that needs quoting in quotes', async () => {
    const { accept } = await editor.at('FROM logs | STATS SUM(bytes) | KEEP ▮');

    expect(accept('SUM(bytes)')).toBe('FROM logs | STATS SUM(bytes) | KEEP `SUM(bytes)`▮');
  });

  it('offers nothing where no query gives it columns', async () => {
    expect((await editor.at('FROM no_such_index | KEEP ▮')).labels).toEqual([]);
  });

  it('takes a pattern as written: what follows it is offered, and no column in its place', async () => {
    expect((await editor.at('FROM logs | KEEP by*▮')).labels).toEqual(['New line ⏎', '|', ',']);
    expect((await editor.at('FROM logs | KEEP ▮')).labels).not.toContain('*');
  });
});
