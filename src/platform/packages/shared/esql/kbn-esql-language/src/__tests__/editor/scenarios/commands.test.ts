/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { createEditor } from '../editor';

/** What is written of a command up to the cursor, for the places every command is tried in. */
const WRITTEN = [
  'KEEP ▮',
  'DROP message, ▮',
  'RENAME bytes ▮',
  'SORT bytes ▮',
  'LIMIT ▮',
  'WHERE status ▮',
  'EVAL kb = ▮',
  'STATS total = SUM(bytes) BY ▮',
  'ENRICH hosts_policy WITH ▮',
  'LOOKUP JOIN hosts ON ▮',
  'DISSECT message ▮',
  'MV_EXPAND ▮',
];

describe('the commands of a query', () => {
  const editor = createEditor();

  describe('where one can start', () => {
    it('are those that read, at the start of a query', async () => {
      const { ofKind } = await editor.at('▮');

      expect(ofKind('Method')).toEqual(expect.arrayContaining(['FROM', 'TS', 'ROW', 'SHOW']));
      expect(ofKind('Method')).not.toContain('KEEP');
    });

    it('are those that go on from what is read, after a pipe', async () => {
      const { labels } = await editor.at('FROM logs | ▮');

      expect(labels).toEqual(expect.arrayContaining(['KEEP', 'STATS', 'WHERE', 'LOOKUP JOIN']));
      expect(labels).not.toContain('FROM');
      expect(labels).not.toContain('TS_INFO');
    });

    it('are narrowed down by what is typed of a name', async () => {
      const { shown, accept } = await editor.at('FROM logs | LI▮');

      expect(shown).toEqual(['LIMIT', 'IP_LOCATION', 'LOOKUP JOIN']);
      expect(accept('LIMIT')).toBe('FROM logs | LIMIT ▮');
    });

    it('include those for time series only after a source of them', async () => {
      const { labels } = await editor.at('TS metrics | ▮');

      expect(labels).toEqual(expect.arrayContaining(['TS_INFO', 'METRICS_INFO']));
    });

    it('leave out those the license does not cover', async () => {
      const onBasic = createEditor({ license: 'basic' });

      expect((await editor.at('FROM logs | ▮')).labels).toContain('CHANGE_POINT');
      expect((await onBasic.at('FROM logs | ▮')).labels).not.toContain('CHANGE_POINT');
      expect((await onBasic.at('FROM logs | FORK (▮')).labels).not.toContain('CHANGE_POINT');
    });

    it('are the same in a branch, but for branching again', async () => {
      const sorted = (labels: string[]) => [...labels].sort();
      const afterPipe = (await editor.at('FROM logs | ▮')).labels;
      const inBranch = (await editor.at('FROM logs | FORK (▮')).labels;

      expect(sorted(inBranch)).toEqual(sorted(afterPipe.filter((name) => name !== 'FORK')));
    });
  });

  describe('each one that can come after a pipe', () => {
    it('is written with a space after its name, and is offered what it starts with', async () => {
      const { labels, accept, reopens } = await editor.at('FROM logs | ▮');

      for (const name of labels) {
        const query = accept(name);

        expect(query).toBe(`FROM logs | ${name} ▮`);
        expect(reopens(name)).toBe(true);
        expect([name, (await editor.at(query)).labels.length > 0]).toEqual([name, true]);
      }
    });
  });

  describe.each(WRITTEN)('%s', (written) => {
    it('is offered the same with more of the query after it', async () => {
      expect((await editor.at(`FROM logs | ${written} | LIMIT 10`)).labels).toEqual(
        (await editor.at(`FROM logs | ${written}`)).labels
      );
    });

    it('is offered the same in a branch', async () => {
      expect((await editor.at(`FROM logs | FORK (${written}) (LIMIT 10)`)).labels).toEqual(
        (await editor.at(`FROM logs | ${written}`)).labels
      );
    });

    it('is offered the same on a line of its own', async () => {
      expect((await editor.at(`FROM logs\n  | ${written}`)).labels).toEqual(
        (await editor.at(`FROM logs | ${written}`)).labels
      );
    });
  });
});
