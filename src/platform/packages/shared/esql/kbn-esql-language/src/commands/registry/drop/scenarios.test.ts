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

describe('DROP in the editor', () => {
  const editor = createEditor();

  it('is written from its name to its end by choosing suggestions', async () => {
    expect(await editor.choose('FROM logs | ▮', 'DROP', 'message', ',', 'bytes', '|')).toBe(
      'FROM logs | DROP message, bytes | ▮'
    );
  });

  it('lists the columns of the query, each once', async () => {
    expect((await editor.at('FROM logs | DROP ▮')).labels).toEqual(LOGS);
    expect((await editor.at('FROM logs | DROP message, ▮')).labels).toEqual(
      LOGS.filter((name) => name !== 'message')
    );
  });

  it('lists only what the commands before it left', async () => {
    expect((await editor.at('FROM logs | KEEP message, bytes | DROP ▮')).labels).toEqual([
      'bytes',
      'message',
    ]);
  });

  it('shows the columns that what is typed can still be', async () => {
    const { shown, accept } = await editor.typing('FROM logs | DROP by▮ | LIMIT 5');

    expect(shown).toEqual(['bytes']);
    expect(accept('bytes')).toBe('FROM logs | DROP bytes▮ | LIMIT 5');
  });

  it('goes on after a column', async () => {
    expect((await editor.at('FROM logs | DROP message ▮')).labels).toEqual([
      'New line ⏎',
      '|',
      ',',
    ]);
  });

  it('takes a pattern as written: what follows it is offered, and no column in its place', async () => {
    expect((await editor.at('FROM logs | DROP by*▮')).labels).toEqual(['New line ⏎', '|', ',']);
  });
});
