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
import { format } from './format';
import type { KeywordNode } from './types';

const capitalized = (text: string): string => `${text[0]}${text.slice(1).toLowerCase()}`;

/** A keyword as the editor offers it. */
export const buildKeywordItem = ({ text, detail }: KeywordNode): ISuggestionItem =>
  format(
    {
      label: text,
      text,
      kind: 'Reference',
      detail: detail ?? capitalized(text),
      category: SuggestionCategory.LANGUAGE_KEYWORD,
    },
    'keyword'
  );
