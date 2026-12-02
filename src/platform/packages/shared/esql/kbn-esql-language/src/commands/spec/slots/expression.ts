/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { isColumn } from '@elastic/esql';
import { ESQLVariableType } from '@kbn/esql-types';
import { suggestForExpression } from '../../definitions/utils/autocomplete/expressions';
import type { OfferContext, SlotOffer } from '../offer';
import type { ExpectedSlot } from '../reading';
import type { ExpressionSlot } from '../types';
import { formatExpressionItem } from './expression_format';
import { getFunctionsToIgnore, hasAggregation } from './expression_functions';
import { findExpressionRoot } from './expression_root';
import { scopeOf } from './expression_scope';

const unquoted = (name: string): string => name.replace(/`/g, '');

/**
 * What starts or continues an expression, from the code the commands share for expressions.
 * Once it is whole, and of the type the slot asks for, what the spec has after it can come.
 */
export const offerExpression = async (
  slot: ExpressionSlot,
  { start, listed, precededBy, then, afterWord }: ExpectedSlot,
  context: OfferContext
): Promise<SlotOffer> => {
  const { functions, type, subqueries, unique, columns, computed, aggregates } = slot;
  const { query, command, cursorPosition, cursor } = context;

  const scope = scopeOf(slot, context);

  if (!scope.callbacks?.getByType) {
    return { items: [] };
  }

  // Where no column can be read, none is offered, whatever the editor knows of.
  const callbacks =
    columns === false ? { ...scope.callbacks, getByType: async () => [] } : scope.callbacks;

  // The word being typed is a part of the expression, though it is not read as written yet.
  const root = findExpressionRoot(command, start ?? cursor.word?.start);
  // Inside an aggregation over a time series, the functions that aggregate over time too.
  const overTimeSeries =
    scope.context?.isTimeseriesSource && cursor.openBrackets > 0 && aggregates?.overTimeSeries;
  const { suggestions, computed: found } = await suggestForExpression({
    query,
    expressionRoot: root,
    command,
    cursorPosition,
    location: overTimeSeries && hasAggregation(root) ? overTimeSeries : functions,
    context: scope.context,
    callbacks,
    options: {
      preferredExpressionType: type,
      allowSubquery: subqueries,
      // A column that is written on its own is one of the expressions written.
      ignoredColumnsForEmptyExpression: unique ? listed.map(unquoted) : undefined,
      getFunctionsToIgnore: getFunctionsToIgnore(slot, root),
      // An aggregation is a call to a function at its top: columns come inside the call.
      ...(aggregates && { suggestFields: false, controlType: ESQLVariableType.FUNCTIONS }),
    },
  });
  const { expressionType, isComplete, insideFunction } = found;
  const hasItsType = !type || type === 'any' || expressionType === type;
  // Where a value is computed, a column on its own is whole only once it is given a name.
  const computesNothing = computed === true && precededBy !== '=' && root && isColumn(root);
  const isWhole = isComplete && !insideFunction && hasItsType && !computesNothing;

  return {
    items: suggestions.map((item) => formatExpressionItem(item, cursor)),
    ...(isWhole && { then, afterWord }),
  };
};
