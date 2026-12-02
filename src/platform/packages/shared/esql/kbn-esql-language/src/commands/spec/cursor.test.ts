/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { Parser, Walker } from '@elastic/esql';
import { isWrittenWhole, readCursor, readWithRest } from './cursor';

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

  it('reads as a word a character the lexer makes no token of', () => {
    expect(cursorAt('FROM a | MV_EXPAND key/')).toMatchObject({
      position: 'in_word',
      word: { text: 'key/' },
      hasUnreadText: false,
    });
  });

  it('has no word right against an opening bracket: what comes next starts there', () => {
    const cursor = cursorAt('FROM a | EVAL round(');

    expect(cursor).toMatchObject({ position: 'at_start', openBrackets: 1 });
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

  it('counts the brackets that are open at the cursor', () => {
    expect(cursorAt('FROM a | EVAL round(abs(bytes), ').openBrackets).toBe(1);
    expect(cursorAt('FROM a | EVAL round(abs(bytes), 1) ').openBrackets).toBe(0);
  });

  it('reports what is written before the word that the lexer makes no token of', () => {
    expect(cursorAt('SHOW lolz ').hasUnreadText).toBe(true);
    expect(cursorAt('SHOW INFO ').hasUnreadText).toBe(false);
  });

  describe('with what comes after the cursor in the command', () => {
    /** The tokens of the command the cursor (`▮`) is in, a hole (`◌`) standing for the cursor. */
    const around = (marked: string): string[] => {
      const cursorPosition = marked.indexOf('▮');
      const query = marked.replace('▮', '');
      const before = query.slice(0, cursorPosition);
      // The command the cursor is in: the last one to start, also inside a branch.
      const commands = Walker.commands(Parser.parse(before).root);
      const command = commands[commands.length - 1];

      return readWithRest(query, cursorPosition, command, readCursor(before, command)).map(
        ({ text, isHole }) => (isHole ? '◌' : text)
      );
    };

    it('has a hole at the cursor, in the place of the word being typed', () => {
      expect(around('FROM a | STATS AVG(by▮) BY abc = bytes')).toEqual(
        'AVG ( ◌ ) BY abc = bytes'.split(' ')
      );
    });

    it('ends at the pipe that ends the command', () => {
      expect(around('FROM a | STATS COUNT() WHERE ▮ BY abc = bytes | KEEP abc')).toEqual(
        'COUNT ( ) WHERE ◌ BY abc = bytes'.split(' ')
      );
    });

    it('does not end at a pipe in brackets, nor go past the bracket the command is in', () => {
      expect(around('FROM a | WHERE ▮ x IN (FROM b | KEEP x) | LIMIT 1')).toEqual(
        '◌ x IN ( FROM b | KEEP x )'.split(' ')
      );
      expect(around('FROM a | FORK (STATS AVG(▮) BY abc = bytes) (LIMIT 1)')).toEqual(
        'AVG ( ◌ ) BY abc = bytes'.split(' ')
      );
    });
  });
});
