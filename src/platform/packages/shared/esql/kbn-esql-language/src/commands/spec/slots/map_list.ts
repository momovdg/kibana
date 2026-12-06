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
  /** The text ends right after one of its texts, or a space after it: none is being written. */
  isAfterText: boolean;
}

// A text of a list that is whole, with nothing but space after it.
const ENDS_IN_TEXT = /"\s*$/;

const QUOTED = /"((?:[^"\\]|\\.)*)"/g;
// A list left open at the end of the text, with the key it is the value of.
const OPEN_LIST = /"([^"]+)"\s*:\s*\[([^\]{}]*)$/;

/** The list the text ends in, where it ends in one. */
export const readOpenList = (textBefore: string): OpenList | undefined => {
  const [, key, inside] = textBefore.match(OPEN_LIST) ?? [];

  if (key === undefined) {
    return undefined;
  }

  return {
    key,
    written: [...inside.matchAll(QUOTED)].map(([, text]) => text),
    // With its whole texts taken out, a quote left is one that opens a text.
    isAfterText: ENDS_IN_TEXT.test(inside) && !inside.replace(QUOTED, '').includes('"'),
  };
};

// esql-js: `Parser.parseMap` and `isMap` read a map that is whole. They are no use here while
// the parser throws on a map that is not finished, and leaves it out of the tree: the cursor
// is in one. To take up again if the parser comes to recover such a map.

/**
 * The text of a map of the query, from the brace that opens it to the one that closes it, or
 * to the end of its command where it is not closed. A brace or a pipe inside a text is none.
 */
export const readMapText = (query: string, start: number): string => {
  let depth = 0;
  let isInText = false;
  // Where the command ends, where the map is not closed: at a pipe that is in no text.
  let endOfCommand = query.length;

  for (let offset = start; offset < query.length; offset++) {
    const character = query[offset];

    if (character === '\\') {
      // What follows a backslash is written as it is: a quote there closes no text.
      offset++;
    } else if (character === '"') {
      isInText = !isInText;
    } else if (!isInText && character === '|') {
      return query.slice(start, offset);
    } else if (!isInText && character === '{') {
      depth++;
    } else if (!isInText && character === '}' && --depth === 0) {
      return query.slice(start, offset + 1);
    } else if (character === '|' && endOfCommand === query.length) {
      // A text that is never closed does not hold the commands after it.
      endOfCommand = offset;
    }
  }

  return query.slice(start, isInText ? endOfCommand : query.length);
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
export const valuesByKey = (values: ValuesByKey, mapText: string): readonly string[] => {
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
