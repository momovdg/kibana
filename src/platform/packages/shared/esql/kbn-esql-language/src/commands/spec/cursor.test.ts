/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { Parser } from '@elastic/esql';
import { isWrittenWhole, readCursor } from './cursor';

/** The cursor at the end of a query, in its last command. */
const cursorAt = (query: string) => {
  const { root } = Parser.parse(query);

  return readCursor(query, root.commands[root.commands.length - 1]);
};

const texts = (query: string): string[] => cursorAt(query).tokens.map(({ text }) => text);

describe('what is written of a command up to the cursor', () => {
  it('is after a space where nothing touches the cursor', () => {
    expect(cursorAt('FROM a | KEEP bytes, ')).toMatchObject({ position: 'at_start' });
    expect(cursorAt('FROM a | KEEP bytes, ').word).toBeUndefined();
    expect(texts('FROM a | KEEP bytes, ')).toEqual(['bytes', ',']);
  });

  it('has the word being typed apart from what is written', () => {
    const cursor = cursorAt('FROM a | KEEP bytes, ext');

    expect(cursor).toMatchObject({
      position: 'in_word',
      word: { text: 'ext', start: 21, end: 24 },
    });
    expect(texts('FROM a | KEEP bytes, ext')).toEqual(['bytes', ',']);
  });

  it('takes all of a name as one word: its parts in quotes and its dots', () => {
    expect(cursorAt('FROM a | KEEP `a b`.c')).toMatchObject({
      position: 'in_word',
      word: { text: '`a b`.c', start: 14 },
    });
    expect(cursorAt('FROM a | KEEP x, `a b`.`c d`.e')).toMatchObject({
      word: { text: '`a b`.`c d`.e', start: 17 },
    });
    expect(texts('FROM a | KEEP x, `a b`.`c d`.e')).toEqual(['x', ',']);
  });

  it('takes a name that touches the cursor as still being typed, whatever it ends with', () => {
    // A pattern ends with a `*`: it is a name all the same.
    expect(cursorAt('FROM logs-*')).toMatchObject({
      position: 'in_word',
      word: { text: 'logs-*', start: 5 },
    });
    expect(cursorAt('FROM a | KEEP by*')).toMatchObject({
      position: 'in_word',
      word: { text: 'by*' },
    });
  });

  it.each([
    ['a comma', 'FROM a | KEEP bytes,', ','],
    ['an assignment', 'FROM a | RENAME size =', '='],
    ['an operator', 'FROM a | WHERE bytes >', '>'],
    ['a closing bracket', 'FROM a | SORT abs(bytes)', ')'],
    ['a closed string', 'FROM a | GROK message "%{WORD:x}"', '"%{WORD:x}"'],
  ])(
    'is right against something written after %s: nothing is being typed',
    (_name, query, last) => {
      const cursor = cursorAt(query);

      expect(cursor).toMatchObject({ position: 'after_written' });
      expect(cursor.word).toBeUndefined();
      expect(cursor.tokens[cursor.tokens.length - 1].text).toBe(last);
    }
  );

  it.each([
    ['a word', 'byt', false],
    ['an opening bracket', '(', false],
    ['an opening brace', '{', false],
    ['a cast', '::', false],
    ['nothing', undefined, false],
    ['an operator', '>', true],
    ['a closing bracket', ')', true],
  ])('reads %s at the cursor as written whole: %s', (_name, touching, expected) => {
    expect(isWrittenWhole(touching)).toBe(expected);
  });

  it('is right against something written at the end of the name of the command', () => {
    const cursor = cursorAt('FROM a | KEEP');

    expect(cursor).toMatchObject({ position: 'after_written', tokens: [] });
    expect(cursor.word).toBeUndefined();
  });

  it('reads as a word a character the lexer makes no token of', () => {
    expect(cursorAt('FROM a | MV_EXPAND key/')).toMatchObject({
      position: 'in_word',
      word: { text: 'key/' },
      hasUnreadText: false,
    });
  });

  it('has no word right against an opening bracket: what comes next starts there', () => {
    const cursor = cursorAt('FROM a | EVAL round(');

    expect(cursor).toMatchObject({ position: 'at_start', open: ['round'] });
    expect(cursor.word).toBeUndefined();
    expect(cursorAt('FROM a | EVAL round(byt').word).toMatchObject({ text: 'byt' });
  });

  it('says which tokens the grammar reads as no part of a name', () => {
    expect(cursorAt('FROM a | EVAL a.b = NOT c ').tokens.map(({ isName }) => isName)).toEqual([
      true,
      true,
      true,
      false,
      false,
      true,
    ]);
  });

  it('takes a name as written once its quotes are closed', () => {
    const cursor = cursorAt('FROM a | KEEP bytes, `my field`');
    const parts = cursorAt('FROM a | KEEP `a b`.`c d`');

    expect(cursor).toMatchObject({ position: 'after_written', word: undefined });
    expect(cursor.tokens.map(({ text }) => text)).toEqual(['bytes', ',', '`my field`']);
    expect(parts).toMatchObject({ position: 'after_written', word: undefined });
  });

  it('says of each bracket open at the cursor which function it is the call of', () => {
    expect(cursorAt('FROM a | EVAL round(abs(bytes) + (').open).toEqual(['round', undefined]);
    expect(cursorAt('FROM a | EVAL (').open).toEqual([undefined]);
  });

  it('counts the brackets that are open at the cursor', () => {
    expect(cursorAt('FROM a | EVAL round(abs(bytes), ').open).toEqual(['round']);
    expect(cursorAt('FROM a | EVAL round(abs(bytes), 1) ').open).toEqual([]);
  });

  it('reports what is written before the word that the lexer makes no token of', () => {
    expect(cursorAt('SHOW lolz ').hasUnreadText).toBe(true);
    expect(cursorAt('SHOW INFO ').hasUnreadText).toBe(false);
  });
});
