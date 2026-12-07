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

const SIGN = /^[-+]$/;

// How a number, with its sign where it has one, or a text starts.
const LITERAL_START = /^(?:[-+]?\d|')/;

/** Whether some tokens can be a name: the grammar reads them as one, and none is a bracket. */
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
 * Whether some tokens can be a constant: one of the words the slot gives, where it gives some,
 * and otherwise a literal. A literal is a number, with its sign and unit where it has them, or
 * a text, whatever the grammar reads them as: no name is one, nor what a bracket opens.
 */
export const canBeConstant = ({ words }: ConstantSlot, tokens: SpecToken[]): boolean =>
  words
    ? Object.keys(words).includes(text(tokens).toLowerCase())
    : depthOf(tokens[0]) === 0 &&
      // A sign alone is no number yet.
      !SIGN.test(text(tokens)) &&
      !tokens.some(({ isName, text: part }) => isName && part !== '.' && !LITERAL_START.test(part));
