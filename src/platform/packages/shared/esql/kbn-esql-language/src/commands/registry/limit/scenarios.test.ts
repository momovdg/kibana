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

describe('LIMIT in the editor', () => {
  const editor = createEditor();

  it('is written from its name to its end by choosing suggestions', async () => {
    expect(await editor.choose('FROM logs | ▮', 'LIMIT', '100', '|')).toBe(
      'FROM logs | LIMIT 100 | ▮'
    );
    expect(await editor.choose('FROM logs | ▮', 'LIMIT', '10', 'BY', 'host.name', '|')).toBe(
      'FROM logs | LIMIT 10 BY host.name | ▮'
    );
  });

  it('proposes a few sizes', async () => {
    expect((await editor.at('FROM logs | LIMIT ▮')).labels).toEqual(['10', '100', '1000']);
  });

  it('goes on after a number, typed in full or followed by a space', async () => {
    expect((await editor.at('FROM logs | LIMIT 25 ▮')).labels).toEqual(['BY', 'New line ⏎', '|']);
    expect((await editor.at('FROM logs | LIMIT 25▮')).labels).toEqual(['BY', 'New line ⏎', '|']);
  });

  it('keeps the longer sizes on offer next to what follows a shorter one', async () => {
    expect((await editor.at('FROM logs | LIMIT 10▮')).labels).toEqual([
      'BY',
      'New line ⏎',
      '|',
      '100',
      '1000',
    ]);
  });

  it('offers nothing after what is no number', async () => {
    expect((await editor.at('FROM logs | LIMIT ten ▮')).labels).toEqual([]);
    expect((await editor.at('FROM logs | LIMIT -▮')).labels).toEqual([]);
  });

  it('limits by columns and what is computed from them', async () => {
    const { labels, ofKind } = await editor.at('FROM logs | LIMIT 10 BY ▮');

    expect(labels).toEqual(expect.arrayContaining(['host.name', 'status']));
    expect(ofKind('Function')).not.toContain('AVG');
  });
  it('limits by several columns, each once', async () => {
    expect((await editor.at('FROM logs | LIMIT 10 BY host.name, ▮')).ofKind('Variable')).toEqual(
      fieldsOf('logs').filter((name) => name !== 'host.name')
    );
  });
});
