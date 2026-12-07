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

describe('FORK in the editor', () => {
  const editor = createEditor();

  it('is written from its name by choosing suggestions, branch after branch', async () => {
    const first = await editor.choose('FROM logs | ▮', 'FORK', 'New branch', 'LIMIT', '10');

    expect(first).toBe('FROM logs | FORK (LIMIT 10 ▮)');
    expect(await editor.choose(first.replace(' ▮)', ') ▮'), 'New branch', 'KEEP', 'message')).toBe(
      'FROM logs | FORK (LIMIT 10) (KEEP message▮)'
    );
  });

  it('opens a branch, and another after one, or ends', async () => {
    expect((await editor.at('FROM logs | FORK ▮')).labels).toEqual(['New branch']);
    expect((await editor.at('FROM logs | FORK (WHERE status == 200) ▮')).labels).toEqual([
      'New line ⏎',
      '|',
      'New branch',
    ]);
    expect((await editor.at('FROM logs | FORK (WHERE status == 200)▮')).accept('New branch')).toBe(
      'FROM logs | FORK (WHERE status == 200) (▮)'
    );
  });

  it('starts a branch, and goes on in it, with the commands that go on from a query', async () => {
    const atStart = (await editor.at('FROM logs | FORK (▮')).labels;

    expect(atStart).toEqual(expect.arrayContaining(['WHERE', 'STATS', 'KEEP']));
    expect(atStart).not.toContain('FROM');
    expect(atStart).not.toContain('FORK');
    expect((await editor.at('FROM logs | FORK (WHERE status == 200 | ▮')).labels).toEqual(atStart);
    expect((await editor.at('FROM logs | FORK (LIMIT 1) (▮')).labels).toEqual(atStart);
  });

  it('offers a command in a branch what it is offered anywhere', async () => {
    for (const written of ['WHERE status ▮', 'STATS total = SUM(bytes) BY ▮', 'SORT bytes ▮']) {
      expect((await editor.at(`FROM logs | FORK (LIMIT 1) (${written}`)).labels).toEqual(
        (await editor.at(`FROM logs | ${written}`)).labels
      );
    }
  });

  it('lists what a command is offered in a branch in the order it has anywhere', async () => {
    const afterPipe = (await editor.at('FROM logs | STATS ▮')).labels;
    const inBranch = (await editor.at('FROM logs | FORK (STATS ▮')).labels;

    expect(inBranch).toEqual(afterPipe);
    // The functions that aggregate come before the ones that do not.
    expect(inBranch.indexOf('COUNT')).toBeLessThan(inBranch.indexOf('ABS'));
  });

  it('does not start a command after a pipe that is in a text', async () => {
    expect((await editor.at('FROM logs | FORK (WHERE message RLIKE "a| ▮')).labels).not.toContain(
      'WHERE'
    );
  });

  it('gives the query after it the columns of every branch, and which branch a row is of', async () => {
    const { labels } = await editor.at(
      'FROM logs | FORK (WHERE status == 200) (STATS c = COUNT(*)) | KEEP ▮'
    );

    expect(labels).toEqual(['c', '_fork', ...fieldsOf('logs')]);
  });

  it('can be followed by any command, another FORK too', async () => {
    const { labels } = await editor.at('FROM logs | FORK (LIMIT 1) (LIMIT 5) | ▮');

    expect(labels).toEqual((await editor.at('FROM logs | STATS c = COUNT(*) | ▮')).labels);
    expect(labels).toEqual(expect.arrayContaining(['FORK', 'FUSE']));
  });
  it('takes as many branches as Elasticsearch runs, and no more', async () => {
    const branches = (count: number) => Array.from({ length: count }, () => '(LIMIT 1)').join(' ');

    expect((await editor.at(`FROM logs | FORK ${branches(7)} ▮`)).labels).toEqual([
      'New line ⏎',
      '|',
      'New branch',
    ]);
    expect((await editor.at(`FROM logs | FORK ${branches(8)} ▮`)).labels).toEqual([
      'New line ⏎',
      '|',
    ]);
  });
});
