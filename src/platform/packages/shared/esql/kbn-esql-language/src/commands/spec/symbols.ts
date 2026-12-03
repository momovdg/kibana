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

/** A symbol of a spec, as the editor offers it: each one has its item. */
export const symbolItem = (text: SymbolText): ISuggestionItem => {
  switch (text) {
    case '=':
      return assignCompletionItem;
    case ',':
      return commaCompleteItem;
    // The next statement starts on the line below.
    case ';':
      return headerSemiColonCompleteItem;
  }
};

/** Whether a symbol is the next thing written after the cursor. */
export const isWrittenNext = (
  symbol: SymbolText | undefined,
  { query, cursorPosition }: OfferContext
) => symbol !== undefined && query.slice(cursorPosition).trimStart().startsWith(symbol);

/** The symbol after what is expected, where it is written right after the cursor already. */
export const symbolWrittenAfter = (
  expected: Expected,
  context: OfferContext
): SymbolText | undefined =>
  'followedBy' in expected && isWrittenNext(expected.followedBy, context)
    ? expected.followedBy
    : undefined;
