/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { buildSubqueryCompleteItems } from '../../../registry/complete_items';
import type { ISuggestionItem } from '../../../registry/types';
import { afterWritten, withSymbol } from '../../offer/format';
import type { OfferContext, SlotOffer } from '../../offer/offer';
import type { ExpectedSlot } from '../../read/reading';
import type { SubquerySlot } from '../types';
import { OPENS_QUERY } from '../../read/tokens';
import { isWrittenNext } from '../../read/written_next';
import { offerAfterKind } from '../entity/offer';
import { offerContinuing } from './continuing';

/**
 * What a query in brackets offers. One that goes on from the query it is in has its own
 * rules. One that starts from a source offers, before it is opened, its brackets with a
 * command a query can start with, for each such command: not inside another query in
 * brackets, while a word is typed, or right before one that is written. What is written
 * inside it is a query of its own, and is not offered here.
 */
export const offerSubquery = async (
  slot: SubquerySlot,
  expected: ExpectedSlot,
  context: OfferContext
): Promise<SlotOffer> => {
  if (slot.continues) {
    return { items: await offerContinuing(slot.continues, expected, context) };
  }

  const { cursor } = context;
  const canStart =
    expected.start === undefined &&
    !context.context?.isCursorInSubquery &&
    !cursor.word &&
    !isWrittenNext(OPENS_QUERY, context);

  return {
    items: canStart
      ? buildSubqueryCompleteItems().map((item) =>
          withSymbol(
            { ...item, text: afterWritten(item.text, 'value', cursor.position) },
            expected.followedBy
          )
        )
      : [],
  };
};

/** What the editor proposes at the end of a command that ends after a query in brackets. */
export const offerAfterSubquery = async (
  { standsFor }: SubquerySlot,
  context: OfferContext
): Promise<ISuggestionItem[]> => (standsFor ? offerAfterKind(standsFor, context) : []);
