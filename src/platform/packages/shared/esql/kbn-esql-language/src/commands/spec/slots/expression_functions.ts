/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { isFunctionExpression } from '@elastic/esql';
import type { ESQLAstItem, ESQLSingleAstItem } from '@elastic/esql/types';
import { FunctionDefinitionTypes } from '../../definitions/types';
import type { ExpressionContextOptions } from '../../definitions/utils/autocomplete/expressions/types';
import { getAllFunctions, getFunctionDefinition } from '../../definitions/utils/functions';
import type { ExpressionSlot } from '../types';

const { AGG, GROUPING, TIME_SERIES_AGG } = FunctionDefinitionTypes;

/** The names of the functions called in a part of the tree, at any depth. */
const functionsIn = (item: ESQLAstItem | undefined): string[] => {
  if (!item) {
    return [];
  }
  if (Array.isArray(item)) {
    return item.flatMap(functionsIn);
  }

  return [
    ...(isFunctionExpression(item) ? [item.name] : []),
    ...('args' in item ? functionsIn(item.args) : []),
  ];
};

const isOfType = (type: FunctionDefinitionTypes) => (name: string) =>
  getFunctionDefinition(name)?.type === type;

/** Whether an aggregating function is called in an expression. */
export const hasAggregation = (root: ESQLSingleAstItem | undefined): boolean =>
  functionsIn(root).some(isOfType(AGG));

const namesOf = (type: FunctionDefinitionTypes): string[] =>
  getAllFunctions({ type }).map(({ name }) => name);

/**
 * The functions that are not offered in an expression, for the code the commands share for
 * expressions: it asks at the top of the expression, and for each parameter of a function.
 *
 * The functions the slot leaves out, always. Inside a function: a grouping function takes no
 * grouping function. And where the expression aggregates, no function is called twice and no
 * aggregation is nested in another, unless the parameter asks for one.
 */
export const getFunctionsToIgnore =
  (
    { ignoredFunctions, aggregates }: ExpressionSlot,
    root: ESQLSingleAstItem | undefined
  ): ExpressionContextOptions['getFunctionsToIgnore'] =>
  (parameter) => {
    if (!parameter) {
      return ignoredFunctions;
    }

    const written = aggregates ? functionsIn(root) : [];
    const takesAggregation = parameter.paramDefinitions.some(
      ({ hint }) => hint?.kind === 'aggregation'
    );
    const nested = takesAggregation
      ? []
      : [AGG, TIME_SERIES_AGG].filter((type) => written.some(isOfType(type)));

    return {
      ...ignoredFunctions,
      names: [
        ...(ignoredFunctions?.names ?? []),
        ...(parameter.functionDefinition?.type === GROUPING ? namesOf(GROUPING) : []),
        ...written,
        ...nested.flatMap(namesOf),
      ],
    };
  };
