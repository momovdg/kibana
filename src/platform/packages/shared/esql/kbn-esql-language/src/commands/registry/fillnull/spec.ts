/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { ESQLVariableType } from '@kbn/esql-types';
import { keyword, listOf, slot, type CommandSpec } from '../../spec/types';

/** `FILLNULL value ON field1[, ..., fieldN]` */
export const fillnullSpec: CommandSpec = [
  slot('constant', {
    suggestedValues: ['DEFAULT', 'NULL', 'true', 'false'],
    placeholders: ['value', 'number'],
    control: ESQLVariableType.VALUES,
  }),
  keyword('ON'),
  listOf(slot('column'), { unique: true, wildcard: true }),
];
