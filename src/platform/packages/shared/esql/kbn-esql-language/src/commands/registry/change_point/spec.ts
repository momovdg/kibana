/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { ESQL_NUMBER_TYPES } from '../../definitions/types';
import { keyword, optional, repeat, slot, symbol, type CommandSpec } from '../../spec/types';
import { Location } from '../types';

/**
 * `CHANGE_POINT value [ON key] [AS type_name, pvalue_name] [BY grouping1[, ..., groupingN]]`
 */
export const changePointSpec: CommandSpec = [
  slot('column', { types: ESQL_NUMBER_TYPES }),
  optional(keyword('ON'), slot('column')),
  optional(
    keyword('AS'),
    slot('newName', { suggestedName: 'changePointType' }),
    symbol(','),
    slot('newName', { suggestedName: 'pValue' })
  ),
  optional(
    keyword('BY'),
    repeat(slot('expression', { functions: Location.CHANGE_POINT_BY, unique: true }))
  ),
];
