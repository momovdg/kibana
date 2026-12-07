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

const closedAtOnce = (after: SpecToken[]): number => {
  const first = after.findIndex((token) => depthOf(token) >= 0);

  return first < 0 ? after.length : first;
};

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

/** Whether what is written goes past the end of a command: a pipe in no bracket ends it. */
export const isPastEnd = (tokens: SpecToken[]): boolean => {
  let depth = 0;

  return tokens.slice(0, -1).some((token) => {
    depth += depthOf(token);

    return depth === 0 && token.text === PIPE;
  });
};

/**
 * What is written of a command after a place in it, up to its end. The brackets the whole text
 * leaves open are not closed after the cursor; but one that closes right after the cursor closes
 * one open there, as the editor writes the two together.
 */
const restOfCommand = (
  query: string,
  command: ESQLAstAllCommands,
  { open }: Pick<Cursor, 'open'>,
  isAfter: (token: SpecToken) => boolean
): SpecToken[] => {
  const { tokens } = lex(query);
  const after = ofCommand(tokens, command).filter(isAfter);
  const leftOpen = Math.min(open.length, Math.max(0, depthAfter(tokens)));
  const closedAfter = Math.max(open.length - leftOpen, Math.min(open.length, closedAtOnce(after)));

  return upToEnd(after, closedAfter);
};

/**
 * What is written of a command with what comes after the cursor in it. A hole stands for what
 * is at the cursor: it closes the brackets open there that what is written after it does not.
 */
export const readWithRest = (
  query: string,
  cursorPosition: number,
  command: ESQLAstAllCommands,
  cursor: Pick<Cursor, 'tokens' | 'open'>
): SpecToken[] => [
  ...cursor.tokens,
  { text: '', start: cursorPosition, end: cursorPosition, isHole: true },
  ...restOfCommand(query, command, cursor, ({ start }) => start >= cursorPosition),
];

/** Where a command ends in a query: after the last thing written in it, the cursor's word too. */
export const endOfCommand = (
  query: string,
  cursorPosition: number,
  command: ESQLAstAllCommands,
  cursor: Pick<Cursor, 'open'>
): number => {
  const rest = restOfCommand(query, command, cursor, ({ end }) => end > cursorPosition);

  return rest[rest.length - 1]?.end ?? cursorPosition;
};
