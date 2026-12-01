/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { SuggestionCategory } from '../../language/autocomplete/utils/sorting/types';
import type { ISuggestionItem } from '../registry/types';
import { format, write } from './format';
import type { OfferContext } from './offer';
import type { Expected } from './reading';

const capitalized = (text: string): string => `${text[0]}${text.slice(1).toLowerCase()}`;

/**
 * A keyword, or a word that acts as one, as the editor offers it. One that is always followed
 * by a symbol comes with it, as a name comes with its `=`.
 */
export const buildKeywordItem = (
  { text, detail, followedBy, rest = text }: Extract<Expected, { kind: 'keyword' | 'word' }>,
  { followsWord }: Pick<OfferContext, 'followsWord'>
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
    { followsWord }
  );

  return followedBy ? { ...item, text: item.text + write(followedBy, 'assignment') } : item;
};
