/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { buildFieldsDefinitions } from '../../definitions/utils/functions';
import { allStarConstant } from '../../registry/complete_items';
import type { ISuggestionItem } from '../../registry/types';
import { format } from '../format';
import { unquoted } from '../references';
import type { OfferContext, SlotOffer } from '../offer';
import type { ExpectedSlot } from '../reading';
import type { ColumnSlot } from '../types';
import { entityOf, fieldsOfWritten, writtenEntity } from './entity';

/**
 * The columns a slot takes: the fields of the entity it points at, or the columns of the
 * query so far. Where a column of the query is matched with an entity, the editor says with
 * what, and offers none while it does not know that entity.
 */
const getColumns = async (
  { of, matchedWith, types }: ColumnSlot,
  used: string[],
  context: OfferContext
): Promise<ISuggestionItem[]> => {
  if (of) {
    return buildFieldsDefinitions(fieldsOfWritten(of, context) ?? [], false);
  }

  const columns = (await context.callbacks?.getByType?.(types ? [...types] : 'any', used)) ?? [];

  if (!matchedWith) {
    return columns;
  }

  const name = writtenEntity(matchedWith, context);
  const detail = name && entityOf(matchedWith.entity).describeMatch(name, context.context);

  return detail ? columns.map((column) => ({ ...column, detail })) : [];
};

/**
 * The columns of a slot. In a list, the columns already listed are left out where each is
 * listed once, and a column typed in full comes with what follows it.
 */
export const offerColumns = async (
  slot: ColumnSlot,
  { listed, afterWord = [] }: ExpectedSlot,
  context: OfferContext
): Promise<SlotOffer> => {
  const { list } = slot;
  const { word, position } = context.cursor;
  const used = list?.unique ? [...listed, word?.text ?? ''].filter(Boolean).map(unquoted) : [];
  const columns = await getColumns(slot, used, context);

  if (!list) {
    return { items: columns.map((column) => format(column, 'value', position)) };
  }

  // Where `*` is all of a list, it is offered while nothing is listed.
  const takesWildcard = list.wildcard === true || (list.wildcard === 'alone' && !listed.length);

  return {
    items: [
      ...(takesWildcard ? [format(allStarConstant, 'listed', position)] : []),
      ...columns.map((column) => format(column, 'listed', position)),
    ],
    // No comma where no column is left to list.
    afterWord: afterWord.filter(({ kind }) => kind !== 'separator' || columns.length > 0),
  };
};
