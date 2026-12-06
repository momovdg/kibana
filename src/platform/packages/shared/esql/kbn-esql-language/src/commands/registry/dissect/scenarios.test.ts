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

describe('DISSECT in the editor', () => {
  const editor = createEditor();

  it('is written from its name to its end by choosing suggestions', async () => {
    expect(
      await editor.choose(
        'FROM logs | ▮',
        'DISSECT',
        'message',
        '"%{firstWord}"',
        'APPEND_SEPARATOR',
        '":"',
        '|'
      )
    ).toBe('FROM logs | DISSECT message "%{firstWord}" APPEND_SEPARATOR = ":" | ▮');
  });

  it('reads a column that holds text', async () => {
    expect((await editor.at('FROM logs | DISSECT ▮')).labels).toEqual(['host.name', 'message']);
  });

  it('proposes a pattern to start from', async () => {
    expect((await editor.at('FROM logs | DISSECT message ▮')).labels).toEqual(['"%{firstWord}"']);
  });

  it('takes a separator after the pattern, or ends', async () => {
    expect((await editor.at('FROM logs | DISSECT message "%{a} %{b}" ▮')).labels).toEqual([
      'APPEND_SEPARATOR',
      'New line ⏎',
      '|',
    ]);
    expect((await editor.typing('FROM logs | DISSECT message "%{a} %{b}" app▮')).shown).toEqual([
      'APPEND_SEPARATOR',
    ]);
  });

  it('writes the separator with its symbol, and proposes two', async () => {
    expect(
      (await editor.at('FROM logs | DISSECT message "%{a}" APPEND_SEPARATOR ▮')).labels
    ).toEqual(['=']);
    expect(
      (await editor.at('FROM logs | DISSECT message "%{a}" APPEND_SEPARATOR = ▮')).labels
    ).toEqual(['";"', '":"']);
  });

  it('offers nothing inside the pattern', async () => {
    expect((await editor.at('FROM logs | DISSECT message "%{a} ▮')).labels).toEqual([]);
  });

  it('gives the next command a column for each key of the pattern', async () => {
    const { labels } = await editor.at('FROM logs | DISSECT message "%{verb} %{path}" | KEEP ▮');

    expect(labels).toEqual([...fieldsOf('logs'), 'path', 'verb'].sort());
  });
});
