/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { OfferContext } from '../offer/offer';
import type { Expected } from './reading';
import type { SymbolText } from '../types';

// What is left of a word that the cursor is in.
const REST_OF_WORD = /^[^\s,=:;()[\]{}|]*/;

// What a word is made of, as the last thing before the cursor: the cursor is in a word then.
const IN_WORD = /[^\s,=:;()[\]{}|]$/;

/**
 * What is left, after the cursor, of the word the cursor is in: nothing where it is in none,
 * as right before a word that starts there.
 */
export const restOfWord = ({
  query,
  cursorPosition,
}: Pick<OfferContext, 'query' | 'cursorPosition'>): string =>
  IN_WORD.test(query.slice(0, cursorPosition))
    ? (REST_OF_WORD.exec(query.slice(cursorPosition))?.[0] ?? '')
    : '';

/**
 * Whether something is the next thing written after the cursor: after what is left of the
 * word the cursor is in, and any space.
 */
export const isWrittenNext = (
  text: string | undefined,
  { query, cursorPosition }: Pick<OfferContext, 'query' | 'cursorPosition'>
) =>
  text !== undefined &&
  query
    .slice(cursorPosition + restOfWord({ query, cursorPosition }).length)
    .trimStart()
    .startsWith(text);

/**
 * Whether a keyword, or a word that acts as one, is the next thing written after the cursor:
 * all of it, in small letters or capitals, and not as the start of a longer name.
 */
export const isKeywordWrittenNext = (
  text: string,
  { query, cursorPosition }: Pick<OfferContext, 'query' | 'cursorPosition'>
): boolean => {
  const next = query
    .slice(cursorPosition + restOfWord({ query, cursorPosition }).length)
    .trimStart();

  return (
    next.slice(0, text.length).toUpperCase() === text.toUpperCase() &&
    !/^\w/.test(next.slice(text.length))
  );
};

/** The symbol after what is expected, where it is written right after the cursor already. */
export const symbolWrittenAfter = (
  expected: Expected,
  context: OfferContext
): SymbolText | undefined =>
  'followedBy' in expected && isWrittenNext(expected.followedBy, context)
    ? expected.followedBy
    : undefined;
