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
  type MapParameterValues,
} from '../../definitions/utils/autocomplete/map_expression';
import { buildMapValueCompleteItem } from '../../registry/complete_items';
import type { ISuggestionItem } from '../../registry/types';
import type { OfferContext } from '../offer';
import type { ExpectedSlot } from '../reading';
import type { MapParameter } from '../slot_types';
import type { MapSlot } from '../types';
import { entityOf } from './entity';
import { readOpenList, valuesBy } from './map_list';

/** The values the editor proposes for a key, by what its value is. */
const valuesOf = async (
  parameter: MapParameter,
  { context, callbacks }: OfferContext
): Promise<ISuggestionItem[]> => {
  switch (parameter.type) {
    case 'string':
      return [
        // The entities of a kind, where it takes one.
        ...(parameter.valuesOf
          ? (await entityOf(parameter.valuesOf).list({ context, callbacks })).entities
          : []),
        ...(parameter.suggestedValues ?? []).map((value) => buildMapValueCompleteItem(value)),
      ];
    case 'number':
      return (parameter.suggestedValues ?? []).map((value) => buildMapValueCompleteItem(value));
    case 'boolean':
      return [buildMapValueCompleteItem('true'), buildMapValueCompleteItem('false')];
    case 'list':
      return [buildMapValueCompleteItem('[ $0 ]', '[]')];
    case 'map':
      return [];
  }
};

/** A key of a map, as the code the commands share for maps takes it. */
const toParameter = async (
  parameter: MapParameter,
  context: OfferContext
): Promise<MapParameterValues> => ({
  type: parameter.type === 'list' ? 'array' : parameter.type,
  description: parameter.description,
  suggestions: await valuesOf(parameter, context),
});

const toParameters = async (
  parameters: MapSlot['parameters'],
  context: OfferContext
): Promise<MapParameters> =>
  Object.fromEntries(
    await Promise.all(
      Object.entries(parameters).map(async ([key, parameter]) => [
        key,
        await toParameter(parameter, context),
      ])
    )
  );

/**
 * The keys a map has: its own, or those of the value written for the slot they depend on.
 * None for a value that has no keys of its own.
 */
const parametersOf = ({ parameters, parametersBy }: MapSlot, context: OfferContext) => {
  const written = parametersBy && context.references.valueOf(parametersBy.slot);

  return parametersBy && written !== undefined
    ? (parametersBy.values[written.toLowerCase()] ?? {})
    : parameters;
};

/** What the braces of a map are opened with for a key: its value to fill in. */
const valueToFill = (parameter: MapParameter): string => {
  if (parameter.type === 'string') {
    return '"$0"';
  }
  const [suggested] = (parameter.type === 'number' && parameter.suggestedValues) || [];

  return suggested ? `\${0:${suggested}}` : '$0';
};

/** The braces of a map, with the key the editor opens it with where it has one. */
const buildOpening = ({ parameters, opensWith }: MapSlot): ISuggestionItem => ({
  label: opensWith ?? '{ }',
  text: opensWith ? `{ "${opensWith}": ${valueToFill(parameters[opensWith])} }` : '{ $0 }',
  asSnippet: true,
  kind: 'Reference',
  detail: (opensWith && parameters[opensWith]?.description) ?? '',
});

/** The text of the map: what is written of it, up to the brace that closes it. */
const textOfMap = ({ query, cursorPosition }: OfferContext): string => {
  const end = query.indexOf('}', cursorPosition);

  return query.substring(0, end === -1 ? query.length : end);
};

/** The texts a list of the map can still take: those it can hold that are not written in it. */
const offerListed = (
  parameters: MapSlot['parameters'],
  innerText: string,
  context: OfferContext
): ISuggestionItem[] | undefined => {
  const list = readOpenList(innerText);
  const parameter = list && parameters[list.key];

  if (!list || parameter?.type !== 'list') {
    return undefined;
  }

  const { values } = parameter;
  const all = 'key' in values ? valuesBy(values, textOfMap(context)) : values;

  return all
    .filter((value) => !list.written.includes(value))
    .map((value) => buildMapValueCompleteItem(`"${value}"`));
};

/**
 * What a map offers. Before it is opened: its braces. Inside it: its keys and their values,
 * from the code the commands share for maps, which reads the text itself; and inside a list
 * of it, the texts the list can hold.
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

  const parameters = parametersOf(slot, context);

  return (
    offerListed(parameters, innerText, context) ??
    getCommandMapExpressionSuggestions(innerText, await toParameters(parameters, context))
  );
};
