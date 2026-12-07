/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { readMapKeys } from '../../../definitions/utils/maps';

/** Where the cursor is in a map: at a key, at the value of one, or after a value that is whole. */
export type PlaceInMap = 'key' | 'value' | 'after_value';

const SPACE = /\s/;
const OPENING = ['{', '['];
const CLOSING = ['}', ']'];

/**
 * The place a map is left at by what is written of it, from the brace that opens it. A value
 * is whole once its text or its brackets are closed, or once a space follows it: one the
 * cursor is still against, as a number, can go on. Inside a list or a map of the map the
 * cursor is at a value.
 */
export const readPlaceInMap = (written: string): PlaceInMap => {
  // Any place can be the one a character is read at: the loop comes back to each.
  let place = 'key' as PlaceInMap;
  let depth = 0;
  let isInText = false;
  let isInBareValue = false;

  for (let offset = 0; offset < written.length; offset++) {
    const character = written[offset];

    if (isInText) {
      // What follows a backslash is written as it is: a quote there closes no text.
      offset += character === '\\' ? 1 : 0;
      isInText = character !== '"';
      place = !isInText && depth === 1 && place === 'value' ? 'after_value' : place;
    } else if (character === '"') {
      isInText = true;
    } else if (OPENING.includes(character)) {
      depth++;
    } else if (CLOSING.includes(character)) {
      place = --depth === 1 ? 'after_value' : place;
    } else if (depth !== 1) {
      continue;
    } else if (character === ':') {
      place = 'value';
    } else if (character === ',') {
      place = 'key';
    } else if (SPACE.test(character)) {
      place = isInBareValue ? 'after_value' : place;
    } else {
      isInBareValue = place === 'value';
      continue;
    }

    isInBareValue = false;
  }

  return depth > 1 ? 'value' : place;
};

/** The names of the keys written in a map so far. */
export const keysWritten = (written: string): string[] =>
  readMapKeys(written).map(({ key }) => key);

/** Whether what is written of a map ends with a value that is no text, the cursor against it. */
export const endsInBareValue = (written: string): boolean =>
  readPlaceInMap(written) === 'value' && /:\s*[^\s",:{}[\]]+$/.test(written);
