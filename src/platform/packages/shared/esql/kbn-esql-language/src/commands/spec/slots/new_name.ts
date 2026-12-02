/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { buildUserDefinedColumnsDefinitions } from '../../definitions/utils/autocomplete/helpers';
import { getNewUserDefinedColumnSuggestion } from '../../registry/complete_items';
import type { ISuggestionItem } from '../../registry/types';
import { format, withSymbol } from '../format';
import type { OfferContext } from '../offer';
import type { NewNameSlot, SymbolText } from '../types';

/** A name made up by the editor, for what is given one before an `=`. */
const buildMadeUpName = ({ callbacks }: OfferContext): ISuggestionItem => {
  const name = callbacks?.getSuggestedUserDefinedColumnName?.() || '';

  return { ...getNewUserDefinedColumnSuggestion(name), text: name };
};

/**
 * A name for something new, as the editor proposes one, with the symbol that follows it. It
 * is the name of the slot where it has one; before an `=`, a name the editor makes up; and
 * anywhere else the name is left to the user.
 */
export const offerNewName = (
  { suggestedName }: NewNameSlot,
  followedBy: SymbolText | undefined,
  context: OfferContext
): ISuggestionItem[] => {
  if (!suggestedName && followedBy !== '=') {
    return [];
  }

  const [item] = suggestedName
    ? buildUserDefinedColumnsDefinitions([suggestedName])
    : [buildMadeUpName(context)];

  return [withSymbol(format(item, 'value', context.cursor.position), followedBy)];
};
