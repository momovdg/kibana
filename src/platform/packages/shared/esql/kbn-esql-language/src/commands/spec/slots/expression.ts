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
import {
  getDateHistogramCompletionItem,
  getTimeseriesDateHistogramCompletionItem,
} from '../../registry/complete_items';
import type { ICommandContext, ISuggestionItem } from '../../registry/types';
import { unquoted } from '../names';
import type { OfferContext, SlotOffer } from '../offer';
import type { ExpectedSlot } from '../reading';
import type { ExpressionSlot } from '../types';
import { formatExpressionItem } from './expression_format';
import { functionsAt, getFunctionsToIgnore, isInCall } from './expression_functions';
import { findExpressionRoot } from './expression_root';
import { scopeOf } from './expression_scope';

/** A ready-made date histogram: the one for a time series where the source is one. */
const buildDateHistogram = (context: ICommandContext | undefined): ISuggestionItem =>
  (context?.isTimeseriesSource
    ? getTimeseriesDateHistogramCompletionItem
    : getDateHistogramCompletionItem)(context?.histogramBarTarget ?? 0);

/**
 * What starts or continues an expression, from the code the commands share for expressions.
 * Once it is whole, and of the type the slot asks for, what the spec has after it can come.
 */
export const offerExpression = async (
  slot: ExpressionSlot,
  { start, listed, referred, isNamed, then, afterWord }: ExpectedSlot,
  context: OfferContext
): Promise<SlotOffer> => {
  const { type, subqueries, unique, columns, computed, aggregates, dateHistogram } = slot;
  const { query, command, cursorPosition, cursor } = context;
  const scope = await scopeOf(slot, referred, context);

  if (!scope.callbacks?.getByType) {
    return { items: [] };
  }

  // An aggregation is the call of a function at its top: what it reads comes inside the call.
  const isTopOfAggregation = aggregates !== undefined && !isInCall(cursor.open);
  // Where no column can be read, none is offered, whatever the editor knows of.
  const callbacks =
    columns === false || isTopOfAggregation
      ? { ...scope.callbacks, getByType: async () => [] }
      : scope.callbacks;
  // The word being typed is a part of the expression, though it is not read as written yet.
  const root = findExpressionRoot(command, start ?? cursor.word?.start);
  const { suggestions, computed: found } = await suggestForExpression({
    query,
    expressionRoot: root,
    command,
    cursorPosition,
    location: functionsAt(slot, cursor.open, scope.context?.isTimeseriesSource),
    context: scope.context,
    callbacks,
    options: {
      preferredExpressionType: type,
      allowSubquery: subqueries,
      // A column that is written on its own is one of the expressions written.
      ignoredColumnsForEmptyExpression: unique ? listed.map(unquoted) : undefined,
      getFunctionsToIgnore: getFunctionsToIgnore(slot, cursor.open),
      ...(aggregates && { suggestFields: false, controlType: ESQLVariableType.FUNCTIONS }),
    },
  });
  const { expressionType, isComplete, insideFunction } = found;
  const hasItsType = !type || type === 'any' || expressionType === type;
  // Where a value is computed, a column on its own is whole only once it is given a name.
  const computesNothing = computed && !isNamed && root && isColumn(root);
  // A column that the query shares with what it is joined with is a whole condition.
  const isShared = root !== undefined && isColumn(root) && scope.shared?.has(root.name) === true;
  const isWhole = !insideFunction && ((isComplete && hasItsType && !computesNothing) || isShared);
  // Nothing of it is written before the cursor, or the word being typed there.
  const isStarting = start === undefined;

  return {
    items: [
      ...suggestions.map((item) =>
        formatExpressionItem(item, cursor, { controlsAreFunctions: isTopOfAggregation })
      ),
      ...(dateHistogram && isStarting ? [buildDateHistogram(scope.context)] : []),
    ],
    ...(isWhole && { then, afterWord }),
  };
};
