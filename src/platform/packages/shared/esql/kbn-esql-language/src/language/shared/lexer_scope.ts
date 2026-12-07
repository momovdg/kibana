/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { Parser, type ParseResult } from '@elastic/esql';
import { Token } from 'antlr4';

export type EsqlLexerToken = ParseResult['tokens'][number];

/** What the lexer makes of a text: its tokens, and where it found something it does not know. */
export interface EsqlLexerReading {
  tokens: EsqlLexerToken[];
  /** The offset of each character the lexer could not make a token of. */
  unreadOffsets: number[];
}

/** Where each line of a text starts. */
const lineStartsOf = (text: string): number[] => {
  const starts = [0];

  for (let index = text.indexOf('\n'); index !== -1; index = text.indexOf('\n', index + 1)) {
    starts.push(index + 1);
  }

  return starts;
};

const lexText = (text: string): EsqlLexerReading => {
  const tokens: EsqlLexerToken[] = [];
  const maxTokens = text.length + 1;

  try {
    const parser = Parser.create(text);

    // Normal inputs stop on EOF. This cap is only a defensive guard in case the
    // lexer does not reach EOF;
    while (tokens.length < maxTokens) {
      const token = parser.lexer.nextToken();

      if (token.type === Token.EOF) {
        break;
      }

      tokens.push(token);
    }

    const lineStarts = lineStartsOf(text);

    return {
      tokens,
      // The lexer reports them by line and column, both counted from one.
      unreadOffsets: parser.errors
        .getErrors()
        .map(
          ({ startLineNumber, startColumn }) => lineStarts[startLineNumber - 1] + startColumn - 1
        ),
    };
  } catch {
    // Parser.parse can recover from malformed input. For autocomplete, keep going
    // with whatever tokens the lexer managed to emit before it failed.
    return { tokens, unreadOffsets: [] };
  }
};

// One request for suggestions reads the same two texts several times: the query up to the
// cursor, and all of it. The last readings are kept, so each text is lexed once.
const KEPT = 4;
const lastReadings = new Map<string, EsqlLexerReading>();

/**
 * Reads lexer tokens best-effort from incomplete autocomplete input, with what it could not
 * read. What it returns is shared by its callers: it is not to be changed.
 */
export function readEsqlLexer(text: string): EsqlLexerReading {
  const kept = lastReadings.get(text);

  if (kept) {
    return kept;
  }

  const reading = lexText(text);

  if (lastReadings.size >= KEPT) {
    lastReadings.delete(lastReadings.keys().next().value ?? text);
  }

  lastReadings.set(text, reading);

  return reading;
}

/**
 * Whether a text ends inside a text in quotes that is not closed: the lexer makes no token of
 * one, and leaves its quote unread.
 */
export function endsInOpenText(text: string): boolean {
  return readEsqlLexer(text).unreadOffsets.some((offset) => text[offset] === '"');
}

/** Reads lexer tokens best-effort from incomplete autocomplete input. */
export function getEsqlLexerTokens(text: string): EsqlLexerToken[] {
  return readEsqlLexer(text).tokens;
}

/** Filters out hidden-channel tokens such as whitespace and comments. */
export function isVisibleToken(token: EsqlLexerToken): boolean {
  return token.channel === Token.DEFAULT_CHANNEL;
}
