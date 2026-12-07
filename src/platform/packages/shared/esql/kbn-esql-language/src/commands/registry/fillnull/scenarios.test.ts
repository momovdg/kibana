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

describe('FILLNULL in the editor', () => {
  const editor = createEditor();

  it('is written from its name to its end by choosing suggestions, the value typed', async () => {
    const valued = (await editor.choose('FROM logs | ▮', 'FILLNULL')).replace('▮', '0 ▮');

    expect(await editor.choose(valued, 'ON', 'bytes', ',', 'status', '|')).toBe(
      'FROM logs | FILLNULL 0 ON bytes, status | ▮'
    );
  });

  it('proposes the values that are words, and places to type one', async () => {
    expect((await editor.at('FROM logs | FILLNULL ▮')).labels).toEqual([
      'Insert number placeholder',
      'Insert value placeholder',
      'DEFAULT',
      'false',
      'NULL',
      'true',
    ]);
  });

  it('asks for the columns after a value', async () => {
    expect((await editor.at('FROM logs | FILLNULL 0 ▮')).labels).toEqual(['ON']);
    expect((await editor.at('FROM logs | FILLNULL "none" ▮')).labels).toEqual(['ON']);
  });

  it('fills every column, or the ones listed, each once', async () => {
    expect((await editor.at('FROM logs | FILLNULL 0 ON ▮')).labels).toEqual(['All (*)', ...LOGS]);
    expect((await editor.at('FROM logs | FILLNULL 0 ON bytes, ▮')).labels).toEqual([
      'All (*)',
      ...LOGS.filter((name) => name !== 'bytes'),
    ]);
    expect((await editor.at('FROM logs | FILLNULL 0 ON ▮')).accept('All (*)')).toBe(
      'FROM logs | FILLNULL 0 ON *▮'
    );
  });

  it('offers a control for the value where the editor is in a dashboard', async () => {
    const inDashboard = createEditor({ controls: [] });

    expect((await inDashboard.at('FROM logs | FILLNULL ▮')).labels).toContain('Create control');
    expect((await editor.at('FROM logs | FILLNULL ▮')).labels).not.toContain('Create control');
  });
  it('leaves a value to type over where it proposes none', async () => {
    const { accept } = await editor.at('FROM logs | FILLNULL ▮');

    expect(accept('Insert number placeholder')).toBe('FROM logs | FILLNULL ▮0');
    expect(accept('Insert value placeholder')).toBe('FROM logs | FILLNULL "▮value"');
    expect(accept('DEFAULT')).toBe('FROM logs | FILLNULL DEFAULT ▮');
  });
  it('goes on right against a pattern: no column completes it', async () => {
    const afterPattern = await editor.at('FROM logs | FILLNULL 0 ON st*▮');

    expect(afterPattern.shown).toEqual(['New line ⏎', '|', ',']);
    expect(afterPattern.accept(',')).toBe('FROM logs | FILLNULL 0 ON st*, ▮');
    expect(afterPattern.accept('|')).toBe('FROM logs | FILLNULL 0 ON st* | ▮');
    expect((await editor.at('FROM logs | FILLNULL 0 ON bytes, *.ip▮')).shown).toEqual([
      'New line ⏎',
      '|',
      ',',
    ]);
    // `*` alone stands for them all: nothing is listed after it.
    expect((await editor.at('FROM logs | FILLNULL 0 ON *▮')).shown).toEqual(['New line ⏎', '|']);
  });

  it('lists no other column once all of them are filled', async () => {
    expect((await editor.at('FROM logs | FILLNULL 0 ON * ▮')).labels).toEqual(['New line ⏎', '|']);
    expect((await editor.at('FROM logs | FILLNULL 0 ON bytes ▮')).labels).toEqual([
      'New line ⏎',
      '|',
      ',',
    ]);
  });
});
