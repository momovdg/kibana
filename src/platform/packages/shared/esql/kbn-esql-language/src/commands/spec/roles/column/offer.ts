/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { columnExists } from '../../../definitions/utils/autocomplete/helpers';
import { buildFieldsDefinitions } from '../../../definitions/utils/functions';
import { allStarConstant } from '../../../registry/complete_items';
import type { ISuggestionItem } from '../../../registry/types';
import { format } from '../../offer/format';
import { unquoted } from '../../read/references';
import type { OfferContext, SlotOffer } from '../../offer/offer';
import type { ExpectedSlot } from '../../read/reading';
import type { ColumnSlot, SlotNode } from '../../types';
import { entityOf, fieldsOfWritten, writtenEntity } from '../entity/entity';
import { offerAround } from '../typed_word';

/** The columns a slot takes. One matched with an entity says with what: none while unknown. */
const getColumns = async (
  { of, matchedWith, types }: ColumnSlot,
  used: string[],
  context: OfferContext
): Promise<ISuggestionItem[]> => {
  if (of) {
    const fields = fieldsOfWritten(of, context) ?? [];

    return buildFieldsDefinitions(
      fields.filter((field) => !used.includes(field)),
      false
    );
  }

  const columns = (await context.callbacks?.getByType?.(types ? [...types] : 'any', used)) ?? [];

  if (!matchedWith) {
    return columns;
  }

  const name = writtenEntity(matchedWith, context);
  const detail = name && entityOf(matchedWith.entity).describeMatch(name, context.context);

  return detail ? columns.map((column) => ({ ...column, detail })) : [];
};

const ALL_COLUMNS = '*';

/** Whether a name is a column the slot can read: a field of its entity, or one of the query. */
export const isKnownColumn = (
  slot: SlotNode | undefined,
  name: string,
  asked: Pick<OfferContext, 'references' | 'context'>
): boolean =>
  slot?.role === 'column' && slot.of
    ? (fieldsOfWritten(slot.of, asked)?.includes(unquoted(name)) ?? false)
    : columnExists(name, asked.context);

/** Not offered again: the columns of a list that takes each once, the fields written unnamed. */
const listedColumns = (
  slot: ColumnSlot,
  { references }: OfferContext,
  isNamed?: boolean
): string[] => {
  const written = references.writtenFor(slot);

  if (slot.of) {
    return isNamed
      ? []
      : written
          .filter(({ name }) => name === undefined)
          .map(({ expression }) => unquoted(expression));
  }

  return slot.list?.unique ? written.map(({ expression }) => unquoted(expression)) : [];
};

/** The columns of a slot: one typed in full, or a pattern, comes with what follows it. */
export const offerColumns = async (
  slot: ColumnSlot,
  { listed, afterWord, endsItem, isNamed }: ExpectedSlot,
  context: OfferContext
): Promise<SlotOffer> => {
  const { word, position } = context.cursor;
  const columns = await getColumns(slot, listedColumns(slot, context, isNamed), context);
  // Where `*` is all of a list, it is offered while nothing is listed.
  const { wildcard } = slot.list ?? {};
  const takesWildcard = wildcard === true || (wildcard === 'alone' && !listed.length);
  // What ends an item of a list is written as one: the comma that can follow sticks to it.
  const items = [...(takesWildcard ? [allStarConstant] : []), ...columns].map((column) =>
    format(column, endsItem ? 'listed' : 'value', position)
  );

  // A pattern is whole as it is written: no column completes it.
  const takesPatterns = wildcard === true || wildcard === 'inNames';
  const isPattern = takesPatterns && word?.text.includes(ALL_COLUMNS) === true;

  return offerAround(
    items,
    word?.text,
    word !== undefined && (isPattern || isKnownColumn(slot, word.text, context)),
    afterWord
  );
};

/** Whether a list of columns can take another: one is left, and `*` does not stand for them all. */
export const takesMoreColumns = async (slot: ColumnSlot, context: OfferContext) => {
  const listed = listedColumns(slot, context);

  const { wildcard } = slot.list ?? {};

  if (wildcard && wildcard !== 'inNames' && listed.includes(ALL_COLUMNS)) {
    return false;
  }

  return !slot.list?.unique || (await getColumns(slot, listed, context)).length > 0;
};
