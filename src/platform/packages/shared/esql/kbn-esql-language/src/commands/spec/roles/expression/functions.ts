/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { FunctionDefinitionTypes } from '../../../definitions/types';
import type { ExpressionContextOptions } from '../../../definitions/utils/autocomplete/expressions/types';
import { getAllFunctions, getFunctionDefinition } from '../../../definitions/utils/functions';
import type { Location } from '../../../registry/types';
import type { Cursor } from '../../read/cursor';
import type { ExpressionSlot } from '../../types';

const { AGG, GROUPING, TIME_SERIES_AGG } = FunctionDefinitionTypes;

type Open = Cursor['open'];

/** Whether the cursor is in the call of a function of a type, at any depth. */
const isInside = (type: FunctionDefinitionTypes, open: Open): boolean =>
  open.some((name) => name !== undefined && getFunctionDefinition(name)?.type === type);

/** Whether the cursor is in the call of a function: not at the top of the expression. */
export const isInCall = (open: Open): boolean => open.some((name) => name !== undefined);

const namesOf = (type: FunctionDefinitionTypes): string[] =>
  getAllFunctions({ type }).map(({ name }) => name);

/**
 * The aggregations that cannot come where the cursor is: an aggregation takes none inside it,
 * and one over time takes none of either kind.
 *
 * Not yet checked against Elasticsearch: this is narrower than what the editor did before,
 * which offered no aggregation once one was written anywhere in the item, and no function
 * that the item already called. Where Elasticsearch rejects what this allows, the old, wider
 * rule is right and comes back. What to try, with what is expected:
 * - valid: `STATS ROUND(AVG(a)) + ROUND(MAX(b))`, `STATS AVG(a), AVG(b)`,
 *   `STATS x = AVG(a) + AVG(a)`;
 * - an error: `STATS AVG(MAX(a))`, `STATS AVG(ROUND(MAX(a)))`;
 * - over a time series: `TS x | STATS AVG(RATE(c))` is valid, `STATS RATE(AVG(c))` and
 *   `STATS AVG(RATE(RATE(c)))` are errors.
 */
const nestedAggregations = (open: Open): FunctionDefinitionTypes[] => {
  if (isInside(TIME_SERIES_AGG, open)) {
    return [AGG, TIME_SERIES_AGG];
  }

  return isInside(AGG, open) ? [AGG] : [];
};

/**
 * The functions that are not offered in an expression, for the code the commands share for
 * expressions: it asks at the top of the expression, and for each parameter of a function.
 *
 * The functions the slot leaves out, always. Inside a function: a grouping function takes no
 * grouping function; and where the expression aggregates, an aggregation takes no aggregation
 * inside it, unless the parameter asks for one.
 */
export const getFunctionsToIgnore =
  (
    { ignoredFunctions, aggregates }: ExpressionSlot,
    open: Open
  ): ExpressionContextOptions['getFunctionsToIgnore'] =>
  (parameter) => {
    if (!parameter) {
      return ignoredFunctions;
    }

    const takesAggregation = parameter.paramDefinitions.some(
      ({ hint }) => hint?.kind === 'aggregation'
    );
    const nested = aggregates && !takesAggregation ? nestedAggregations(open) : [];

    return {
      ...ignoredFunctions,
      names: [
        ...(ignoredFunctions?.names ?? []),
        ...(parameter.functionDefinition?.type === GROUPING ? namesOf(GROUPING) : []),
        ...nested.flatMap(namesOf),
      ],
    };
  };

/**
 * Which functions an expression takes where the cursor is: those of the slot, or inside an
 * aggregation over a time series, the ones that aggregate over time too.
 */
export const functionsAt = (
  { functions, aggregates }: ExpressionSlot,
  open: Open,
  isTimeSeries: boolean | undefined
): Location =>
  isTimeSeries && aggregates?.overTimeSeries && isInside(AGG, open)
    ? aggregates.overTimeSeries
    : functions;
