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
import { isVisibleToken, readEsqlLexer } from '../../../language/shared/lexer_scope';

/*
 * The text of a command as tokens: what the lexer makes of it, with what the code that reads
 * specs needs to know of each.
 */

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

// esql-js: the lexer has a constant for each token, in `@elastic/esql-grammar`, which this
// package does not depend on directly: the tokens are named here by their text. To take up
// again if that package becomes a dependency, or `@elastic/esql` comes to export them.
// The tokens the grammar reads as a name or a part of one, in any of its modes.
const NAME_TOKENS = new Set([
  'UNQUOTED_IDENTIFIER',
  'QUOTED_IDENTIFIER',
  'ID_PATTERN',
  'UNQUOTED_SOURCE',
  'DOT',
]);

const { symbolicNames } = Parser.create('').lexer;

// Some commands read their text as source names, whatever it is: an operator or a brace is
// one of them then. What is made only of such characters is no name.
const OPERATORS_ONLY = /^[+\-/%^<>=!{}|&~\s]+$/;

const DEPTH: Record<string, number> = { '(': 1, '[': 1, '{': 1, ')': -1, ']': -1, '}': -1 };

/** The bracket a query in brackets opens with. */
export const OPENS_QUERY = '(';

const BRACKET = /[(){}[\]]/;

/** Whether a text holds a bracket of any kind. */
export const holdsBracket = (text: string): boolean => BRACKET.test(text);

/** How a token changes the number of open brackets. */
export const depthOf = ({ text }: SpecToken): number => DEPTH[text] ?? 0;

// esql-js: `Parser.tokens` gives the tokens of a text, not where the lexer could not read it,
// which the matcher needs. To take up again if it comes to report that too.
/** The tokens of a text, with where the lexer could not read it. */
export const lex = (text: string) => {
  const { tokens, unreadOffsets } = readEsqlLexer(text);
  const read = tokens
    .filter(isVisibleToken)
    .map(({ text: tokenText, start, stop, type }): SpecToken => ({
      text: tokenText,
      start,
      end: stop + 1,
      isName: NAME_TOKENS.has(symbolicNames[type] ?? '') && !OPERATORS_ONLY.test(tokenText.trim()),
    }));

  return {
    unreadOffsets,
    // A `*` on its own is a pattern, but after a name and a space it is the operator.
    tokens: read.map((token, index) =>
      token.text.trim() === '*' && read[index - 1]?.isName && read[index - 1].end < token.start
        ? { ...token, isName: false }
        : token
    ),
  };
};

/** How many words the name of a command is written in: its type where it has one, and its name. */
export const wordsOfName = (command: ESQLAstAllCommands): number =>
  command.name.split(' ').length + ('commandType' in command && command.commandType ? 1 : 0);

/** Of the tokens of a text, those of a command after its name. */
export const ofCommand = (tokens: SpecToken[], command: ESQLAstAllCommands) =>
  tokens.filter(({ start }) => start >= command.location.min).slice(wordsOfName(command));
