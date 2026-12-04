/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ESQLAstAllCommands } from '@elastic/esql/types';
import { type Cursor } from './cursor';
import { depthOf, lex, ofCommand, type SpecToken } from './tokens';

const PIPE = '|';

const depthAfter = (tokens: SpecToken[]): number =>
  tokens.reduce((depth, token) => depth + depthOf(token), 0);

// esql-js: `findTokens`, `findVisibleToken` and `findPunctuationToken` search the tokens of a
// range. They are in `@elastic/esql-parser`, and `@elastic/esql` does not export them: the
// scans of tokens here and where the cursor is read are written by hand.
/** The tokens up to the end of a command: a pipe, or the bracket that closes the query it is in. */
const upToEnd = (tokens: SpecToken[], openBrackets: number): SpecToken[] => {
  const rest: SpecToken[] = [];
  let depth = openBrackets;

  for (const token of tokens) {
    depth += depthOf(token);

    if (depth < 0 || (depth === 0 && token.text === PIPE)) {
      break;
    }

    rest.push(token);
  }

  return rest;
};

/**
 * What is written of a command with what comes after the cursor in it, for a part of the
 * command that reads another one written further on. A hole stands for what is at the cursor.
 *
 * The brackets the whole text leaves open are taken to be the ones left open at the cursor:
 * the hole closes them, and the rest is read with the others still open.
 */
export const readWithRest = (
  query: string,
  cursorPosition: number,
  command: ESQLAstAllCommands,
  { tokens: before, open }: Pick<Cursor, 'tokens' | 'open'>
): SpecToken[] => {
  const { tokens } = lex(query);
  const after = ofCommand(tokens, command).filter(({ start }) => start >= cursorPosition);
  const leftOpen = Math.min(open.length, Math.max(0, depthAfter(tokens)));

  return [
    ...before,
    { text: '', start: cursorPosition, end: cursorPosition, isHole: true },
    ...upToEnd(after, open.length - leftOpen),
  ];
};
