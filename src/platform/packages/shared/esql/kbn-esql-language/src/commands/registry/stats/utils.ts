/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import type {
  ESQLAstAllCommands,
  ESQLAstItem,
  ESQLCommand,
  ESQLCommandOption,
  ESQLFunction,
} from '@elastic/esql/types';
import {
  isFunctionExpression,
  isFieldExpression,
  isWhereExpression,
  isParamLiteral,
  isOptionNode,
  isLiteral,
  isAssignment,
  isColumn,
  Walker,
} from '@elastic/esql';
import type { ESQLColumnData, ESQLUserDefinedColumn, UnmappedFieldsStrategy } from '../types';
import { getExpressionType } from '../../definitions/utils/expressions';
import { getFunctionDefinition } from '../../definitions/utils/functions';
import { FunctionDefinitionTypes } from '../../definitions/types';
import { getColumnName } from '../../definitions/utils/columns';

function isAggregation(arg: ESQLAstItem): arg is ESQLFunction {
  return (
    isFunctionExpression(arg) &&
    getFunctionDefinition(arg.name)?.type === FunctionDefinitionTypes.AGG
  );
}

function isNotAnAggregation(arg: ESQLAstItem): arg is ESQLFunction {
  return (
    isFunctionExpression(arg) &&
    getFunctionDefinition(arg.name)?.type !== FunctionDefinitionTypes.AGG
  );
}

const isFunctionOperatorParam = (fn: ESQLFunction): boolean =>
  !!fn.operator && isParamLiteral(fn.operator);

export function checkAggExistence(arg: ESQLFunction): boolean {
  if (isWhereExpression(arg)) {
    return checkAggExistence(arg.args[0] as ESQLFunction);
  }

  if (isFieldExpression(arg)) {
    const agg = arg.args[1];
    const firstFunction = Walker.match(agg, { type: 'function' });

    if (!firstFunction) {
      return false;
    }

    return checkAggExistence(firstFunction as ESQLFunction);
  }

  // TODO the grouping function check may not
  // hold true for all future cases
  if (isAggregation(arg) || isFunctionOperatorParam(arg)) {
    return true;
  }

  if (isNotAnAggregation(arg)) {
    return (arg as ESQLFunction).args.filter(isFunctionExpression).some(checkAggExistence);
  }

  return false;
}

// now check that:
// * the agg function is at root level
// * or if it's a operators function, then all operands are agg functions or literals
// * or if it's a eval function then all arguments are agg functions or literals
// * or if a named param is used
export function checkFunctionContent(arg: ESQLFunction) {
  // TODO the grouping function check may not
  // hold true for all future cases
  if (isAggregation(arg) || isFunctionOperatorParam(arg)) {
    return true;
  }
  return (arg as ESQLFunction).args.every((subArg): boolean => {
    // Differentiate between array and non-array arguments
    if (Array.isArray(subArg)) {
      return subArg.every((item) => checkFunctionContent(item as ESQLFunction));
    }
    return (
      isLiteral(subArg) ||
      isAggregation(subArg) ||
      (isNotAnAggregation(subArg) ? checkFunctionContent(subArg) : false)
    );
  });
}

type StatsCommand = ESQLCommand<'stats'> | ESQLCommand<'inline stats'>;

export const isStatsCommand = (command: ESQLAstAllCommands): command is StatsCommand =>
  command.type === 'command' && (command.name === 'stats' || command.name === 'inline stats');

export const isByOption = (arg: ESQLAstItem): arg is ESQLCommandOption =>
  !Array.isArray(arg) && isOptionNode(arg) && arg.name === 'by';

/**
 * Returns the columns defined in the BY clause, keyed by name with the rightmost
 * definition winning (as Elasticsearch does when a name is reused).
 * Given | STATS count = COUNT() BY addr = address
 * returns { addr, { type: 'keyword' ... } }
 * A bare expression grouping (e.g. BUCKET(@timestamp, 1 d)) defines an implicitly-named column;
 * `query` is required to recover its source text, which is the name aggregations reference.
 */
export const getColumnsDefinedInByClause = (
  command: Pick<ESQLCommand, 'args'>,
  inputColumns: Map<string, ESQLColumnData>,
  query?: string,
  unmappedFieldsStrategy?: UnmappedFieldsStrategy
): Map<string, ESQLUserDefinedColumn> => {
  const typeOf = (thing: ESQLAstItem) =>
    getExpressionType(thing, inputColumns, unmappedFieldsStrategy);

  const assignments = new Map<string, ESQLUserDefinedColumn>();

  for (const arg of command.args) {
    if (!isByOption(arg)) {
      continue;
    }

    for (const grouping of arg.args) {
      // `name = expression` defines a new column, typed from the input columns.
      if (isAssignment(grouping) && isColumn(grouping.args[0])) {
        const target = grouping.args[0];
        const name = getColumnName(target);
        assignments.set(name, {
          name,
          type: typeOf(grouping.args[1]),
          location: target.location,
          userDefined: true,
        });
        continue;
      }

      // A bare column grouping references an input field already in scope, unless it reuses an
      // assigned name — then it shadows that assignment with the input column it points to.
      if (isColumn(grouping)) {
        const name = getColumnName(grouping);
        if (assignments.has(name)) {
          assignments.set(name, {
            name,
            type: typeOf(grouping),
            location: grouping.location,
            userDefined: true,
          });
        }
        continue;
      }

      // A bare expression grouping (e.g. `BUCKET(@timestamp, 1 d)`) defines an implicitly-named
      // column whose name is its source text; aggregations reference it via a backtick identifier.
      if (query !== undefined && !Array.isArray(grouping) && !isOptionNode(grouping)) {
        const name = query.substring(grouping.location.min, grouping.location.max + 1);
        assignments.set(name, {
          name,
          type: typeOf(grouping),
          location: grouping.location,
          userDefined: true,
        });
      }
    }
  }

  return assignments;
};
