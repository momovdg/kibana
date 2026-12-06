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
import type { ISuggestionItem } from '../../registry/types';
import { unquoted } from '../references';
import type { OfferContext, SlotOffer } from '../offer';
import type { ExpectedSlot } from '../reading';
import type { ExpressionSlot } from '../types';
import { withControls, withoutControls } from './controls';
import { formatExpressionItem } from './expression_format';
import { functionsAt, getFunctionsToIgnore, isInCall } from './expression_functions';
import { findExpressionRoot } from './expression_root';
import { scopeOf } from './expression_scope';
import { buildTextToFill, buildVectorToFill } from './fill';

// The number of bars a histogram aims for, where the editor says none.
const BARS = 50;

/**
 * A ready-made date histogram: the one for a time series where the source is one. It aims
 * for the number of bars the user prefers, which the editor is asked for here.
 */
const buildDateHistogram = async ({
  context,
  callbacks,
}: OfferContext): Promise<ISuggestionItem> => {
  const preferred = (await callbacks?.resources?.getPreferences?.())?.histogramBarTarget;
  const bars = preferred || context?.histogramBarTarget || BARS;

  return (
    context?.isTimeseriesSource
      ? getTimeseriesDateHistogramCompletionItem
      : getDateHistogramCompletionItem
  )(bars);
};

/**
 * What starts or continues an expression, from the code the commands share for expressions.
 * Once it is whole, and of the type the slot asks for, what the spec has after it can come.
 */
export const offerExpression = async (
  slot: ExpressionSlot,
  { start, isNamed, then, afterWord }: ExpectedSlot,
  asked: OfferContext
): Promise<SlotOffer> => {
  // Only a slot that says so takes a control, whatever the editor knows of them.
  const context = slot.control ? withControls(asked) : withoutControls(asked);
  const { type, subqueries, unique, columns, computed, aggregates, dateHistogram } = slot;
  const { prefers, control, textToFill, vectorToFill, single } = slot;
  const { query, command, cursorPosition, cursor } = context;
  const scope = await scopeOf(slot, context);
  // A column that is written on its own is one of the expressions written, wherever it is in
  // the command: where each is listed once, it is not offered again.
  const listed = unique
    ? context.references
        .writtenFor(slot)
        .filter(({ name }) => name === undefined)
        .map(({ expression }) => unquoted(expression))
    : undefined;

  if (!scope.callbacks?.getByType) {
    return { items: [] };
  }

  // An aggregation is the call of a function at its top: as a value that is written out or
  // computed, it reads a column only inside a call.
  const isAtTop = !isInCall(cursor.open);
  const isTopOfAggregation = aggregates !== undefined && isAtTop;
  const readsNoColumn =
    columns === false || ((columns === 'insideCalls' || aggregates !== undefined) && isAtTop);
  // Where no column can be read, none is offered, whatever the editor knows of.
  const callbacks = readsNoColumn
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
      preferredExpressionType: prefers ? [...prefers] : type,
      allowSubquery: subqueries,
      ignoredColumnsForEmptyExpression: listed,
      getFunctionsToIgnore: getFunctionsToIgnore(slot, cursor.open),
      ...(control && control !== true && { controlType: control }),
      ...(aggregates && { controlType: ESQLVariableType.FUNCTIONS }),
    },
  });
  const { expressionType, isComplete, insideFunction } = found;
  const hasItsType = !type || expressionType === type;
  // Where a value is computed, a column on its own is whole only once it is given a name.
  const computesNothing = computed && !isNamed && root && isColumn(root);
  // A column that the query shares with what it is joined with is a whole condition.
  const isShared = root !== undefined && isColumn(root) && scope.shared?.has(root.name) === true;
  const isWhole = !insideFunction && ((isComplete && hasItsType && !computesNothing) || isShared);
  // Nothing of it is written before the cursor, or the word being typed there.
  const isStarting = start === undefined;

  const histogram = dateHistogram && isStarting ? [await buildDateHistogram(context)] : [];

  // One value takes no operator after it; inside its brackets, what is written is not it.
  const takesNoOperator = single && cursor.open.length === 0;

  return {
    items: [
      ...suggestions
        .filter(({ kind }) => !takesNoOperator || kind !== 'Operator')
        .map((item) =>
          formatExpressionItem(item, cursor, { controlsAreFunctions: isTopOfAggregation })
        ),
      ...histogram,
      // A text to fill in is offered where nothing is typed: it takes the place of nothing.
      ...(textToFill && isStarting && !cursor.word
        ? [buildTextToFill(textToFill, cursor.position)]
        : []),
      ...(vectorToFill && isStarting && !cursor.word
        ? [buildVectorToFill(vectorToFill, cursor.position)]
        : []),
    ],
    // Whether the word being typed is all of it is for the editor to tell: it knows the columns.
    ...(isWhole && { then, afterWord, afterWordIfColumn: true }),
  };
};
