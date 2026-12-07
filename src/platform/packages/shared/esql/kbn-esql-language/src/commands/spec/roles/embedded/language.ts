/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import type { ISuggestionItem } from '../../../registry/types';
import type { OfferContext } from '../../offer/offer';

/*
 * What a language has to say of itself for a query written in it inside a command. The code
 * that reads specs knows this and no language: each one is written outside it, and found by
 * its name in one place.
 */

/** A query in another language, as it is written in a command, with where the cursor is in it. */
export interface LanguageQuery {
  /**
   * What is written of the query, from its start to the end of the command, without the
   * brackets it is all in where it is: none where nothing of it is written yet.
   */
  text?: string;
  /** Where the cursor is in that text. */
  cursor?: number;
  /** The cursor is past the end of that text, after a space: no word is being typed at it. */
  isPastText?: boolean;
  /** The query is still to start, and it is written in brackets: what starts it opens them. */
  opensBrackets: boolean;
  /** What the editor knows where the command is written. */
  context: OfferContext['context'];
  /** What the editor can be asked: a language asks it for what only it knows of. */
  callbacks?: OfferContext['callbacks'];
}

/** What a language says of itself. */
export interface LanguageDefinition {
  /**
   * What the language takes at the cursor. Inside the text of a query the language spaces
   * what it offers, by its own rules; what starts a query is spaced as any value of a command.
   * It can take its time: what it offers may be something the editor has to be asked for.
   */
  offer: (query: LanguageQuery) => ISuggestionItem[] | Promise<ISuggestionItem[]>;
  /**
   * How much of what is written of the query before the cursor an item takes the place of,
   * in characters back from the cursor: the word typed of it, or nothing where it is written
   * after what is there. The language says so because it is the one that knows its words.
   */
  replaces: (item: ISuggestionItem, written: string) => number;
  /**
   * Whether a name is all of something a query can start with, as one the language can read
   * a value of: what the language takes after it is offered with it then.
   */
  isWholeName: (name: string, context: OfferContext['context']) => boolean;
}
