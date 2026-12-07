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
} from '../../../definitions/utils/autocomplete/map_expression';
import { withAutoSuggest } from '../../../definitions/utils/autocomplete/helpers';
import { buildMapValueCompleteItem, commaCompleteItem } from '../../../registry/complete_items';
import type { ISuggestionItem } from '../../../registry/types';
import { BRACES, afterWritten, format, withSymbol, quoted } from '../../offer/format';
import type { OfferContext, SlotOffer } from '../../offer/offer';
import type { ExpectedSlot } from '../../read/reading';
import type { KindAsked, MapParameter, MapParameters as KeysOfMap, NamedValue } from '../types';
import type { MapSlot } from '../../types';
import { entityOf, writtenKey } from '../entity/entity';
import { envOf } from '../entity/offer';
import { readMapText, readOpenList, valuesByKey } from './list';
import { endsInBareValue, keysWritten, readPlaceInMap } from './place';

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

// What closes a map or a list of one, where it comes next after the cursor.
const CLOSING_NEXT = { '}': /^\s*\}/, ']': /^\s*\]/ } as const;

/**
 * The bracket that closes a map, or a list of one: it takes the place of the one the editor
 * wrote when it was opened, where that one comes next, so that the cursor is left after it.
 */
const buildClosing = (
  { query, cursorPosition, cursor }: OfferContext,
  bracket: keyof typeof CLOSING_NEXT = '}'
): ISuggestionItem => {
  const [untilBracket] = query.substring(cursorPosition).match(CLOSING_NEXT[bracket]) ?? [''];

  return withAutoSuggest({
    label: bracket,
    // A list is closed right against its last text; a map after a space.
    text: bracket === '}' ? afterWritten(bracket, 'value', cursor.position) : bracket,
    kind: 'Reference',
    detail: '',
    rangeToReplace: { start: cursorPosition, end: cursorPosition + untilBracket.length },
  });
};

const buildComma = ({ cursor }: OfferContext): ISuggestionItem =>
  withAutoSuggest(format(commaCompleteItem, 'separator', cursor.position));

/**
 * What a list of the map offers: the texts it can still take, those it can hold that are not
 * written in it; and after one of its texts, the comma while one is left, and its end.
 */
const offerListed = (
  parameters: KeysOfMap,
  innerText: string,
  mapText: string,
  context: OfferContext
): ISuggestionItem[] | undefined => {
  const list = readOpenList(innerText);
  const parameter = list && parameters[list.key];

  if (!list || parameter?.type !== 'list') {
    return undefined;
  }

  const { values } = parameter;
  const all = 'key' in values ? valuesByKey(values, mapText) : values;
  const left = all.filter((value) => !list.written.includes(value));

  return list.isAfterText
    ? [...(left.length ? [buildComma(context)] : []), buildClosing(context, ']')]
    : left.map((value) => buildMapValueCompleteItem(quoted(value)));
};

/** After a value of a map: the comma, while a key is left to write, and the end of the map. */
const offerAfterValue = (
  parameters: KeysOfMap,
  written: string,
  context: OfferContext
): ISuggestionItem[] => {
  const used = keysWritten(written);
  const hasKeyLeft = Object.keys(parameters).some((key) => !used.includes(key));

  return [...(hasKeyLeft ? [buildComma(context)] : []), buildClosing(context)];
};

/**
 * What a map offers. Before it is opened: its braces. Inside it: its keys and their values,
 * from the code the commands share for maps, which reads the text itself; inside a list of
 * it, the texts the list can hold; and after a value, what separates it from the next key or
 * ends the map.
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

    return { items: hasKeys ? [withAutoSuggest(withSymbol(buildOpening(), followedBy))] : [] };
  }

  const innerText = context.query.substring(0, context.cursorPosition);
  const written = context.query.substring(start, context.cursorPosition);

  if (readPlaceInMap(written) === 'after_value') {
    return { items: offerAfterValue(parameters, written, context) };
  }

  // A number can go on, or be whole: what follows it is offered next to what it can be,
  // written after it and not in its place.
  const { cursorPosition } = context;
  const afterBareValue = endsInBareValue(written)
    ? offerAfterValue(parameters, written, context).map((item) => ({
        ...item,
        rangeToReplace: item.rangeToReplace ?? { start: cursorPosition, end: cursorPosition },
      }))
    : [];

  // Whatever is chosen in a map, more of it follows: the suggestions open again.
  return {
    items: [
      ...(offerListed(parameters, innerText, readMapText(context.query, start), context) ??
        getCommandMapExpressionSuggestions(innerText, await toParameters(parameters, context))),
      ...afterBareValue,
    ].map(withAutoSuggest),
  };
};
