/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { Parser } from '@elastic/esql';
import type { ESQLAstAllCommands } from '@elastic/esql/types';
import { isVisibleToken, readEsqlLexer } from '../../language/shared/lexer_scope';

/** A token of a command, as the matcher needs it. */
export interface SpecToken {
  text: string;
  start: number;
  end: number;
  /** False where the grammar reads it as something that is no part of a name. */
  isName?: boolean;
  /**
   * It stands for what is at the cursor, where what comes after the cursor is read too: what
   * is being written there ends at it, with every bracket it has open.
   */
  isHole?: boolean;
}

/**
 * Where the cursor is, by what is right before it. At the start of something: after a space,
 * or right against what opens it, as a bracket. In a word that is still being typed. Or after
 * something that is written whole, as a comma, an operator, a closing bracket or a closed
 * string, which what comes next is no part of.
 */
export type CursorPosition = 'at_start' | 'in_word' | 'after_written';

/** What is written of a command up to the cursor, read once for all the code that reads specs. */
export interface Cursor {
  /** What is written after the name of the command, apart from the word being typed. */
  tokens: SpecToken[];
  /** The word being typed at the cursor: the editor filters the suggestions by it. */
  word?: SpecToken;
  position: CursorPosition;
  /** How many brackets are open at the cursor. */
  openBrackets: number;
  /** The lexer reports something written that it makes no token of: the text cannot be followed. */
  hasUnreadText: boolean;
}

// Everything from the last space, comma, `=`, bracket or colon to the cursor.
const WORD = /[^\s,=:()[\]{}]+$/;

// The tokens the grammar reads as a name or a part of one, in any of its modes.
const NAME_TOKENS = new Set(['UNQUOTED_IDENTIFIER', 'QUOTED_IDENTIFIER', 'ID_PATTERN', 'DOT']);

// What can still go on: a word, and what takes the next thing right against it, as an opening
// bracket or brace, the `::` of a cast and the dot of a name.
const GOES_ON = /[\w`(\[{.:?]$/;

const { symbolicNames } = Parser.create('').lexer;

const DEPTH: Record<string, number> = { '(': 1, '[': 1, '{': 1, ')': -1, ']': -1, '}': -1 };

/** How a token changes the number of open brackets. */
export const depthOf = ({ text }: SpecToken): number => DEPTH[text] ?? 0;

/** Whether a token that ends at the cursor is written whole. None ends there after a space. */
export const isWrittenWhole = (touching: string | undefined): boolean =>
  touching !== undefined && !GOES_ON.test(touching);

/** The tokens of a command in a text, after its name, with what the lexer could not read. */
const lex = (text: string, { name, location }: ESQLAstAllCommands) => {
  const { tokens, unreadOffsets } = readEsqlLexer(text);

  return {
    unreadOffsets,
    tokens: tokens
      .filter(isVisibleToken)
      .filter(({ start }) => start >= location.min)
      .slice(name.split(' ').length)
      .map(({ text: tokenText, start, stop, type }): SpecToken => ({
        text: tokenText,
        start,
        end: stop + 1,
        isName: NAME_TOKENS.has(symbolicNames[type] ?? ''),
      })),
  };
};

/** Reads what is written of a command up to the cursor. */
export const readCursor = (innerText: string, command: ESQLAstAllCommands): Cursor => {
  const { location } = command;
  const { tokens: all, unreadOffsets } = lex(innerText, command);
  const last = all[all.length - 1];
  const isAfterWritten = isWrittenWhole(last?.end === innerText.length ? last.text : undefined);
  // The word is read from the text: the lexer gives no token for a character it does not know.
  const [typed = ''] = isAfterWritten ? [] : (innerText.match(WORD) ?? []);
  const wordStart = innerText.length - typed.length;
  const position = isAfterWritten ? 'after_written' : typed ? 'in_word' : 'at_start';

  return {
    tokens: all.filter(({ end }) => end <= wordStart),
    word: typed ? { text: typed, start: wordStart, end: innerText.length } : undefined,
    position,
    openBrackets: all.reduce((depth, token) => depth + depthOf(token), 0),
    hasUnreadText: unreadOffsets.some(
      (offset) =>
        offset >= location.min &&
        // Before the word, or the quote that opens a string the cursor is in.
        (offset < wordStart || innerText[offset] === '"')
    ),
  };
};

const PIPE = '|';

/** The tokens up to the end of a command, and how many brackets are open there. */
const upToEnd = (tokens: SpecToken[], openBrackets: number) => {
  const rest: SpecToken[] = [];
  let depth = openBrackets;

  for (const token of tokens) {
    const after = depth + depthOf(token);

    // It ends at a pipe, or at the bracket that closes the query it is in.
    if (after < 0 || (after === 0 && token.text === PIPE)) {
      break;
    }

    depth = after;
    rest.push(token);
  }

  return { rest, depth };
};

/**
 * What is written of a command with what comes after the cursor in it, for a part of the
 * command that reads another one written further on. A hole stands for what is at the cursor.
 * A bracket that is open at the cursor and is not closed after it is closed by the hole.
 */
export const readWithRest = (
  query: string,
  cursorPosition: number,
  command: ESQLAstAllCommands,
  { tokens: before, openBrackets }: Pick<Cursor, 'tokens' | 'openBrackets'>
): SpecToken[] => {
  const after = lex(query, command).tokens.filter(({ start }) => start >= cursorPosition);
  const closed = upToEnd(after, openBrackets);
  const { rest } = closed.depth > 0 ? upToEnd(after, 0) : closed;

  return [
    ...before,
    { text: '', start: cursorPosition, end: cursorPosition, isHole: true },
    ...rest,
  ];
};
