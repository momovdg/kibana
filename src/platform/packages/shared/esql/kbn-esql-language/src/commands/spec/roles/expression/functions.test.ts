/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { FunctionDefinitionTypes } from '../../../definitions/types';
import type { FunctionParameterContext } from '../../../definitions/utils/autocomplete/expressions/types';
import { getFunctionDefinition } from '../../../definitions/utils/functions';
import { Location } from '../../../registry/types';
import { slot } from '../../types';
import { functionsAt, getFunctionsToIgnore, isInCall } from './functions';

/** A parameter of a function, as the code the commands share for expressions describes it. */
const parameterOf = (name: string, hint?: { kind: string }): FunctionParameterContext =>
  ({
    functionDefinition: getFunctionDefinition(name),
    paramDefinitions: [{ name: 'field', type: 'double', ...(hint && { hint }) }],
  }) as FunctionParameterContext;

const plain = slot('expression', { functions: Location.STATS_BY });
const aggregation = slot('expression', {
  functions: Location.STATS,
  aggregates: { overTimeSeries: Location.STATS_TIMESERIES },
});
const typeOf = (name: string) => getFunctionDefinition(name)?.type;
const { AGG, GROUPING, TIME_SERIES_AGG } = FunctionDefinitionTypes;

describe('the functions an expression does not offer', () => {
  it('are those the slot leaves out, at the top of the expression and inside a function', () => {
    const ignoredFunctions = { names: ['match'] };
    const withIgnored = slot('expression', { functions: Location.EVAL, ignoredFunctions });
    const ignore = getFunctionsToIgnore(withIgnored, ['round']);

    expect(ignore?.()).toBe(ignoredFunctions);
    expect(ignore?.(parameterOf('round'))?.names).toEqual(['match']);
  });

  it('are none at the top of an expression that leaves none out', () => {
    expect(getFunctionsToIgnore(aggregation, [])?.()).toBeUndefined();
  });

  it('are the grouping functions inside a grouping function, in any expression', () => {
    const names = getFunctionsToIgnore(plain, ['bucket'])?.(parameterOf('bucket'))?.names ?? [];

    expect(names).toContain('bucket');
    expect(names.every((name) => typeOf(name) === GROUPING)).toBe(true);
    expect(getFunctionsToIgnore(plain, ['round'])?.(parameterOf('round'))?.names).toEqual([]);
  });

  describe('where the expression aggregates', () => {
    const namesAt = (open: Array<string | undefined>, hint?: { kind: string }) =>
      getFunctionsToIgnore(aggregation, open)?.(parameterOf(open[open.length - 1] ?? '', hint))
        ?.names ?? [];

    it('are the aggregations inside an aggregation, at any depth', () => {
      expect(namesAt(['avg'])).toEqual(expect.arrayContaining(['avg', 'max', 'count']));
      expect(namesAt(['avg', 'round'])).toContain('max');
      expect(namesAt(['avg', undefined, 'round'])).toContain('max');
    });

    it('are not the aggregations beside one: only inside it', () => {
      // STATS ROUND(AVG(x)) + ROUND(▮
      expect(namesAt(['round'])).toEqual([]);
    });

    it('are not the functions the expression already calls', () => {
      expect(namesAt(['avg', 'round'])).not.toContain('round');
    });

    it('are not the ones that aggregate over time inside an aggregation, but are inside one of them', () => {
      const [overTime] = [...new Set(['rate', 'avg_over_time'])].filter(
        (name) => typeOf(name) === TIME_SERIES_AGG
      );

      expect(namesAt(['avg']).some((name) => typeOf(name) === TIME_SERIES_AGG)).toBe(false);
      expect(overTime).toBeDefined();
      expect(namesAt(['avg', overTime]).some((name) => typeOf(name) === TIME_SERIES_AGG)).toBe(
        true
      );
      expect(namesAt(['avg', overTime]).some((name) => typeOf(name) === AGG)).toBe(true);
    });

    it('are not the aggregations where the parameter asks for one', () => {
      expect(namesAt(['avg'], { kind: 'aggregation' })).toEqual([]);
    });
  });
});

describe('where the cursor is in an expression', () => {
  it('is in the call of a function once a bracket of one is open, at any depth', () => {
    expect(isInCall([])).toBe(false);
    expect(isInCall([undefined])).toBe(false);
    expect(isInCall(['avg', undefined])).toBe(true);
  });

  it('takes the functions over a time series only inside an aggregation, where the source is one', () => {
    expect(functionsAt(aggregation, ['avg'], true)).toBe(Location.STATS_TIMESERIES);
    expect(functionsAt(aggregation, ['round'], true)).toBe(Location.STATS);
    expect(functionsAt(aggregation, [], true)).toBe(Location.STATS);
    expect(functionsAt(aggregation, ['avg'], false)).toBe(Location.STATS);
    expect(functionsAt(plain, ['avg'], true)).toBe(Location.STATS_BY);
  });
});
