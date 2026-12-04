/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { depthOf, type SpecToken } from './tokens';
import type { SlotNode } from './types';

const BRACKET = /[(){}[\]]/;

const text = (tokens: SpecToken[]): string => tokens.map((token) => token.text).join('');

/**
 * Whether some tokens can be a name: one is a name for the grammar too, not a word of the
 * language, nor a bracket.
 */
export const canBeName = (tokens: SpecToken[]): boolean =>
  // No name starts with a digit, whatever the grammar reads a number as in places.
  !/^\d/.test(tokens[0]?.text ?? '') &&
  tokens.every(
    // Nor does one hold a bracket, which the grammar reads as a part of a name in places.
    ({ isName, text: part }) => isName !== false && (part.startsWith('`') || !BRACKET.test(part))
  );

/**
 * Whether some tokens written against each other can be the value of a slot, by what the slot
 * takes. It tells apart two parts of a spec that can stand in the same place, as a name and a
 * text.
 */
export const canBeValueOf = (slot: SlotNode, tokens: SpecToken[]): boolean => {
  const [first] = tokens;

  switch (slot.role) {
    case 'newName':
      return canBeName(tokens);
    // A text in quotes is no column.
    case 'column':
      return !first.text.startsWith('"');
    case 'constant': {
      // One of the words a constant can be is its value, though the grammar reads it as a
      // name; and where it is one of a few words, no other value is one.
      if (slot.words) {
        return Object.keys(slot.words).includes(text(tokens).toLowerCase());
      }

      // Otherwise it is a literal: no name is one, nor what a bracket opens. What starts
      // with a digit is a number, with its unit where it has one, and what starts with a
      // quote is a text, whatever the grammar reads them as where they are written.
      return (
        depthOf(first) === 0 &&
        !tokens.some(({ isName, text: part }) => isName && part !== '.' && !/^[\d']/.test(part))
      );
    }
    case 'entity':
    case 'expression':
    case 'map':
    case 'subquery':
    case 'embedded':
      return true;
  }
};
