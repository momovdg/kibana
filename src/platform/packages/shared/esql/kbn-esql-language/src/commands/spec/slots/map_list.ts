/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { matchesWildcardPattern } from '../../definitions/utils/regex';
import type { ValuesByKey } from '../slot_types';

/** A list of a map that the cursor is in: the key it is the value of, and the texts in it. */
export interface OpenList {
  key: string;
  written: string[];
}

const QUOTED = /"((?:[^"\\]|\\.)*)"/g;
// A list left open at the end of the text, with the key it is the value of.
const OPEN_LIST = /"([^"]+)"\s*:\s*\[([^\]{}]*)$/;

/** The list the text ends in, where it ends in one. */
export const readOpenList = (textBefore: string): OpenList | undefined => {
  const [, key, inside] = textBefore.match(OPEN_LIST) ?? [];

  return key === undefined
    ? undefined
    : { key, written: [...inside.matchAll(QUOTED)].map(([, text]) => text) };
};

/** The text written for a key of a map, where one is. */
const textOf = (key: string, mapText: string): string | undefined =>
  [...mapText.matchAll(/"([^"]+)"\s*:\s*"([^"]*)"/g)].find(([, name]) => name === key)?.[2];

const everyValue = ({ matching }: ValuesByKey): string[] =>
  [...new Set(Object.values(matching).flat())].sort();

/**
 * The values a list can hold by what another key of the map says: those of the pattern its
 * value matches; of the pattern that holds while it is not written; and every value there is
 * where its value matches none.
 */
export const valuesBy = (values: ValuesByKey, mapText: string): readonly string[] => {
  const hasKey = new RegExp(`"${values.key}"\\s*:`).test(mapText);
  const written = hasKey ? textOf(values.key, mapText)?.toLowerCase() : undefined;
  const pattern = hasKey
    ? Object.keys(values.matching).find(
        (candidate) =>
          written !== undefined && matchesWildcardPattern(candidate.toLowerCase(), written)
      )
    : values.whenNotWritten;

  return (pattern !== undefined && values.matching[pattern]) || everyValue(values);
};
