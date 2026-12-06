/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { setup } from '../autocomplete/__tests__/helpers';
import * as lexerScope from './lexer_scope';

const { getEsqlLexerTokens, isVisibleToken, readEsqlLexer } = lexerScope;

describe('getEsqlLexerTokens', () => {
  it('reads visible tokens from incomplete autocomplete input', () => {
    const visibleTokenTexts = getEsqlLexerTokens('FROM a | KEEP ')
      .filter(isVisibleToken)
      .map(({ text }) => text);

    expect(visibleTokenTexts).toEqual(['FROM', 'a', '|', 'KEEP']);
  });

  it('keeps tokens emitted before incomplete trailing text', () => {
    const visibleTokenTexts = getEsqlLexerTokens('FROM a | EVAL "abc')
      .filter(isVisibleToken)
      .map(({ text }) => text);

    expect(visibleTokenTexts).toEqual(['FROM', 'a', '|', 'EVAL']);
  });

  it('keeps tokens emitted before a lexer error', () => {
    const visibleTokenTexts = getEsqlLexerTokens('FROM a | EVAL )')
      .filter(isVisibleToken)
      .map(({ text }) => text);

    expect(visibleTokenTexts).toEqual(['FROM', 'a', '|', 'EVAL', ')']);
  });
});

describe('readEsqlLexer', () => {
  it('reads a text once: the reading of a text that was just read is the same one', () => {
    const reading = readEsqlLexer('FROM a | KEEP b');

    expect(readEsqlLexer('FROM a | KEEP b')).toBe(reading);
    expect(getEsqlLexerTokens('FROM a | KEEP b')).toBe(reading.tokens);
  });

  it('keeps the last four readings, and no more', () => {
    const first = readEsqlLexer('ROW first = 1');

    ['ROW a = 1', 'ROW b = 1', 'ROW c = 1'].forEach((text) => readEsqlLexer(text));
    expect(readEsqlLexer('ROW first = 1')).toBe(first);

    ['ROW d = 1', 'ROW e = 1', 'ROW f = 1', 'ROW g = 1'].forEach((text) => readEsqlLexer(text));
    expect(readEsqlLexer('ROW first = 1')).not.toBe(first);
  });

  it('says what it could not read', () => {
    expect(readEsqlLexer('SHOW lolz').unreadOffsets).not.toEqual([]);
    expect(readEsqlLexer('SHOW INFO').unreadOffsets).toEqual([]);
  });
});

describe('one request for suggestions', () => {
  afterEach(() => jest.restoreAllMocks());

  /** Every text that is asked to be lexed while what comes at the cursor of a query is found. */
  const textsLexedAt = async (query: string): Promise<string[]> => {
    const { suggest } = await setup('^');
    const read = jest.spyOn(lexerScope, 'readEsqlLexer');
    const readTokens = jest.spyOn(lexerScope, 'getEsqlLexerTokens');

    await suggest(query);

    return [...read.mock.calls, ...readTokens.mock.calls].map(([text]) => text);
  };

  it.each([
    'FROM a | STATS AVG(doubleField) WHERE ^ BY keywordField | LIMIT 1',
    'FROM a | KEEP doubleField, ^',
    'FROM a | FORK (STATS AVG(doubleField) WHERE ^ BY keywordField) (LIMIT 1)',
    'PROMQL index=timeseries_index step=5m ^',
  ])(
    'asks for the same few texts again and again, so that each is lexed once: %s',
    async (query) => {
      const texts = await textsLexedAt(query);
      const different = new Set(texts);

      // The texts are shared by what asks for them, with nothing handed from one to the other.
      expect(texts.length).toBeGreaterThan(different.size);
      // More texts than are kept would be lexed again each time one comes back.
      expect(different.size).toBeLessThanOrEqual(4);
      // They are the query up to the cursor, and all of it where what is after the cursor counts.
      expect([...different].every((text) => query.replace('^', '').startsWith(text))).toBe(true);
    }
  );
});
