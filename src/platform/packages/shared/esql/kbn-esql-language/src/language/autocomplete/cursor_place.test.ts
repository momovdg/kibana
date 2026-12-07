/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { locateCursor } from './cursor_place';
import { readQueryAtCursor } from './query_at_cursor';

const CURSOR = '▮';

const placeAt = (query: string) =>
  locateCursor(readQueryAtCursor(query.replace(CURSOR, ''), query.indexOf(CURSOR)));

describe('the place of the cursor', () => {
  it('is a comment, in one and right after one that ends the text', () => {
    expect(placeAt('FROM logs /* why ▮')).toEqual({ kind: 'comment' });
    expect(placeAt('FROM logs // why▮')).toEqual({ kind: 'comment' });
  });

  describe('where a command starts', () => {
    it('is the start of a query, with the header commands written before it', () => {
      expect(placeAt('▮')).toMatchObject({
        kind: 'commandStart',
        start: 'query',
        precedingCommandNames: [],
      });
      expect(placeAt('SET unmapped_fields = "LOAD"; FR▮')).toMatchObject({
        kind: 'commandStart',
        start: 'query',
        precedingCommandNames: ['set'],
      });
    });

    it('is after a command, with the commands written before it', () => {
      expect(placeAt('FROM logs | STATS COUNT(*) | ▮')).toEqual({
        kind: 'commandStart',
        start: 'afterCommand',
        precedingCommandNames: ['from', 'stats'],
        readsTimeSeries: false,
        queryContainsSubqueries: false,
      });
      expect(placeAt('TS metrics | ▮')).toMatchObject({ readsTimeSeries: true });
    });

    it('is in brackets that stand for a source, at their start only', () => {
      expect(placeAt('FROM logs, (▮')).toMatchObject({
        kind: 'commandStart',
        start: 'sourceInBrackets',
        queryContainsSubqueries: true,
      });
      expect(placeAt('FROM (FROM logs | ▮')).toMatchObject({
        kind: 'commandStart',
        start: 'afterCommand',
        precedingCommandNames: ['from'],
      });
    });

    it('is so with a question mark typed there too', () => {
      expect(placeAt('FROM logs | ?▮')).toMatchObject({ kind: 'commandStart' });
    });
  });

  it('does not count a name typed in full among the commands written before it', () => {
    for (const query of ['FROM logs | STATS a = 1 | LIMIT▮', 'FROM logs | STATS a = 1 | INLINE▮']) {
      expect(placeAt(query)).toMatchObject({
        kind: 'commandStart',
        precedingCommandNames: ['from', 'stats'],
      });
    }
  });

  describe('in the name of a command that has several words', () => {
    it('is where a command starts while its first word is typed, as with any other name', () => {
      for (const query of ['FROM logs | LOO▮', 'FROM logs | LOOKUP▮', 'FROM logs | INLINE▮']) {
        expect(placeAt(query)).toMatchObject({ kind: 'commandStart', start: 'afterCommand' });
      }

      expect(placeAt('FROM logs | LOOKUP▮')).toMatchObject({ precedingCommandNames: ['from'] });
    });

    it('is the name once its first word is written, until all of it is', () => {
      expect(placeAt('FROM logs | LOOKUP ▮')).toMatchObject({ kind: 'commandName' });
      expect(placeAt('FROM logs | INLINE S▮')).toMatchObject({ kind: 'commandName' });
      expect(placeAt('FROM logs | INLINE STATS ▮')).toMatchObject({ kind: 'inCommand' });
    });
  });

  describe('after the question marks of a control', () => {
    it('is a control, with how many question marks are typed', () => {
      expect(placeAt('FROM logs | WHERE status == ?▮')).toEqual({
        kind: 'control',
        marks: 1,
      });
      expect(placeAt('FROM logs | KEEP ??▮')).toEqual({
        kind: 'control',
        marks: 2,
      });
    });

    it('is not one in a text, nor once a name is typed after them', () => {
      expect(placeAt('FROM logs | WHERE message == "what?▮')).toMatchObject({ kind: 'inCommand' });
      expect(placeAt('FROM logs | WHERE status == ?s▮')).toMatchObject({ kind: 'inCommand' });
      expect(placeAt('FROM logs | WHERE message == "what?" AND status == ?▮')).toMatchObject({
        kind: 'control',
      });
    });
  });

  describe('inside a command', () => {
    it('is that command, with its option where the cursor is in one', () => {
      const inCommand = placeAt('FROM logs | STATS COUNT(*) ▮');
      const inOption = placeAt('FROM logs | STATS COUNT(*) BY ▮');

      expect(inCommand).toMatchObject({ kind: 'inCommand', isCursorInSubquery: false });
      expect(inCommand.kind === 'inCommand' && inCommand.command.name).toBe('stats');
      expect(inCommand.kind === 'inCommand' && inCommand.option).toBeUndefined();
      expect(inOption.kind === 'inCommand' && inOption.option?.name).toBe('by');
    });

    it('says so where the command is in a query in brackets', () => {
      expect(placeAt('FROM (FROM logs | WHERE ▮')).toMatchObject({
        kind: 'inCommand',
        isCursorInSubquery: true,
      });
    });
  });
});
