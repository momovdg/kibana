/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ESQLAstAllCommands } from '@elastic/esql/types';
import { QUOTE } from '../offer/format';
import { depthOf, lex, ofCommand, wordsOfName, type SpecToken } from './tokens';

/*
 * "The word being typed" is asked in several places, and they are not one question:
 * - Where the word is, and what it is made of: here (`WORD`, `GOES_ON`), and for what is left of
 *   it after the cursor in `written_next.ts`. The second breaks on `;` and `|` too and takes
 *   no colon, because it reads text that is not yet tokens.
 * - Whether a token is a name: `isName` in `tokens.ts`, from the lexer; whether some tokens can
 *   be one, for a value: `canBeName` in `value_rules.ts`.
 * - Whether the word is more than a name, so that only what reads text can take it:
 *   `isMoreThanName` in `match.ts`; and whether it can still be the name a query is given:
 *   `PLAIN_NAME` in `roles/embedded/offer.ts`, which is the narrower, as a query name is an identifier.
 * - Whether the word is all of a value: by what each role knows, a known column, a known entity
 *   or a name of the language, in the slot of that role. Which longer names it can still become
 *   is one rule, in `roles/typed_word.ts`.
 * They differ on purpose: merging them would make one role's idea of a word the rule of all.
 */

/**
 * Where the cursor is, by what is right before it. At the start of something: after a space,
 * or right against what opens it, as a bracket, or against an operator that is itself written
 * against the word before it, as in `x=`: that is how its writer spaces it. In a word that is
 * still being typed. Or after something that is written whole, as a comma, an operator, a
 * closing bracket or a closed string, which what comes next is no part of.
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
  /** The cursor is in a text whose closing quote is not written before it. */
  isInText: boolean;
}

// Everything from the last space, comma, `=`, bracket or cast (`::`) to the cursor. A colon
// right after a letter is a part of a word, as in `prefix:name`; one after a quote is not, as
// in `"key":`.
const WORD = /(?:[^\s,=:()[\]{}]|(?<=\w):(?!:))+$/;

// What can still go on: a word, and what takes the next thing right against it, as an opening
// bracket or brace, the `::` of a cast and the dot of a name.
const GOES_ON = /[\w`(\[{.:?]$/;

// A name in quotes that is closed: its two quotes are there.
const QUOTED_NAME = /^`(?:[^`]|``)*`$/;

/** Whether a token that ends at the cursor is written whole. None ends there after a space. */
export const isWrittenWhole = (touching: string | undefined): boolean =>
  touching !== undefined && !GOES_ON.test(touching);

// An operator that has a space on both sides, where its writer gives it some.
const SPACED_OPERATOR = /^[=<>!]+$/;

/** Whether the token at the cursor is an operator written right against what is before it. */
const isWrittenTight = (tokens: SpecToken[]): boolean => {
  const [before, last] = tokens.slice(-2);

  return last !== undefined && SPACED_OPERATOR.test(last.text) && before?.end === last.start;
};

// What joins a name to what is written after it: the type of a cast, the selector of a source.
const JOINS_NAME = '::';

/** Where the name that some tokens end with starts: its parts are written against each other. */
const startOfName = (tokens: SpecToken[]): number => {
  let first = tokens.length - 1;

  while (first > 0 && tokens[first - 1].isName && tokens[first - 1].end === tokens[first].start) {
    first--;
  }

  return tokens[first].start;
};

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
  // A name can still go on, whatever it ends with: a pattern ends with a `*`. One in quotes
  // that are closed is written.
  const isAfterWritten =
    isAfterName ||
    (touching?.isName ? QUOTED_NAME.test(touching.text) : isWrittenWhole(touching?.text));
  // The word is read from the text: the lexer gives no token for a character it does not know.
  const [typed = ''] = isAfterWritten ? [] : (innerText.match(WORD) ?? []);
  // What is written after a `::` is a part of what is before it, as a cast or a selector.
  const joinsName = touching?.text === JOINS_NAME && all[all.length - 2]?.end === touching.start;
  // A name is one word, whatever is written in it: its parts in quotes and its dots too.
  const wordStart = Math.min(
    innerText.length - typed.length,
    !isAfterWritten && touching?.isName ? startOfName(all) : innerText.length,
    joinsName ? startOfName(all.slice(0, -1)) : innerText.length
  );
  const word = innerText.slice(wordStart);
  const isTight = isAfterWritten && touching !== undefined && isWrittenTight(lexed);
  const position = isAfterWritten && !isTight ? 'after_written' : word ? 'in_word' : 'at_start';
  const unread = unreadOffsets.filter((offset) => offset >= command.location.min);

  return {
    tokens: all.filter(({ end }) => end <= wordStart),
    word: word ? { text: word, start: wordStart, end: innerText.length } : undefined,
    position,
    open: openIn(all),
    hasUnreadText: unread.some(
      // Before the word, or the quote that opens a string the cursor is in.
      (offset) => offset < wordStart || innerText[offset] === QUOTE
    ),
    // The lexer makes no token of a text that is not closed: its quote is left unread.
    isInText: unread.some((offset) => innerText[offset] === QUOTE),
  };
};
