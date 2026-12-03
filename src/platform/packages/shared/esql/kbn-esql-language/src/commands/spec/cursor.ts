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
   * is being written there ends at it, and it closes the brackets that are left open there.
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
  /**
   * The brackets open at the cursor, the outermost first: each with the name of the function
   * it is the call of, or none where it only groups.
   */
  open: Array<string | undefined>;
  /** The lexer reports something written that it makes no token of: the text cannot be followed. */
  hasUnreadText: boolean;
}

// Everything from the last space, comma, `=`, bracket or cast (`::`) to the cursor. A colon
// right after a letter is a part of a word, as in `_any:policy`; one after a quote is not, as
// in `"key":`.
const WORD = /(?:[^\s,=:()[\]{}]|(?<=\w):(?!:))+$/;

// The tokens the grammar reads as a name or a part of one, in any of its modes.
const NAME_TOKENS = new Set([
  'UNQUOTED_IDENTIFIER',
  'QUOTED_IDENTIFIER',
  'ID_PATTERN',
  'UNQUOTED_SOURCE',
  'DOT',
]);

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

/** The tokens of a text, with where the lexer could not read it. */
export const lex = (text: string) => {
  const { tokens, unreadOffsets } = readEsqlLexer(text);

  return {
    unreadOffsets,
    tokens: tokens
      .filter(isVisibleToken)
      .map(({ text: tokenText, start, stop, type }): SpecToken => ({
        text: tokenText,
        start,
        end: stop + 1,
        isName: NAME_TOKENS.has(symbolicNames[type] ?? ''),
      })),
  };
};

/** How many words the name of a command is written in: its type where it has one, and its name. */
const wordsOfName = (command: ESQLAstAllCommands): number =>
  command.name.split(' ').length + ('commandType' in command && command.commandType ? 1 : 0);

/** Of the tokens of a text, those of a command after its name. */
export const ofCommand = (tokens: SpecToken[], command: ESQLAstAllCommands) =>
  tokens.filter(({ start }) => start >= command.location.min).slice(wordsOfName(command));

/** Where the name of a command ends in a text. */
const endOfName = (tokens: SpecToken[], command: ESQLAstAllCommands): number => {
  const name = tokens
    .filter(({ start }) => start >= command.location.min)
    .slice(0, wordsOfName(command));

  return name[name.length - 1]?.end ?? command.location.min;
};

/** The brackets left open by some tokens, each with the function it is the call of. */
const openIn = (tokens: SpecToken[]): Cursor['open'] =>
  tokens.reduce<Cursor['open']>((open, token, index) => {
    const before = tokens[index - 1];

    if (depthOf(token) > 0) {
      // A bracket written right after a name is the call of a function.
      return [...open, token.text === '(' && before?.isName ? before.text : undefined];
    }

    return depthOf(token) < 0 ? open.slice(0, -1) : open;
  }, []);

/** Reads what is written of a command up to the cursor. */
export const readCursor = (innerText: string, command: ESQLAstAllCommands): Cursor => {
  const { tokens: lexed, unreadOffsets } = lex(innerText);
  const all = ofCommand(lexed, command);
  const last = all[all.length - 1];
  const touching = last?.end === innerText.length ? last : undefined;
  // Right against the name of the command, nothing is being typed: the name is written.
  const isAfterName = innerText.length === endOfName(lexed, command);
  // A name can still go on, whatever it ends with: a pattern ends with a `*`.
  const isAfterWritten = isAfterName || (!touching?.isName && isWrittenWhole(touching?.text));
  // The word is read from the text: the lexer gives no token for a character it does not know.
  const [typed = ''] = isAfterWritten ? [] : (innerText.match(WORD) ?? []);
  // A name in quotes is one word, whatever is written in it.
  const wordStart = Math.min(
    innerText.length - typed.length,
    !isAfterWritten && touching?.isName ? touching.start : innerText.length
  );
  const word = innerText.slice(wordStart);
  const position = isAfterWritten ? 'after_written' : word ? 'in_word' : 'at_start';

  return {
    tokens: all.filter(({ end }) => end <= wordStart),
    word: word ? { text: word, start: wordStart, end: innerText.length } : undefined,
    position,
    open: openIn(all),
    hasUnreadText: unreadOffsets.some(
      (offset) =>
        offset >= command.location.min &&
        // Before the word, or the quote that opens a string the cursor is in.
        (offset < wordStart || innerText[offset] === '"')
    ),
  };
};
