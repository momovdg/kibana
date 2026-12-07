/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ESQLAstAllCommands } from '@elastic/esql/types';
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
 *   `PLAIN_NAME` in `slots/embedded.ts`, which is the narrower, as a query name is an identifier.
 * - Whether the word is all of a value: by what each role knows, a known column, a known entity
 *   or a name of the language, in the slot of that role. Which longer names it can still become
 *   is one rule, in `slots/typed_word.ts`.
 * They differ on purpose: merging them would make one role's idea of a word the rule of all.
 */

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
// right after a letter is a part of a word, as in `prefix:name`; one after a quote is not, as
// in `"key":`.
const WORD = /(?:[^\s,=:()[\]{}]|(?<=\w):(?!:))+$/;

// What can still go on: a word, and what takes the next thing right against it, as an opening
// bracket or brace, the `::` of a cast and the dot of a name.
const GOES_ON = /[\w`(\[{.:?]$/;

/** Whether a token that ends at the cursor is written whole. None ends there after a space. */
export const isWrittenWhole = (touching: string | undefined): boolean =>
  touching !== undefined && !GOES_ON.test(touching);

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
  // A name can still go on, whatever it ends with: a pattern ends with a `*`.
  const isAfterWritten = isAfterName || (!touching?.isName && isWrittenWhole(touching?.text));
  // The word is read from the text: the lexer gives no token for a character it does not know.
  const [typed = ''] = isAfterWritten ? [] : (innerText.match(WORD) ?? []);
  // A name is one word, whatever is written in it: its parts in quotes and its dots too.
  const wordStart = Math.min(
    innerText.length - typed.length,
    !isAfterWritten && touching?.isName ? startOfName(all) : innerText.length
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
