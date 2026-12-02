/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { Parser } from '@elastic/esql';
import type { ESQLSingleAstItem } from '@elastic/esql/types';
import { FunctionDefinitionTypes } from '../../definitions/types';
import type { FunctionParameterContext } from '../../definitions/utils/autocomplete/expressions/types';
import { getFunctionDefinition } from '../../definitions/utils/functions';
import { Location } from '../../registry/types';
import { slot } from '../types';
import { getFunctionsToIgnore, hasAggregation } from './expression_functions';

/** The first thing written after the name of the last command of a query. */
const rootOf = (query: string): ESQLSingleAstItem => {
  const { commands } = Parser.parse(query).root;

  return commands[commands.length - 1].args[0] as ESQLSingleAstItem;
};

/** A parameter of a function, as the code the commands share for expressions describes it. */
const parameterOf = (name: string, hint?: { kind: string }): FunctionParameterContext =>
  ({
    functionDefinition: getFunctionDefinition(name),
    paramDefinitions: [{ name: 'field', type: 'double', ...(hint && { hint }) }],
  }) as FunctionParameterContext;

const plain = slot('expression', { functions: Location.STATS_BY });
const aggregation = slot('expression', { functions: Location.STATS, aggregates: {} });
const typeOf = (name: string) => getFunctionDefinition(name)?.type;

describe('the functions an expression does not offer', () => {
  it('are those the slot leaves out, at the top of the expression and inside a function', () => {
    const ignoredFunctions = { names: ['match'] };
    const withIgnored = slot('expression', { functions: Location.EVAL, ignoredFunctions });
    const ignore = getFunctionsToIgnore(withIgnored, undefined);

    expect(ignore?.()).toBe(ignoredFunctions);
    expect(ignore?.(parameterOf('round'))?.names).toEqual(['match']);
  });

  it('are none at the top of an expression that leaves none out', () => {
    expect(getFunctionsToIgnore(aggregation, rootOf('FROM a | STATS avg(b)'))?.()).toBeUndefined();
  });

  it('are the grouping functions inside a grouping function, in any expression', () => {
    const names = getFunctionsToIgnore(plain, undefined)?.(parameterOf('bucket'))?.names ?? [];

    expect(names).toContain('bucket');
    expect(names.every((name) => typeOf(name) === FunctionDefinitionTypes.GROUPING)).toBe(true);
    expect(getFunctionsToIgnore(plain, undefined)?.(parameterOf('round'))?.names).toEqual([]);
  });

  describe('where the expression aggregates', () => {
    const root = rootOf('FROM a | STATS round(avg(b))');
    const ignore = getFunctionsToIgnore(aggregation, root);

    it('are the functions it already calls, and every aggregation once it has one', () => {
      const names = ignore?.(parameterOf('round'))?.names ?? [];

      expect(names).toEqual(expect.arrayContaining(['round', 'avg', 'max', 'count']));
      expect(names.some((name) => typeOf(name) === FunctionDefinitionTypes.TIME_SERIES_AGG)).toBe(
        false
      );
    });

    it('are not the aggregations where the parameter asks for one', () => {
      const names = ignore?.(parameterOf('round', { kind: 'aggregation' }))?.names ?? [];

      expect(names).toContain('avg');
      expect(names).not.toContain('max');
    });

    it('says whether an aggregation is called in it', () => {
      expect(hasAggregation(root)).toBe(true);
      expect(hasAggregation(rootOf('FROM a | STATS round(b)'))).toBe(false);
      expect(hasAggregation(undefined)).toBe(false);
    });
  });
});
