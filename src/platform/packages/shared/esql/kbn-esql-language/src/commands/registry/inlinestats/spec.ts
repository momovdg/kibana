/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { optional, type CommandSpec } from '../../spec/types';
import { aggregations, groupings } from '../stats/spec';

/**
 * `INLINE STATS [column1 =] expression1 [WHERE boolean_expression1][, ...]
 *   [BY [grouping_column1 =] grouping_expression1[, ...]]`
 *
 * The parts of STATS, starting with the aggregations.
 */
export const inlineStatsSpec: CommandSpec = [aggregations, optional(...groupings)];
