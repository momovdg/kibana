/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { Parser, Walker } from '@elastic/esql';
import { readCursor } from './cursor';
import { readWithRest } from './rest';

/** The tokens of the command the cursor (`▮`) is in, a hole (`◌`) standing for the cursor. */
const around = (marked: string): string => {
  const cursorPosition = marked.indexOf('▮');
  const query = marked.replace('▮', '');
  const before = query.slice(0, cursorPosition);
  // The command the cursor is in: the last one to start, also inside a branch.
  const commands = Walker.commands(Parser.parse(before).root);
  const command = commands[commands.length - 1];

  return readWithRest(query, cursorPosition, command, readCursor(before, command))
    .map(({ text, isHole }) => (isHole ? '◌' : text))
    .join(' ');
};

describe('what is written of a command, with what comes after the cursor in it', () => {
  it('has a hole at the cursor, in the place of the word being typed', () => {
    expect(around('FROM a | STATS AVG(by▮) BY abc = bytes')).toBe('AVG ( ◌ ) BY abc = bytes');
  });

  it('ends at the pipe that ends the command', () => {
    expect(around('FROM a | STATS COUNT() WHERE ▮ BY abc = bytes | KEEP abc')).toBe(
      'COUNT ( ) WHERE ◌ BY abc = bytes'
    );
  });

  it('does not end at a pipe in brackets, nor go past the bracket the command is in', () => {
    expect(around('FROM a | WHERE ▮ x IN (FROM b | KEEP x) | LIMIT 1')).toBe(
      '◌ x IN ( FROM b | KEEP x )'
    );
    expect(around('FROM a | FORK (STATS AVG(▮) BY abc = bytes) (LIMIT 1)')).toBe(
      'AVG ( ◌ ) BY abc = bytes'
    );
  });

  describe('where a bracket is left open at the cursor', () => {
    it('ends at the pipe after it all the same', () => {
      expect(around('FROM a | STATS AVG(▮ BY abc = bytes | KEEP abc')).toBe(
        'AVG ( ◌ BY abc = bytes'
      );
    });

    it('takes a bracket that closes after it for the ones still open', () => {
      expect(around('FROM a | STATS AVG(ROUND(▮) BY abc = bytes | KEEP abc')).toBe(
        'AVG ( ROUND ( ◌ ) BY abc = bytes'
      );
    });

    it('reads on where the query the command is in is not closed either', () => {
      expect(around('FROM a | FORK (STATS x = AVG(y) WHERE ABS(▮) > 1 BY abc = bytes')).toBe(
        'x = AVG ( y ) WHERE ABS ( ◌ ) > 1 BY abc = bytes'
      );
    });

    it('leaves to the query the command is in the bracket that closes that query', () => {
      expect(around('FROM a | WHERE x IN (FROM b | STATS AVG(▮ BY bk = BUCKET(y, 5))')).toBe(
        'AVG ( ◌ BY bk = BUCKET ( y , 5 )'
      );
    });
  });
});
