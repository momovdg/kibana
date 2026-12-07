/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { buildUserDefinedColumnsDefinitions } from '../../../definitions/utils/autocomplete/helpers';
import { getNextNamedSubqueryName } from '../../../definitions/utils/named_subqueries';
import {
  getNewNamedSubquerySuggestion,
  getNewUserDefinedColumnSuggestion,
} from '../../../registry/complete_items';
import type { ISuggestionItem } from '../../../registry/types';
import { format, withSymbol } from '../../offer/format';
import type { OfferContext, SlotOffer } from '../../offer/offer';
import type { ExpectedSlot } from '../../read/reading';
import type { NewNameSlot } from '../../types';
import { fieldsOfWritten } from '../entity/entity';

/** The slot of the entity whose fields the part a name is given to reads, where it reads one. */
const entityNamed = ({ naming }: ExpectedSlot) =>
  naming?.role === 'column' ? naming.of : undefined;

/** The fields of that entity, which a made-up name has to differ from: none where it is unknown. */
const fieldsNamed = (expected: ExpectedSlot, context: OfferContext): string[] | undefined => {
  const entity = entityNamed(expected);

  return entity && fieldsOfWritten(entity, context);
};

const buildMadeUpName = (expected: ExpectedSlot, context: OfferContext): ISuggestionItem => {
  // A query in brackets is named as one, apart from the columns.
  if (expected.naming?.role === 'subquery') {
    const subqueryName = getNextNamedSubqueryName(context.context?.namedSubqueries);

    return getNewNamedSubquerySuggestion(subqueryName);
  }

  const taken = fieldsNamed(expected, context);
  const name = context.callbacks?.getSuggestedUserDefinedColumnName?.(taken) || '';

  return getNewUserDefinedColumnSuggestion(name);
};

/**
 * A name for something new, with the symbol that follows it: the name of the slot where it has
 * one; before an `=`, a name the editor makes up; anywhere else the name is left to the user.
 */
export const offerNewName = (
  { suggestedName }: NewNameSlot,
  expected: ExpectedSlot,
  context: OfferContext
): SlotOffer => {
  const { followedBy } = expected;

  // There is nothing to name while the entity whose fields would be named is not known.
  const namesNothing = entityNamed(expected) !== undefined && !fieldsNamed(expected, context);

  if ((!suggestedName && followedBy !== '=') || namesNothing) {
    return { items: [] };
  }

  const [item] = suggestedName
    ? buildUserDefinedColumnsDefinitions([suggestedName])
    : [buildMadeUpName(expected, context)];
  // A proposed name that something is assigned to is there to be typed over.
  const proposed =
    suggestedName && followedBy === '='
      ? { ...item, text: `\${1:${suggestedName}}`, asSnippet: true }
      : item;

  return { items: [withSymbol(format(proposed, 'value', context.cursor.position), followedBy)] };
};
