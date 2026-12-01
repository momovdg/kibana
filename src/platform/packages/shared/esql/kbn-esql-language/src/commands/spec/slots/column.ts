/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import {
  allStarConstant,
  commaCompleteItem,
  newLineCompleteItem,
  pipeCompleteItem,
} from '../../registry/complete_items';
import type { ISuggestionItem } from '../../registry/types';
import { format } from '../format';
import type { OfferContext } from '../offer';
import type { ColumnSlot } from '../types';

const unquoted = (name: string): string => name.replace(/`/g, '');

/**
 * What can follow a column of a list, offered with the columns: the editor shows these once
 * what is typed is a whole column, so one choice ends the name and goes on.
 */
const getFollowUps = (canListMore: boolean): ISuggestionItem[] =>
  [
    newLineCompleteItem,
    format(pipeCompleteItem, 'pipe', { followsWord: true }),
    ...(canListMore ? [format(commaCompleteItem, 'separator', { followsWord: true })] : []),
  ].map((item) => ({ ...item, preserveTypedPrefix: true, requiresExistingColumnMatch: true }));

/**
 * The columns of the query so far. In a list, the columns already listed are left out where
 * each is listed once.
 */
export const offerColumns = async (
  { list, unique, types, wildcard }: ColumnSlot,
  listed: string[],
  { callbacks, typed, followsWord }: OfferContext
): Promise<ISuggestionItem[]> => {
  const used = list && unique ? [...listed, typed].filter(Boolean).map(unquoted) : [];
  const columns = (await callbacks?.getByType?.(types ? [...types] : 'any', used)) ?? [];

  if (!list) {
    return columns.map((column) => format(column, 'value', { followsWord }));
  }

  return [
    ...getFollowUps(columns.length > 0),
    ...(wildcard ? [format(allStarConstant, 'listed', { followsWord })] : []),
    ...columns.map((column) => format(column, 'listed', { followsWord })),
  ];
};
