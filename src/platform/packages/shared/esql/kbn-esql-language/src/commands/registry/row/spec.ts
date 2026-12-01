/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { listOf, slot, type CommandSpec } from '../../spec/types';
import { Location } from '../types';

/** `ROW column1 = value1[, ..., columnN = valueN]` */
export const rowSpec: CommandSpec = [
  listOf(
    slot('expression', {
      functions: Location.ROW,
      named: true,
      type: 'any',
      columns: false,
      operators: false,
    })
  ),
];
