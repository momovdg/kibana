/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ESQLAstAllCommands } from '@elastic/esql/types';
import { isVisibleToken, readEsqlLexer } from '../../language/shared/lexer_scope';

/** A token of a command, as the matcher needs it. */
export interface SpecToken {
  text: string;
  start: number;
  end: number;
}

// Everything from the last space, comma or `=` to the cursor.
const TYPED = /[^\s,=]+$/;
const CLOSED_STRING = /^".*"$/s;

const countOf = (tokens: SpecToken[], text: string): number =>
  tokens.filter((token) => token.text === text).length;

/** What is read of a command before the cursor. */
export interface BeforeCursor {
  /** What is written after the name of the command, apart from what is being typed. */
  tokens: SpecToken[];
  /** What is being typed at the cursor: it is not written yet. */
  typed: string;
  /** How many brackets are open at the cursor. */
  openBrackets: number;
  /**
   * The cursor is right against something written, with nothing being typed: what comes next
   * starts there, with no space between.
   */
  followsWord: boolean;
  /** The token that ends right at the cursor, where there is one. */
  touching?: string;
  /** The lexer reports something written that it makes no token of: the text cannot be followed. */
  hasUnreadText: boolean;
}

/** What is written of a command up to the cursor, as the code that reads specs needs it. */
export const readBeforeCursor = (
  innerText: string,
  { name, location }: ESQLAstAllCommands
): BeforeCursor => {
  const { tokens: lexed, unreadOffsets } = readEsqlLexer(innerText);
  const all = lexed
    .filter(isVisibleToken)
    .filter(({ start }) => start >= location.min)
    .slice(name.split(' ').length)
    .map(({ text, start, stop }) => ({ text, start, end: stop + 1 }));
  const last = all[all.length - 1];
  // A string that is closed at the cursor is written: nothing can be added to it.
  const endsWithString = last?.end === innerText.length && CLOSED_STRING.test(last.text);
  // What else touches the cursor is still being typed: the editor filters the suggestions by
  // it. It is read from the text, as the lexer gives no token for a character it does not know.
  const [typed = ''] = endsWithString ? [] : (innerText.match(TYPED) ?? []);
  const typedFrom = innerText.length - typed.length;

  return {
    tokens: all.filter(({ end }) => end <= typedFrom),
    typed,
    touching: last?.end === innerText.length ? last.text : undefined,
    followsWord: !typed && /\S$/.test(innerText),
    openBrackets: countOf(all, '(') - countOf(all, ')'),
    hasUnreadText: unreadOffsets.some(
      (offset) =>
        offset >= location.min &&
        // Before what is being typed, or the quote that opens a string the cursor is in.
        (offset < typedFrom || innerText[offset] === '"')
    ),
  };
};
