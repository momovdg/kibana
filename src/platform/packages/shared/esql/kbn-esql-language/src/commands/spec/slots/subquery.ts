/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { buildSubqueryCompleteItems } from '../../registry/complete_items';
import type { ISuggestionItem } from '../../registry/types';
import { afterWritten, withSymbol } from '../format';
import type { OfferContext, SlotOffer } from '../offer';
import type { ExpectedSlot } from '../reading';
import type { SubquerySlot } from '../slot_types';
import { isWrittenNext } from '../written_next';
import { offerAfterKind } from './entity_offer';

const OPENS = '(';

/**
 * What a query in brackets offers before it is opened: its brackets with a command a query
 * can start with, for each such command. What is written inside it is a query of its own,
 * and is not offered here. Nor is it offered inside another query in brackets, while a word
 * is typed, or right before one that is written.
 */
export const offerSubquery = (
  { preview }: SubquerySlot,
  { start, followedBy }: ExpectedSlot,
  context: OfferContext
): SlotOffer => {
  const { cursor } = context;
  const canStart =
    start === undefined &&
    !context.context?.isCursorInSubquery &&
    !cursor.word &&
    !isWrittenNext(OPENS, context);

  return {
    items: canStart
      ? buildSubqueryCompleteItems({ previewCommands: preview }).map((item) =>
          withSymbol(
            { ...item, text: afterWritten(item.text, 'value', cursor.position) },
            followedBy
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
