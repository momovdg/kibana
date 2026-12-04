/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import {
  assignCompletionItem,
  commaCompleteItem,
  headerSemiColonCompleteItem,
} from '../registry/complete_items';
import type { ISuggestionItem } from '../registry/types';
import type { OfferContext } from './offer';
import type { Expected } from './reading';
import type { SymbolText } from './types';

/**
 * A symbol of a spec, as the editor offers it: each one has its item. An `=` says that it
 * defines a column only where it does.
 */
export const symbolItem = (text: SymbolText, namesColumn = false): ISuggestionItem => {
  switch (text) {
    case '=':
      return namesColumn ? assignCompletionItem : { ...assignCompletionItem, detail: '' };
    case ',':
      return commaCompleteItem;
    // The next statement starts on the line below.
    case ';':
      return headerSemiColonCompleteItem;
  }
};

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

/** The symbol after what is expected, where it is written right after the cursor already. */
export const symbolWrittenAfter = (
  expected: Expected,
  context: OfferContext
): SymbolText | undefined =>
  'followedBy' in expected && isWrittenNext(expected.followedBy, context)
    ? expected.followedBy
    : undefined;
