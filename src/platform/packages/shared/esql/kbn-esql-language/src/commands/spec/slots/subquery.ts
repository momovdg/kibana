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
import type { OfferContext } from '../offer';
import type { ExpectedSlot } from '../reading';
import type { SubquerySlot } from '../slot_types';

/**
 * What a query in brackets offers before it is opened: its brackets with a command a query
 * can start with, for each such command. What is written inside it is a query of its own,
 * and is not offered here.
 */
export const offerSubquery = (
  { preview }: SubquerySlot,
  { start, followedBy }: ExpectedSlot,
  { context, cursor }: OfferContext
): ISuggestionItem[] =>
  // A query in brackets is not written inside another, and no word goes on to be one.
  start === undefined && !context?.isCursorInSubquery && !cursor.word
    ? buildSubqueryCompleteItems({ previewCommands: preview }).map((item) =>
        withSymbol({ ...item, text: afterWritten(item.text, 'value', cursor.position) }, followedBy)
      )
    : [];
