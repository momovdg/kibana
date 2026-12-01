/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { getNewUserDefinedColumnSuggestion } from '../../registry/complete_items';
import type { ISuggestionItem } from '../../registry/types';
import { format, write } from '../format';
import type { OfferContext } from '../offer';
import type { SymbolText } from '../types';

/**
 * A name for something new, as the editor proposes one: with the `=` that follows it. Where
 * no `=` follows, the name is left to the user.
 */
export const offerNewName = (
  followedBy: SymbolText | undefined,
  { callbacks, cursor }: OfferContext
): ISuggestionItem[] => {
  if (followedBy !== '=') {
    return [];
  }

  const name = callbacks?.getSuggestedUserDefinedColumnName?.() || '';
  const item = format(
    { ...getNewUserDefinedColumnSuggestion(name), text: name },
    'value',
    cursor.position
  );

  return [{ ...item, text: item.text + write(followedBy, 'assignment') }];
};
