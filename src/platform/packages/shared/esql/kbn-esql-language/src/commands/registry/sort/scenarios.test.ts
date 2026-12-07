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

describe('SORT in the editor', () => {
  const editor = createEditor();

  it('is written from its name to its end by choosing suggestions', async () => {
    expect(
      await editor.choose(
        'FROM logs | ▮',
        'SORT',
        'bytes',
        'DESC',
        'NULLS LAST',
        ',',
        '@timestamp',
        'ASC',
        '|'
      )
    ).toBe('FROM logs | SORT bytes DESC NULLS LAST, @timestamp ASC | ▮');
  });

  it('starts with a column or a function, columns first', async () => {
    const { labels, ofKind } = await editor.at('FROM logs | SORT ▮');

    expect(labels.slice(0, LOGS.length)).toEqual(LOGS);
    expect(ofKind('Function')).toEqual(expect.arrayContaining(['ABS', 'LENGTH']));
    expect(ofKind('Function')).not.toContain('AVG');
  });

  it('offers the order first after a column, then the end, then operators', async () => {
    const { labels } = await editor.at('FROM logs | SORT bytes ▮');

    expect(labels.slice(0, 7)).toEqual([
      'ASC',
      'DESC',
      'NULLS FIRST',
      'NULLS LAST',
      'New line ⏎',
      '|',
      ',',
    ]);
    expect(labels).toContain('+');
  });

  it('offers what is left of the order, once part of it is written', async () => {
    expect((await editor.at('FROM logs | SORT bytes DESC ▮')).labels).toEqual([
      'NULLS FIRST',
      'NULLS LAST',
      'New line ⏎',
      '|',
      ',',
    ]);
    expect((await editor.at('FROM logs | SORT bytes DESC NULLS FIRST ▮')).labels).toEqual([
      'New line ⏎',
      '|',
      ',',
    ]);
  });

  it('finishes a keyword of two words', async () => {
    const { labels, accept } = await editor.at('FROM logs | SORT bytes NULLS ▮');

    expect(labels).toEqual(['NULLS FIRST', 'NULLS LAST']);
    expect(accept('NULLS LAST')).toBe('FROM logs | SORT bytes NULLS LAST ▮');
  });

  it('shows the keyword that is being typed', async () => {
    const { shown, accept } = await editor.typing('FROM logs | SORT bytes de▮');

    expect(shown).toEqual(['DESC']);
    expect(accept('DESC')).toBe('FROM logs | SORT bytes DESC ▮');
  });

  it('sorts by a column once', async () => {
    const { labels } = await editor.at('FROM logs | SORT bytes DESC, ▮');

    expect(labels.slice(0, LOGS.length - 1)).toEqual(LOGS.filter((name) => name !== 'bytes'));
  });

  it('sorts by what an aggregation was named', async () => {
    const { labels } = await editor.at(
      'FROM logs | STATS total = SUM(bytes) BY host.name | SORT ▮'
    );

    expect(labels.slice(0, 2)).toEqual(['host.name', 'total']);
  });

  it('shows the order that is being typed after a number', async () => {
    expect((await editor.typing('FROM logs | SORT status + 1 d▮')).shown).toEqual(['DESC']);
  });

  it('goes on after a name in backticks that no column has, as after one that is not', async () => {
    expect((await editor.at('FROM logs | SORT `nope` ▮')).labels).toEqual(
      (await editor.at('FROM logs | SORT nope ▮')).labels
    );
  });
});
