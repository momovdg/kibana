/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { allStarConstant } from '../../registry/complete_items';
import { format } from '../format';
import type { OfferContext, SlotOffer } from '../offer';
import type { ExpectedSlot } from '../reading';
import type { ColumnSlot } from '../types';

const unquoted = (name: string): string => name.replace(/`/g, '');

/**
 * The columns of the query so far. In a list, the columns already listed are left out where
 * each is listed once, and a column typed in full comes with what follows it.
 */
export const offerColumns = async (
  { list, types }: ColumnSlot,
  { listed, afterWord = [] }: ExpectedSlot,
  { callbacks, cursor: { word, position } }: OfferContext
): Promise<SlotOffer> => {
  const used = list?.unique ? [...listed, word?.text ?? ''].filter(Boolean).map(unquoted) : [];
  const columns = (await callbacks?.getByType?.(types ? [...types] : 'any', used)) ?? [];

  if (!list) {
    return { items: columns.map((column) => format(column, 'value', position)) };
  }

  return {
    items: [
      ...(list.wildcard ? [format(allStarConstant, 'listed', position)] : []),
      ...columns.map((column) => format(column, 'listed', position)),
    ],
    // No comma where no column is left to list.
    afterWord: afterWord.filter(({ kind }) => kind !== 'separator' || columns.length > 0),
  };
};
