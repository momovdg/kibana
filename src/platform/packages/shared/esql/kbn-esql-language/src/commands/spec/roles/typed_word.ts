/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ISuggestionItem } from '../../registry/types';
import type { SlotOffer } from '../offer/offer';
import type { Expected } from '../read/reading';

const bare = (name: string): string => name.replace(/[`"]/g, '').trim().toLowerCase();

/** The name is what the editor shows: what is written can come with more, as a symbol. */
const goesOnFrom = (word: string) => {
  const typed = bare(word);

  return ({ label }: ISuggestionItem): boolean =>
    bare(label).startsWith(typed) && bare(label).length > typed.length;
};

/**
 * What a slot offers around the word being typed: its values, which the editor filters. Once
 * the word is all of a value, what follows it, and the values it can still go on to be.
 */
export const offerAround = (
  items: ISuggestionItem[],
  word: string | undefined,
  isWhole: boolean,
  afterWord: Expected[] = []
): SlotOffer =>
  word && isWhole
    ? { items: items.filter(goesOnFrom(word)), afterWord, isWordWhole: true }
    : { items };
