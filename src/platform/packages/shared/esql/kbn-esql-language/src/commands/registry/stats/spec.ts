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

const grouping = slot('expression', {
  functions: Location.STATS_BY,
  unique: true,
  dateHistogram: true,
  control: true,
});

// The groupings are worked out first: an aggregation and its filter read the names they
// define, though these are written after them.
const aggregation = slot('expression', {
  functions: Location.STATS,
  aggregates: { overTimeSeries: Location.STATS_TIMESERIES },
  reads: grouping,
  control: true,
});

const filter = slot('expression', {
  functions: Location.STATS_WHERE,
  type: 'boolean',
  subqueries: true,
  reads: grouping,
  control: true,
});

/** `[column =] expression [WHERE boolean_expression]`, one or more. */
export const aggregations = repeat(named(aggregation), optional(keyword('WHERE'), filter));

/** `BY [grouping_column =] grouping_expression`, one or more. */
export const groupings = [keyword('BY'), repeat(named(grouping))] as const;

/**
 * `STATS [column1 =] expression1 [WHERE boolean_expression1][, ...]
 *   [BY [grouping_column1 =] grouping_expression1[, ...]]`
 *
 * It has aggregations, or groupings, or both: not nothing.
 */
export const statsSpec: CommandSpec = [choice([aggregations, optional(...groupings)], groupings)];
