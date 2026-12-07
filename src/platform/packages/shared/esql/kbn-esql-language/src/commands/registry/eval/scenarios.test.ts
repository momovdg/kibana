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

describe('EVAL in the editor', () => {
  const editor = createEditor();

  it('is written from its name to its end by choosing suggestions, the value typed', async () => {
    const computed = (await editor.choose('FROM logs | ▮', 'EVAL', 'col0', 'bytes', '/')).replace(
      '▮',
      '1024 ▮'
    );

    expect(computed).toBe('FROM logs | EVAL col0 = bytes / 1024 ▮');
    expect(await editor.choose(computed, ',', 'col1', 'LENGTH')).toBe(
      'FROM logs | EVAL col0 = bytes / 1024, col1 = LENGTH(▮)'
    );
  });

  it('starts with a name for a new column, a column or a function', async () => {
    const { labels, ofKind } = await editor.at('FROM logs | EVAL ▮');

    expect(labels.slice(0, LOGS.length + 1)).toEqual(['col0', ...LOGS]);
    expect(ofKind('Function')).not.toContain('AVG');
  });

  it('names a new column so that no other has the name', async () => {
    const { labels, accept } = await editor.at('FROM logs | EVAL col0 = 1 | EVAL ▮');

    expect(labels.slice(0, 2)).toEqual(['col0', 'col1']);
    expect(accept('col1')).toBe('FROM logs | EVAL col0 = 1 | EVAL col1 = ▮');
  });

  it('computes from the columns it made before the cursor', async () => {
    const { labels } = await editor.at('FROM logs | EVAL kb = bytes / 1024, mb = ▮');

    expect(labels[0]).toBe('kb');
  });

  it('does not end on a column that is given no name', async () => {
    const { labels } = await editor.at('FROM logs | EVAL bytes ▮');

    expect(labels).toContain('+');
    expect(labels).not.toContain('|');
    expect(labels).not.toContain(',');
  });

  it('ends, or goes on, after a value that has a name', async () => {
    expect((await editor.at('FROM logs | EVAL kb = bytes ▮')).labels).toEqual(
      expect.arrayContaining(['|', ',', '+'])
    );
    expect((await editor.at('FROM logs | EVAL kb = bytes▮')).labels).toEqual([
      'New line ⏎',
      '|',
      ',',
    ]);
  });

  it('gives the next command its columns, and the type of a column it replaced', async () => {
    const { labels } = await editor.at(
      'FROM logs | EVAL status = TO_STRING(status) | WHERE status ▮'
    );

    expect(labels).toContain('LIKE');
  });

  it('shows the unit of time that is being typed after a number, and goes on to the next argument', async () => {
    const { shown, accept } = await editor.typing('FROM logs | EVAL hour = DATE_TRUNC(1 h▮');

    expect(shown).toEqual(['h']);
    expect(accept('h')).toBe('FROM logs | EVAL hour = DATE_TRUNC(1 h, ▮');
  });

  it('does not offer to give a name inside an operation', async () => {
    expect((await editor.at('FROM logs | EVAL x = message + 1 ▮')).labels).not.toContain('=');
    expect((await editor.at('FROM logs | EVAL x = NOW() - 1 ▮')).labels).not.toContain('=');
  });

  it('offers the `=` after a name in quotes, not another name', async () => {
    expect((await editor.at('FROM logs | EVAL `my col`▮')).labels).toEqual(['=']);
    expect((await editor.at('FROM logs | EVAL `my col`▮')).accept('=')).toBe(
      'FROM logs | EVAL `my col` = ▮'
    );
  });
});
