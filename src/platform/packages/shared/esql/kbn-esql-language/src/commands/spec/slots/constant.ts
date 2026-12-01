/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { buildConstantsDefinitions } from '../../definitions/utils/literals';
import type { ISuggestionItem } from '../../registry/types';
import { format } from '../format';
import type { OfferContext } from '../offer';
import type { ConstantSlot } from '../types';

/**
 * The values the editor proposes for a constant. In a list, the ones for an item after the
 * first can differ.
 */
export const offerConstants = (
  { suggestedValues = [], suggestedNextValues = suggestedValues, detail = '' }: ConstantSlot,
  listed: string[],
  { followsWord }: OfferContext
): ISuggestionItem[] =>
  buildConstantsDefinitions(
    [...(listed.length ? suggestedNextValues : suggestedValues)],
    detail
  ).map((item) => format(item, 'value', { followsWord }));
