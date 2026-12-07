/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import type { SupportedDataType } from '../../../definitions/types';
import type { EntityThatGives } from '../entity/type';

/** A slot that takes a column: one of the query, or a field of an entity. */
export interface ColumnSlot {
  kind: 'slot';
  role: 'column';
  /** The types a column has to have. Any type where there is none. */
  types?: readonly SupportedDataType[];
  /** The column is a field of the entity written for that slot, not a column of the query. */
  of?: EntityThatGives<'fields'>;
  /**
   * The column is matched with the entity written for that slot: the editor says with what,
   * and offers none while it does not know that entity.
   */
  matchedWith?: EntityThatGives<'match'>;
  /** One or more of them, separated by commas, and what holds for the list. Set with `listOf`. */
  list?: {
    /** A column is listed once. */
    unique?: true;
    /**
     * `*` can stand for every column: next to others in the list, or `'alone'`, where it is
     * all of the list. Or it only stands for a part of a name, `'inNames'`, as in `host.*`:
     * it is written and not proposed.
     */
    wildcard?: true | 'alone' | 'inNames';
  };
}
