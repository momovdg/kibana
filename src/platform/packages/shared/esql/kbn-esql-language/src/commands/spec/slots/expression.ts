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
import { columnExists } from '../../definitions/utils/autocomplete/helpers';
import {
  getDateHistogramCompletionItem,
  getTimeseriesDateHistogramCompletionItem,
} from '../../registry/complete_items';
import type { ICommandContext, ISuggestionItem } from '../../registry/types';
import type { OfferContext, SlotOffer } from '../offer';
import type { ExpectedSlot } from '../reading';
import type { ExpressionSlot } from '../types';
import { formatExpressionItem } from './expression_format';
import { getFunctionsToIgnore, hasAggregation } from './expression_functions';
import { findExpressionRoot } from './expression_root';
import { scopeOf } from './expression_scope';

const unquoted = (name: string): string => name.replace(/`/g, '');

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
  { start, listed, precededBy, then, afterWord }: ExpectedSlot,
  context: OfferContext
): Promise<SlotOffer> => {
  const { functions, type, subqueries, unique, columns, computed, aggregates, dateHistogram } =
    slot;
  const { query, command, cursorPosition, cursor } = context;

  const scope = scopeOf(slot, context);

  if (!scope.callbacks?.getByType) {
    return { items: [] };
  }

  // Where no column can be read, none is offered, whatever the editor knows of: where nothing
  // comes before the command, and at the top of an aggregation, outside the call to a function.
  const readsColumns = columns !== false && !(aggregates && cursor.openBrackets === 0);
  const callbacks = readsColumns
    ? scope.callbacks
    : { ...scope.callbacks, getByType: async () => [] };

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
  const { expressionType, isComplete, insideFunction, position } = found;
  const hasItsType = !type || type === 'any' || expressionType === type;
  // Where a value is computed, a column on its own is whole only once it is given a name.
  const computesNothing = computed === true && precededBy !== '=' && root && isColumn(root);
  const isWhole = isComplete && !insideFunction && hasItsType && !computesNothing;

  // Nothing of it is written yet, or only a word that is no column.
  const isUnknownWord =
    root && isColumn(root) && !columnExists(root.parts.join('.'), scope.context);
  const isStarting =
    !insideFunction && (isUnknownWord || (!root && position === 'empty_expression'));
  // At the top of an aggregation a control stands for a function: its bracket comes against it.
  const isFunctionControl = ({ text }: ISuggestionItem): boolean =>
    aggregates !== undefined && cursor.openBrackets === 0 && text.startsWith('??');

  return {
    items: [
      ...suggestions.map((item) =>
        isFunctionControl(item) ? item : formatExpressionItem(item, cursor)
      ),
      ...(dateHistogram && isStarting ? [buildDateHistogram(scope.context)] : []),
    ],
    ...(isWhole && { then, afterWord }),
  };
};
