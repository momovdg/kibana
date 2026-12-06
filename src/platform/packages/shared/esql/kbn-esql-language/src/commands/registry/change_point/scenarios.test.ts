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

describe('CHANGE_POINT in the editor', () => {
  const editor = createEditor();

  it('is written from its name to its end by choosing suggestions', async () => {
    expect(
      await editor.choose(
        'FROM logs | ▮',
        'CHANGE_POINT',
        'bytes',
        'ON',
        '@timestamp',
        'AS',
        'changePointType',
        'pValue',
        'BY',
        'host.name',
        '|'
      )
    ).toBe(
      'FROM logs | CHANGE_POINT bytes ON @timestamp AS changePointType, pValue BY host.name | ▮'
    );
  });

  it('looks for changes in a column of numbers', async () => {
    expect((await editor.at('FROM logs | CHANGE_POINT ▮')).labels).toEqual([
      'bytes',
      'duration',
      'status',
    ]);
  });

  it('takes its parts in their order, each left out or not', async () => {
    expect((await editor.at('FROM logs | CHANGE_POINT bytes ▮')).labels).toEqual([
      'AS',
      'BY',
      'ON',
      'New line ⏎',
      '|',
    ]);
    expect((await editor.at('FROM logs | CHANGE_POINT bytes ON @timestamp ▮')).labels).toEqual([
      'AS',
      'BY',
      'New line ⏎',
      '|',
    ]);
    expect(
      (await editor.at('FROM logs | CHANGE_POINT bytes ON @timestamp AS kind, p ▮')).labels
    ).toEqual(['BY', 'New line ⏎', '|']);
  });

  it('orders by any column', async () => {
    expect((await editor.at('FROM logs | CHANGE_POINT bytes ON ▮')).labels).toEqual(LOGS);
  });

  it('proposes a name for each of the two columns it adds', async () => {
    expect((await editor.at('FROM logs | CHANGE_POINT bytes AS ▮')).labels).toEqual([
      'changePointType',
    ]);
    expect((await editor.at('FROM logs | CHANGE_POINT bytes AS kind, ▮')).labels).toEqual([
      'pValue',
    ]);
  });

  it('gives the next command the two columns, under the names given or its own', async () => {
    expect((await editor.at('FROM logs | CHANGE_POINT bytes | KEEP ▮')).labels).toEqual(
      [...fieldsOf('logs'), 'pvalue', 'type'].sort()
    );
    expect((await editor.at('FROM logs | CHANGE_POINT bytes AS kind, p | KEEP ▮')).labels).toEqual([
      'kind',
      'p',
      ...fieldsOf('logs'),
    ]);
  });

  it('is left out on a license that does not cover it', async () => {
    expect((await createEditor({ license: 'basic' }).at('FROM logs | ▮')).labels).not.toContain(
      'CHANGE_POINT'
    );
  });
  it('looks for a change in each group of rows, a column grouping them once', async () => {
    const { ofKind } = await editor.at('FROM logs | CHANGE_POINT bytes BY host.name, ▮');

    expect(ofKind('Variable')).toEqual(fieldsOf('logs').filter((name) => name !== 'host.name'));
    expect((await editor.at('FROM logs | CHANGE_POINT bytes BY host.name ▮')).labels).toEqual([
      'New line ⏎',
      '|',
      ',',
    ]);
  });

  it('finishes a keyword that is half typed', async () => {
    const on = await editor.typing('FROM logs | CHANGE_POINT bytes O▮');
    const as = await editor.typing('FROM logs | CHANGE_POINT bytes ON @timestamp A▮');

    expect(on.shown).toEqual(['ON']);
    expect(on.accept('ON')).toBe('FROM logs | CHANGE_POINT bytes ON ▮');
    expect(as.shown).toEqual(['AS']);
    expect(as.accept('AS')).toBe('FROM logs | CHANGE_POINT bytes ON @timestamp AS ▮');
  });
});
