/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { isColumn, isOptionNode } from '@elastic/esql';
import type { ESQLAstAllCommands, ESQLAstField } from '@elastic/esql/types';
import { SuggestionCategory } from '../../../language/autocomplete/utils/sorting/types';
import { suggestFieldsList } from '../../definitions/utils/autocomplete/fields_list';
import type { ISuggestionItem } from '../../registry/types';
import type { OfferContext } from '../offer';
import type { ExpectedSlot } from '../reading';
import type { ExpressionSlot, Keyword } from '../types';
import { formatExpressionItem, isWrittenWhole } from './expression_format';
import { offerOneExpression, type OfferNext } from './expression_one';

/**
 * The expressions already written: what the command has after the keyword, or all it has
 * where the expressions come first. None where the keyword is not in the command as parsed.
 */
const readWritten = (
  { args }: ESQLAstAllCommands,
  after: Keyword | undefined
): ESQLAstField[] | undefined => {
  if (!after) {
    return args as ESQLAstField[];
  }

  const option = args.find((arg) => isOptionNode(arg) && arg.name === after.toLowerCase());

  return option && isOptionNode(option) ? (option.args as ESQLAstField[]) : undefined;
};

const columnsOf = (expressions: ESQLAstField[]): string[] =>
  expressions.filter(isColumn).map(({ parts }) => parts.join('.'));

/**
 * What starts or continues an expression of a list, and once one is whole, what follows it:
 * the comma, and the end of the command. The code the commands share for expressions
 * decides all of it.
 */
const offerList = (
  { functions, unique, named, type, subqueries, ignoredFunctions }: ExpressionSlot,
  written: ESQLAstField[],
  { query, command, callbacks, context, cursorPosition }: OfferContext
): Promise<ISuggestionItem[]> =>
  suggestFieldsList(query, command, written, functions, callbacks, context, cursorPosition, {
    ignoredColumnsForEmptyExpression: unique ? columnsOf(written) : [],
    // Without a name, a column on its own is a whole item, and no name is proposed.
    allowSingleColumnFields: !named,
    disableNewColumnSuggestion: !named,
    preferredExpressionType: type,
    allowSubquery: subqueries,
    getFunctionsToIgnore: ignoredFunctions && (() => ignoredFunctions),
  });

const isOperator = ({ kind, category }: ISuggestionItem): boolean =>
  kind === 'Operator' || category === SuggestionCategory.OPERATOR;

export const offerExpressions = async (
  slot: ExpressionSlot,
  expected: ExpectedSlot,
  context: OfferContext,
  offerNext: OfferNext
): Promise<ISuggestionItem[]> => {
  const written = readWritten(context.command, expected.after);
  const callbacks =
    slot.columns === false
      ? { ...context.callbacks, getByType: async () => [] }
      : context.callbacks;

  if (!written || !callbacks?.getByType) {
    return [];
  }

  const withCallbacks = { ...context, callbacks };
  const { items, then } = slot.list
    ? { items: await offerList(slot, written, withCallbacks), then: [] }
    : await offerOneExpression(slot, expected, withCallbacks, offerNext);

  const cursor = {
    isInBrackets: context.openBrackets > 0,
    followsWord: !/\s$/.test(context.query.substring(0, context.cursorPosition)),
    followsWritten: isWrittenWhole(context.touching),
  };

  return [
    ...items
      .filter((item) => slot.operators !== false || !isOperator(item))
      .map((item) => formatExpressionItem(item, cursor)),
    ...then,
  ];
};
