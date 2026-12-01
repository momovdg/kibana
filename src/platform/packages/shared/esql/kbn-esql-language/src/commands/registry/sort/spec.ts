/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { keyword, optionalOneOf, repeat, slot, type CommandSpec } from '../../spec/types';
import { Location } from '../types';

/** `SORT column1 [ASC/DESC] [NULLS FIRST/NULLS LAST][, ..., columnN ...]` */
export const sortSpec: CommandSpec = [
  repeat(
    slot('expression', { functions: Location.SORT, unique: true }),
    optionalOneOf(keyword('ASC'), keyword('DESC')),
    optionalOneOf(keyword('NULLS FIRST'), keyword('NULLS LAST'))
  ),
];
