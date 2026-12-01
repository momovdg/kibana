/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { isColumn } from '@elastic/esql';
import { suggestForExpression } from '../../definitions/utils/autocomplete/expressions';
import type { OfferContext, SlotOffer } from '../offer';
import type { ExpectedSlot } from '../reading';
import type { ExpressionSlot } from '../types';
import { formatExpressionItem } from './expression_format';
import { findExpressionRoot } from './expression_root';

const unquoted = (name: string): string => name.replace(/`/g, '');

/**
 * What starts or continues an expression, from the code the commands share for expressions.
 * Once it is whole, and of the type the slot asks for, what the spec has after it can come.
 */
export const offerExpression = async (
  { functions, type, subqueries, unique, ignoredFunctions, columns, computed }: ExpressionSlot,
  { start, listed, precededBy, then, afterWord }: ExpectedSlot,
  context: OfferContext
): Promise<SlotOffer> => {
  const { query, command, cursorPosition, cursor } = context;

  if (!context.callbacks?.getByType) {
    return { items: [] };
  }

  // Where no column can be read, none is offered, whatever the editor knows of.
  const callbacks =
    columns === false ? { ...context.callbacks, getByType: async () => [] } : context.callbacks;

  // The word being typed is a part of the expression, though it is not read as written yet.
  const root = findExpressionRoot(command, start ?? cursor.word?.start);
  const { suggestions, computed: found } = await suggestForExpression({
    query,
    expressionRoot: root,
    command,
    cursorPosition,
    location: functions,
    context: context.context,
    callbacks,
    options: {
      preferredExpressionType: type,
      allowSubquery: subqueries,
      // A column that is written on its own is one of the expressions written.
      ignoredColumnsForEmptyExpression: unique ? listed.map(unquoted) : undefined,
      getFunctionsToIgnore: ignoredFunctions && (() => ignoredFunctions),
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
