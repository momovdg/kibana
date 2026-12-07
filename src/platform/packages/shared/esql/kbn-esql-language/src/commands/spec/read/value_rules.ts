/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { isText } from '../offer/format';
import { depthOf, holdsBracket, type SpecToken } from './tokens';
import type { ConstantSlot } from '../types';

const text = (tokens: SpecToken[]): string => tokens.map((token) => token.text).join('');

// A sign with nothing after it.
const SIGN = /^[-+]$/;

// How a number, with its sign where it has one, or a text starts.
const LITERAL_START = /^(?:[-+]?\d|')/;

/*
 * What the value of a slot can be made of, by what the slot takes. It tells apart two parts of
 * a spec that can stand in the same place, as a name and a text.
 */

/**
 * Whether some tokens can be a name: one is a name for the grammar too, not a word of the
 * language, nor a bracket.
 */
export const canBeName = (tokens: SpecToken[]): boolean =>
  // No name starts with a digit or a sign, whatever the grammar reads them as in places.
  !/^[\d+-]/.test(tokens[0]?.text ?? '') &&
  tokens.every(
    // Nor does one hold a bracket, which the grammar reads as a part of a name in places.
    ({ isName, text: part }) => isName !== false && (part.startsWith('`') || !holdsBracket(part))
  );

/** Whether some tokens can be a column: a text in quotes is none. */
export const canBeColumn = ([first]: SpecToken[]): boolean => !isText(first.text);

/**
 * Whether some tokens can be a constant. One of the words a constant can be is its value,
 * though the grammar reads it as a name; and where it is one of a few words, no other value
 * is one. Otherwise it is a literal: no name is one, nor what a bracket opens. What starts
 * with a digit is a number, with its unit where it has one, and what starts with a quote is a
 * text, whatever the grammar reads them as where they are written. A number can have a sign.
 */
export const canBeConstant = ({ words }: ConstantSlot, tokens: SpecToken[]): boolean =>
  words
    ? Object.keys(words).includes(text(tokens).toLowerCase())
    : depthOf(tokens[0]) === 0 &&
      // A sign alone is no number yet.
      !SIGN.test(text(tokens)) &&
      !tokens.some(({ isName, text: part }) => isName && part !== '.' && !LITERAL_START.test(part));
