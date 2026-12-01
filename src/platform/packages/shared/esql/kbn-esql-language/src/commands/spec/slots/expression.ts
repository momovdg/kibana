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
import { suggestForExpression } from '../../definitions/utils/autocomplete/expressions';
import { suggestFieldsList } from '../../definitions/utils/autocomplete/fields_list';
import { newLineAndPipeCompleteItems } from '../../registry/complete_items';
import type { ISuggestionItem } from '../../registry/types';
import type { OfferContext } from '../offer';
import type { ExpressionSlot, Keyword } from '../types';
import { formatExpressionItem, isWrittenWhole } from './expression_format';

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

/**
 * What starts or continues one expression, from the code the commands share for expressions.
 * Once it is whole, and of the type the slot asks for, the command can end.
 */
const offerOne = async (
  { functions, type, subqueries }: ExpressionSlot,
  [expressionRoot]: ESQLAstField[],
  { query, command, callbacks, context, cursorPosition }: OfferContext
): Promise<ISuggestionItem[]> => {
  const { suggestions, computed } = await suggestForExpression({
    query,
    expressionRoot,
    command,
    cursorPosition,
    location: functions,
    context,
    callbacks,
    options: { preferredExpressionType: type, allowSubquery: subqueries },
  });
  const { expressionType, isComplete, insideFunction } = computed;
  const isWhole = isComplete && !insideFunction && (!type || expressionType === type);

  return isWhole ? [...suggestions, ...newLineAndPipeCompleteItems] : suggestions;
};

const isOperator = ({ kind, category }: ISuggestionItem): boolean =>
  kind === 'Operator' || category === SuggestionCategory.OPERATOR;

export const offerExpressions = async (
  slot: ExpressionSlot,
  after: Keyword | undefined,
  context: OfferContext
): Promise<ISuggestionItem[]> => {
  const written = readWritten(context.command, after);
  const callbacks =
    slot.columns === false
      ? { ...context.callbacks, getByType: async () => [] }
      : context.callbacks;

  if (!written || !callbacks?.getByType) {
    return [];
  }

  const offerAll = slot.list ? offerList : offerOne;
  const items = await offerAll(slot, written, { ...context, callbacks });

  const cursor = {
    isInBrackets: context.openBrackets > 0,
    followsWord: !/\s$/.test(context.query.substring(0, context.cursorPosition)),
    followsWritten: isWrittenWhole(context.touching),
  };

  return items
    .filter((item) => slot.operators !== false || !isOperator(item))
    .map((item) => formatExpressionItem(item, cursor));
};
