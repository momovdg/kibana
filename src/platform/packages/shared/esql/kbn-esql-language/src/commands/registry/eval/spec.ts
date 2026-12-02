/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { FULL_TEXT_SEARCH_DEFINITIONS } from '../../definitions/constants';
import { named, repeat, slot, type CommandSpec } from '../../spec/types';
import { Location } from '../types';

// The full text search functions are for filtering: here one is offered only to be scored.
export const FUNCTIONS_TO_IGNORE = {
  names: [...FULL_TEXT_SEARCH_DEFINITIONS],
  allowedInsideFunctions: Object.fromEntries(
    FULL_TEXT_SEARCH_DEFINITIONS.map((name) => [name, ['score']])
  ),
};

/** `EVAL [column1 =] value1[, ..., [columnN =] valueN]` */
export const evalSpec: CommandSpec = [
  repeat(
    named(
      slot('expression', {
        functions: Location.EVAL,
        // A value of any type, a condition among them.
        prefers: ['any'],
        computed: true,
        subqueries: true,
        ignoredFunctions: FUNCTIONS_TO_IGNORE,
      })
    )
  ),
];
