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
import { BRACES, withSymbol, quoted } from '../format';
import type { OfferContext, SlotOffer } from '../offer';
import type { ExpectedSlot } from '../reading';
import type {
  KindAsked,
  MapParameter,
  MapParameters as KeysOfMap,
  NamedValue,
} from '../slot_types';
import type { MapSlot } from '../types';
import { entityOf, writtenKey } from './entity';
import { envOf } from './entity_offer';
import { readMapText, readOpenList, valuesByKey } from './map_list';

/** The kinds of entity the values of a map can be, whichever keys it has. */
export const kindsOfMap = ({ parameters, parametersBy }: MapSlot): KindAsked[] =>
  [parameters ?? {}, ...Object.values(parametersBy?.values ?? {})]
    .flatMap((keys) => Object.values(keys))
    .flatMap((parameter) =>
      parameter.type === 'string' && parameter.valuesOf
        ? [{ kind: parameter.valuesOf, purpose: parameter.valuesFor }]
        : []
    );

/** Values that are proposed: each under its own name where it has one, with what is said of it. */
const buildProposed = (
  values: readonly string[] | Readonly<Record<string, NamedValue>>
): ISuggestionItem[] =>
  Array.isArray(values)
    ? values.map((value) => buildMapValueCompleteItem(value))
    : Object.entries(values).map(([value, { label, detail }]) => ({
        ...buildMapValueCompleteItem(value, label),
        detail,
      }));

/** The values the editor proposes for a key, by what its value is. */
const valuesOf = async (
  parameter: MapParameter,
  context: OfferContext
): Promise<ISuggestionItem[]> => {
  switch (parameter.type) {
    case 'string':
      return [
        // The entities of a kind, where it takes one.
        ...(parameter.valuesOf
          ? (await entityOf(parameter.valuesOf).list(envOf(context))).entities
          : []),
        ...(parameter.suggestedValues ?? []).map((value) => buildMapValueCompleteItem(value)),
      ];
    case 'number':
      return buildProposed(parameter.suggestedValues ?? []);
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

const toParameters = async (parameters: KeysOfMap, context: OfferContext): Promise<MapParameters> =>
  Object.fromEntries(
    await Promise.all(
      Object.entries(parameters).map(async ([key, parameter]) => [
        key,
        await toParameter(parameter, context),
      ])
    )
  );

/**
 * The keys a map has: its own, or those of what is written for the slot they depend on. None
 * for a name that has no keys of its own.
 */
const parametersOf = (slot: MapSlot, context: OfferContext): KeysOfMap => {
  if (!slot.parametersBy) {
    return slot.parameters;
  }

  const { slot: dependsOn, values, whenNotWritten } = slot.parametersBy;
  const name = writtenKey(dependsOn, context) ?? whenNotWritten;

  return (name !== undefined && values[name]) || {};
};

/** The braces of a map, where it is not opened yet. */
const buildOpening = (): ISuggestionItem => ({
  label: '{ }',
  text: BRACES,
  asSnippet: true,
  kind: 'Reference',
  detail: '',
});

/** The texts a list of the map can still take: those it can hold that are not written in it. */
const offerListed = (
  parameters: KeysOfMap,
  innerText: string,
  mapText: string
): ISuggestionItem[] | undefined => {
  const list = readOpenList(innerText);
  const parameter = list && parameters[list.key];

  if (!list || parameter?.type !== 'list') {
    return undefined;
  }

  const { values } = parameter;
  const all = 'key' in values ? valuesByKey(values, mapText) : values;

  return all
    .filter((value) => !list.written.includes(value))
    .map((value) => buildMapValueCompleteItem(quoted(value)));
};

/**
 * What a map offers. Before it is opened: its braces. Inside it: its keys and their values,
 * from the code the commands share for maps, which reads the text itself; and inside a list
 * of it, the texts the list can hold.
 */
export const offerMap = async (
  slot: MapSlot,
  { start, followedBy }: ExpectedSlot,
  context: OfferContext
): Promise<SlotOffer> => {
  const parameters = parametersOf(slot, context);

  if (start === undefined) {
    // A map that has no key for what is written is not one to open.
    const hasKeys = Object.keys(parameters).length > 0;

    return { items: hasKeys ? [withSymbol(buildOpening(), followedBy)] : [] };
  }

  const innerText = context.query.substring(0, context.cursorPosition);

  return {
    items:
      offerListed(parameters, innerText, readMapText(context.query, start)) ??
      getCommandMapExpressionSuggestions(innerText, await toParameters(parameters, context)),
  };
};
