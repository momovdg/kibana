/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { choice, keyword, named, optional, repeat, slot, type CommandSpec } from '../../spec/types';
import { Location } from '../types';

const aggregation = slot('expression', {
  functions: Location.STATS,
  computed: true,
  aggregates: { overTimeSeries: Location.STATS_TIMESERIES },
});

const filter = slot('expression', {
  functions: Location.STATS_WHERE,
  type: 'boolean',
  subqueries: true,
});

const grouping = slot('expression', { functions: Location.STATS_BY, unique: true });

const groupings = [keyword('BY'), repeat(named(grouping))] as const;

/**
 * `STATS [column1 =] expression1 [WHERE boolean_expression1][, ...]
 *   [BY [grouping_column1 =] grouping_expression1[, ...]]`
 *
 * It has aggregations, or groupings, or both: not nothing.
 */
export const statsSpec: CommandSpec = [
  choice(
    [repeat(named(aggregation), optional(keyword('WHERE'), filter)), optional(...groupings)],
    groupings
  ),
];
