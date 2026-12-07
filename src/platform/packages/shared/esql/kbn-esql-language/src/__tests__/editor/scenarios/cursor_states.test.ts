/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { createEditor } from '../editor';

/**
 * States the editor puts the cursor in that are not "at the end of what is typed": inside a
 * word, between brackets or quotes it closed by itself, and on a line that is not the first.
 */
describe('where the editor leaves the cursor', () => {
  const editor = createEditor();

  describe('inside a word', () => {
    // The part of the word before the cursor is what is typed: the editor filters by it, and
    // what is chosen takes its place. What is after the cursor is left as it is.
    it.each([
      ['FROM lo▮gs', ['logs', 'logs-archive', 'all_logs'], 'logs', 'FROM logs▮gs'],
      ['FROM logs | LIM▮IT 10', ['LIMIT'], 'LIMIT', 'FROM logs | LIMIT ▮IT 10'],
      ['FROM logs | KEEP by▮tes, status', ['bytes'], 'bytes', 'FROM logs | KEEP bytes▮tes, status'],
      ['FROM logs | SORT bytes DE▮SC', ['DESC'], 'DESC', 'FROM logs | SORT bytes DESC ▮SC'],
    ])('filters by what is before the cursor: %s', async (query, shown, label, written) => {
      const typed = await editor.typing(query);

      expect(typed.shown).toEqual(shown);
      expect(typed.accept(label)).toBe(written);
    });

    it('offers a column and a function by the start of their name alike', async () => {
      expect((await editor.typing('FROM logs | WHERE sta▮tus > 1')).shown).toContain('status');
      expect((await editor.typing('FROM logs | STATS a = CO▮UNT(*)')).shown).toContain('COUNT');
    });
  });

  describe('between brackets the editor closed', () => {
    it.each([
      ['FROM logs | WHERE ABS(▮)', 'bytes', 'FROM logs | WHERE ABS(bytes▮)'],
      ['FROM logs | STATS COUNT(▮)', 'bytes', 'FROM logs | STATS COUNT(bytes▮)'],
      ['FROM logs | WHERE status IN (▮)', 'status', 'FROM logs | WHERE status IN (status▮)'],
      ['FROM logs | FORK (▮)', 'LIMIT', 'FROM logs | FORK (LIMIT ▮)'],
      ['FROM logs, (▮)', 'FROM', 'FROM logs, (FROM ▮)'],
      [
        'FROM logs | WHERE MATCH(message, "a", {▮})',
        'operator',
        'FROM logs | WHERE MATCH(message, "a", {"operator": "▮"})',
      ],
    ])(
      'offers what the brackets take, and leaves the closing one: %s',
      async (query, label, written) => {
        expect((await editor.at(query)).accept(label)).toBe(written);
      }
    );
  });

  describe('between quotes the editor closed', () => {
    it('offers nothing in a text that is a value on its own', async () => {
      for (const query of [
        'FROM logs | WHERE KQL("▮")',
        'FROM logs | WHERE message == "▮"',
        'FROM logs | DISSECT message "▮"',
      ]) {
        expect((await editor.at(query)).labels).toEqual([]);
      }
    });

    it('offers the keys and values of a map, which take the place of both quotes', async () => {
      const key = 'FROM logs | WHERE MATCH(message, "a", {"▮"})';
      const value = 'FROM logs | WHERE MATCH(message, "a", {"operator": "▮"})';

      expect((await editor.at(key)).accept('operator')).toBe(value);
      expect((await editor.at(value)).accept('AND')).toBe(
        'FROM logs | WHERE MATCH(message, "a", {"operator": "AND"▮})'
      );
    });

    it('takes the place of nothing after the cursor where no quote is closed there', async () => {
      expect(
        (await editor.at('FROM logs | WHERE MATCH(message, "a", {"operator": "▮})')).accept('AND')
      ).toBe('FROM logs | WHERE MATCH(message, "a", {"operator": "AND"▮})');
      expect(
        (await editor.at('FROM logs | WHERE MATCH(message, "a", {"▮})')).accept('operator')
      ).toBe('FROM logs | WHERE MATCH(message, "a", {"operator": "▮"})');
    });
  });

  describe('on a line that is not the first', () => {
    it.each([
      ['FROM logs |\n▮', 'LIMIT', 'FROM logs |\nLIMIT ▮'],
      ['FROM logs\n| WHERE sta▮', 'status', 'FROM logs\n| WHERE status ▮'],
      ['FROM logs\n  | KEEP by▮', 'bytes', 'FROM logs\n  | KEEP bytes▮'],
      [
        'FROM logs\n| STATS a = COUNT(*)\n    BY sta▮',
        'status',
        'FROM logs\n| STATS a = COUNT(*)\n    BY status ▮',
      ],
      [
        'FROM logs\n| WHERE status > 1\n  AND by▮',
        'bytes',
        'FROM logs\n| WHERE status > 1\n  AND bytes ▮',
      ],
      [
        'FROM logs\n| WHERE message LIKE\n  "a*" ▮',
        'AND',
        'FROM logs\n| WHERE message LIKE\n  "a*" AND ▮',
      ],
    ])('takes the place of the word typed on that line only: %j', async (query, label, written) => {
      expect((await editor.at(query)).accept(label)).toBe(written);
    });
  });
});
