/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { castEsToKbnFieldTypeName, KBN_FIELD_TYPES } from '@kbn/field-types';
import { isList, isMap, isStringLiteral } from '@elastic/esql';
import type { ESQLMapEntry, ESQLSingleAstItem } from '@elastic/esql/types';
import { DOUBLE_QUOTED_STRING_REGEX } from './autocomplete/map_expression';
import { type MapValueType } from '../../registry/complete_items';

// Parses mapParams format: {name='paramName', values=[val1, val2], description='param desc', type=[valuesType]}
// Captures: [1] = param name, [2] = comma-separated values
export const MAP_PARAMS_REGEX =
  /\{name='([^']*(?:''[^']*)*)'(?:,\s*values=\[([^\]]*)\])?[^,}]*(?:,\s*description='([^']*(?:''[^']*)*)')?[^,}]*(?:,\s*type=\[([^\]]*)\])?\}/g;
const STRIP_SINGLE_QUOTES_REGEX = /^'|'$/g;

type ParsedMapParameter = Record<
  string,
  {
    type: MapValueType;
    rawType: string;
    description: string;
    values: string[];
  }
>;

export function getMapNestingLevel(text: string): number {
  // Ignore braces inside quoted strings and escaped braces
  const sanitized = text
    .replace(DOUBLE_QUOTED_STRING_REGEX, '')
    .replace(/\\\{/g, '')
    .replace(/\\\}/g, '');

  const openBraces = (sanitized.match(/\{/g) || []).length;
  const closeBraces = (sanitized.match(/\}/g) || []).length;

  return openBraces - closeBraces;
}

/** A key written in a map, with the text written for it where its value is one. */
export interface MapKeyWritten {
  key: string;
  text?: string;
}

const MAP_TEXT_REGEX = /"((?:[^"\\]|\\.)*)"/y;
const MAP_KEY_SYMBOL_REGEX = /\s*:\s*/y;
const OPENING_BRACKETS = ['{', '['];
const CLOSING_BRACKETS = ['}', ']'];

/**
 * Reads the keys of a map from the brace that opens it: its own keys only, none of a map or
 * a list that is the value of one of them.
 */
export function readMapKeys(textFromBrace: string): MapKeyWritten[] {
  const keys: MapKeyWritten[] = [];
  let depth = 0;
  // Where the value of the last key starts, while nothing of it is read.
  let valueStart = -1;

  for (let offset = 0; offset < textFromBrace.length; offset++) {
    MAP_TEXT_REGEX.lastIndex = offset;

    const [text, inside] = MAP_TEXT_REGEX.exec(textFromBrace) ?? [];

    if (text === undefined) {
      const character = textFromBrace[offset];

      depth += OPENING_BRACKETS.includes(character) ? 1 : 0;
      depth -= CLOSING_BRACKETS.includes(character) ? 1 : 0;
      continue;
    }

    MAP_KEY_SYMBOL_REGEX.lastIndex = offset + text.length;

    const [symbol] = (depth === 1 && MAP_KEY_SYMBOL_REGEX.exec(textFromBrace)) || [];

    if (symbol !== undefined) {
      keys.push({ key: inside });
      valueStart = offset + text.length + symbol.length;
    } else if (depth === 1 && valueStart === offset) {
      keys[keys.length - 1].text = inside;
    }

    offset += text.length + (symbol?.length ?? 0) - 1;
  }

  return keys;
}

/** Finds where the map that is left open at the end of a text starts; -1 when none is. */
export function findOpenMapStart(text: string): number {
  const open: number[] = [];

  for (let offset = 0; offset < text.length; offset++) {
    MAP_TEXT_REGEX.lastIndex = offset;

    const [quoted] = MAP_TEXT_REGEX.exec(text) ?? [];

    if (quoted !== undefined) {
      offset += quoted.length - 1;
    } else if (text[offset] === '{') {
      open.push(offset);
    } else if (text[offset] === '}') {
      open.pop();
    }
  }

  return open[open.length - 1] ?? -1;
}

/**
 * Checks if the cursor is inside an unclosed map expression.
 */
export function isInsideMapExpression(text: string): boolean {
  return getMapNestingLevel(text) > 0;
}

/**
 * Finds a string-keyed entry in an ES|QL map AST.
 */
export function getMapEntryByStringKeyFromAst(
  map: ESQLSingleAstItem | undefined,
  name: string
): ESQLMapEntry | undefined {
  if (!isMap(map)) {
    return undefined;
  }

  return map.entries.find(
    (entry) => isStringLiteral(entry.key) && entry.key.valueUnquoted === name
  );
}

/** Returns string literal values from a list-valued map entry. */
export function getMapStringListValuesFromAst(
  map: ESQLSingleAstItem | undefined,
  name: string
): string[] | undefined {
  const entry = getMapEntryByStringKeyFromAst(map, name);

  if (!entry || !isList(entry.value)) {
    return undefined;
  }

  return entry.value.values.filter(isStringLiteral).map(({ valueUnquoted }) => valueUnquoted);
}

const TypeMap: Partial<Record<KBN_FIELD_TYPES, MapValueType>> = {
  [KBN_FIELD_TYPES.STRING]: 'string',
  [KBN_FIELD_TYPES.NUMBER]: 'number',
  [KBN_FIELD_TYPES.BOOLEAN]: 'boolean',
};

/**
 * Parses a mapParams definition string into ParsedMapParameter.
 *
 * Input:  "{name='boost', values=[2.5], description='Boost value', type=[float]}, {name='analyzer', values=[standard], description='analyzer used', type=[keyword]}"
 * Output: { boost: { type: 'number', ... }, analyzer: { type: 'string', ... } }
 */
export function parseMapParams(mapParamsStr: string): ParsedMapParameter {
  const result: ParsedMapParameter = {};

  for (const match of mapParamsStr.matchAll(MAP_PARAMS_REGEX)) {
    const paramName = match[1];
    const rawValues = match[2] ?? '';
    const description = match[3] ?? '';
    const rawTypes = match[4] ?? 'keyword';

    const values = rawValues
      .split(',')
      .map((val) => val.trim().replace(STRIP_SINGLE_QUOTES_REGEX, ''))
      .filter(Boolean);
    const parsedTypesFromDefinition = rawTypes.split(',');
    const mappedTypesFromDefinition = parsedTypesFromDefinition.map((type) =>
      castEsToKbnFieldTypeName(type.trim())
    );
    const uniqueMappedTypes = Array.from(new Set(mappedTypesFromDefinition));

    result[paramName] = {
      type: TypeMap[uniqueMappedTypes[0]] || 'string',
      rawType: parsedTypesFromDefinition[0],
      description,
      values,
    };
  }

  return result;
}
