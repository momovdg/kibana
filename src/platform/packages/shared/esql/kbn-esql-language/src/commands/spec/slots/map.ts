/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import {
  getCommandMapExpressionSuggestions,
  type MapParameters,
} from '../../definitions/utils/autocomplete/map_expression';
import type { ISuggestionItem } from '../../registry/types';
import type { OfferContext } from '../offer';
import type { ExpectedSlot } from '../reading';
import type { MapParameter } from '../slot_types';
import type { MapSlot } from '../types';
import { entityOf } from './entity';

/** The values the editor proposes for a key: the entities of a kind, where it takes one. */
const valuesOf = async (
  { valuesOf: kind }: MapParameter,
  { context, callbacks }: OfferContext
): Promise<ISuggestionItem[]> =>
  kind ? (await entityOf(kind).list({ context, callbacks })).entities : [];

/** The keys of a map, as the code the commands share for maps takes them. */
const toParameters = async (
  parameters: MapSlot['parameters'],
  context: OfferContext
): Promise<MapParameters> =>
  Object.fromEntries(
    await Promise.all(
      Object.entries(parameters).map(async ([key, parameter]) => [
        key,
        { ...parameter, suggestions: await valuesOf(parameter, context) },
      ])
    )
  );

/** The braces of a map, with the key the editor opens it with where it has one. */
const buildOpening = ({ parameters, opensWith }: MapSlot): ISuggestionItem => ({
  label: opensWith ?? '{ }',
  text: opensWith ? `{ "${opensWith}": "$0" }` : '{ $0 }',
  asSnippet: true,
  kind: 'Reference',
  detail: (opensWith && parameters[opensWith]?.description) ?? '',
});

/**
 * What a map offers. Before it is opened: its braces. Inside it: its keys and their values,
 * from the code the commands share for maps, which reads the text itself.
 */
export const offerMap = async (
  slot: MapSlot,
  { start }: ExpectedSlot,
  context: OfferContext
): Promise<ISuggestionItem[]> => {
  if (start === undefined) {
    return [buildOpening(slot)];
  }

  const innerText = context.query.substring(0, context.cursorPosition);

  return getCommandMapExpressionSuggestions(
    innerText,
    await toParameters(slot.parameters, context)
  );
};
