/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { columnExists } from '../../definitions/utils/autocomplete/helpers';
import { buildFieldsDefinitions } from '../../definitions/utils/functions';
import { allStarConstant } from '../../registry/complete_items';
import type { ISuggestionItem } from '../../registry/types';
import { format } from '../format';
import { unquoted } from '../references';
import type { OfferContext, SlotOffer } from '../offer';
import type { ExpectedSlot } from '../reading';
import type { ColumnSlot, SlotNode } from '../types';
import { entityOf, fieldsOfWritten, writtenEntity } from './entity';
import { offerAround } from './typed_word';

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

/** Whether a name is a column the slot can read: a field of its entity, or one of the query. */
export const isKnownColumn = (
  slot: SlotNode | undefined,
  name: string,
  asked: Pick<OfferContext, 'references' | 'context'>
): boolean =>
  slot?.role === 'column' && slot.of
    ? (fieldsOfWritten(slot.of, asked)?.includes(unquoted(name)) ?? false)
    : columnExists(name, asked.context);

/** The columns written for a slot where each is listed once, wherever they are in the command. */
const listedColumns = (slot: ColumnSlot, { references }: OfferContext): string[] =>
  slot.list?.unique
    ? references.writtenFor(slot).map(({ expression }) => unquoted(expression))
    : [];

/**
 * The columns of a slot. In a list where each is listed once, the ones already listed are
 * left out. A column typed in full comes with what follows it, next to the columns with a
 * longer name.
 */
export const offerColumns = async (
  slot: ColumnSlot,
  { listed, afterWord, endsItem }: ExpectedSlot,
  context: OfferContext
): Promise<SlotOffer> => {
  const { word, position } = context.cursor;
  const columns = await getColumns(slot, listedColumns(slot, context), context);
  // Where `*` is all of a list, it is offered while nothing is listed.
  const { wildcard } = slot.list ?? {};
  const takesWildcard = wildcard === true || (wildcard === 'alone' && !listed.length);
  // What ends an item of a list is written as one: the comma that can follow sticks to it.
  const items = [...(takesWildcard ? [allStarConstant] : []), ...columns].map((column) =>
    format(column, endsItem ? 'listed' : 'value', position)
  );

  return offerAround(
    items,
    word?.text,
    word !== undefined && isKnownColumn(slot, word.text, context),
    afterWord
  );
};

/** Whether a list of columns can take another one: where each is listed once, one is left. */
export const takesMoreColumns = async (slot: ColumnSlot, context: OfferContext) =>
  !slot.list?.unique || (await getColumns(slot, listedColumns(slot, context), context)).length > 0;
