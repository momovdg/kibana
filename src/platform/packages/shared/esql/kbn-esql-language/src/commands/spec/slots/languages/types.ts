/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ISuggestionItem } from '../../../registry/types';
import type { OfferContext } from '../../offer';

/** A query in another language, as it is written in a command, with where the cursor is in it. */
export interface EmbeddedQuery {
  /**
   * What is written of the query, from its start to the end of the command, without the
   * brackets it is all in where it is: none where nothing of it is written yet.
   */
  text?: string;
  /** Where the cursor is in that text. */
  cursor?: number;
  /** What is written of the command up to the cursor, its name too. */
  written: string;
  /**
   * The query is given a name and nothing of it is written: it is written in brackets then,
   * so what starts it comes with them.
   */
  needsBrackets: boolean;
  context: OfferContext['context'];
}

/** What a language says of itself, for the code that offers a query written in it. */
export interface LanguageDefinition {
  /** What the language takes at the cursor. */
  offer: (query: EmbeddedQuery) => ISuggestionItem[];
}
