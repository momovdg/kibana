/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { withAutoSuggest } from '../../../definitions/utils/autocomplete/helpers';
import type { ISuggestionItem } from '../../../registry/types';
import { BRACKETS, afterWritten, withSymbol } from '../../offer/format';
import type { OfferContext } from '../../offer/offer';
import type { ExpectedSlot } from '../../read/reading';
import type { SubquerySlot } from '../types';

type Continuing = NonNullable<SubquerySlot['continues']>;

/** The brackets that open the query, with the cursor inside them. */
const buildOpening = (
  { opening }: Continuing,
  { followedBy }: ExpectedSlot,
  { cursor }: OfferContext
): ISuggestionItem =>
  withSymbol(
    withAutoSuggest({
      ...opening,
      kind: 'Issue',
      text: afterWritten(BRACKETS, 'value', cursor.position),
      asSnippet: true,
    }),
    followedBy
  );

/**
 * What a query that goes on from the one it is in offers. Before it is opened, its brackets:
 * one can be opened right before another, and none while a word is typed. Inside it, commands
 * are written as in the query: what is offered there is the query's to say, and it is asked.
 */
export const offerContinuing = async (
  continues: Continuing,
  expected: ExpectedSlot,
  context: OfferContext
): Promise<ISuggestionItem[]> => {
  const { callbacks, cursor } = context;
  const { start } = expected;

  if (start === undefined) {
    return cursor.word ? [] : [buildOpening(continues, expected, context)];
  }

  return (
    (await callbacks?.suggestInBrackets?.({ start, notInItself: continues.notInItself })) ?? []
  );
};
