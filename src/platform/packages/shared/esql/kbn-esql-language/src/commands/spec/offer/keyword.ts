/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { SuggestionCategory } from '../../../language/autocomplete/utils/sorting/types';
import type { ISuggestionItem } from '../../registry/types';
import type { CursorPosition } from '../read/cursor';
import { BRACES, format, quoted, withSymbol, write } from './format';
import type { Expected } from '../read/reading';

const capitalized = (text: string): string => `${text[0]}${text.slice(1).toLowerCase()}`;

/**
 * A keyword, or a word that acts as one, as the editor offers it. One that is always followed
 * by a symbol comes with it, as a name comes with its `=`.
 */
export const buildKeywordItem = (
  {
    text,
    detail,
    followedBy,
    opensMap,
    filledWith,
    rest = text,
  }: Extract<Expected, { kind: 'keyword' | 'word' }>,
  position: CursorPosition
): ISuggestionItem => {
  const item = format(
    {
      label: text,
      // Where its first words are written, what is left of it.
      text: rest,
      kind: 'Reference',
      detail: detail ?? capitalized(text),
      category: SuggestionCategory.LANGUAGE_KEYWORD,
    },
    'keyword',
    position
  );

  // One that is always followed by a map comes with its braces, the cursor between them.
  if (opensMap) {
    return { ...item, text: `${item.text}${BRACES}`, asSnippet: true };
  }

  // One that opens a clause comes with all of it: the text after its symbol, to be typed
  // over, and the keyword that closes the clause. Where the symbol is written after the cursor
  // the clause is there: the word comes alone.
  if (filledWith && followedBy) {
    const { text: fill, closedBy } = filledWith;
    const assigned = withSymbol(item, followedBy);

    return {
      ...assigned,
      label: `${text} ${followedBy} "..."${closedBy ? ` ${closedBy}` : ''}`,
      category: SuggestionCategory.COMMAND_MODIFIER,
      text: closedBy
        ? `${assigned.text}${write(quoted(`$\{1:${fill}}`), 'value')}${write(closedBy, 'keyword')}$0`
        : `${assigned.text}${write(quoted(`$\{0:${fill}}`), 'filled')}`,
      asSnippet: true,
    };
  }

  return withSymbol(item, followedBy);
};
