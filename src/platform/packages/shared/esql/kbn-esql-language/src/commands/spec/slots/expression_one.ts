/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { isColumn } from '@elastic/esql';
import type { ESQLAstAllCommands, ESQLSingleAstItem } from '@elastic/esql/types';
import { suggestForExpression } from '../../definitions/utils/autocomplete/expressions';
import type { ISuggestionItem } from '../../registry/types';
import type { Offer, OfferContext } from '../offer';
import type { Expected, ExpectedSlot } from '../reading';
import type { ExpressionSlot } from '../types';
import { isWrittenWhole } from './expression_format';

/** The offer of something the spec allows, as the code that offers an expression is given it. */
export type OfferNext = (expected: Expected, context: OfferContext) => Offer;

/** What is written at the top of a command. An order, as `a DESC`, is read as what it orders. */
const topLevelOf = ({ args }: ESQLAstAllCommands): ESQLSingleAstItem[] =>
  args.flatMap((arg) => {
    if (Array.isArray(arg)) {
      return [];
    }

    const [ordered] = arg.type === 'order' ? arg.args : [arg];

    return Array.isArray(ordered) ? [] : [ordered as ESQLSingleAstItem];
  });

/** The expression of the command that starts where the slot does: the last one from there on. */
const findRoot = (
  command: ESQLAstAllCommands,
  start: number | undefined
): ESQLSingleAstItem | undefined =>
  start === undefined
    ? undefined
    : topLevelOf(command)
        .filter(({ location }) => location.min >= start)
        .at(-1);

const columnsOf = (command: ESQLAstAllCommands): string[] =>
  topLevelOf(command)
    .filter(isColumn)
    .map(({ parts }) => parts.join('.'));

/**
 * What the spec allows after an expression that is whole. After a space it comes as it is.
 * Right against the expression it starts with a space; and where the expression is one word
 * that is still at the cursor, it is offered with that word, once the word is a column.
 */
const offerThen = async (
  then: Expected[],
  isOneWord: boolean,
  context: OfferContext,
  offerNext: OfferNext
): Promise<ISuggestionItem[]> => {
  const isAfterSpace = /\s$/.test(context.query.substring(0, context.cursorPosition));
  const followsWord = !isAfterSpace && (isOneWord || isWrittenWhole(context.touching));
  const items = (
    await Promise.all(then.map((expected) => offerNext(expected, { ...context, followsWord })))
  ).flat();

  return isOneWord && !isAfterSpace
    ? items.map((item) => ({
        ...item,
        preserveTypedPrefix: true,
        requiresExistingColumnMatch: true,
      }))
    : items;
};

/** What an expression offers, apart from what follows it: the two are not spaced alike. */
export interface ExpressionOffer {
  items: ISuggestionItem[];
  then: ISuggestionItem[];
}

/**
 * What starts or continues one expression, from the code the commands share for expressions.
 * Once it is whole, and of the type the slot asks for, what the spec has after it can come.
 */
export const offerOneExpression = async (
  { functions, type, subqueries, unique }: ExpressionSlot,
  { start, then = [] }: ExpectedSlot,
  context: OfferContext,
  offerNext: OfferNext
): Promise<ExpressionOffer> => {
  const { query, command, callbacks, cursorPosition, typed } = context;
  // What is being typed is a part of the expression, though it is not read as written yet.
  const from = start ?? (typed ? cursorPosition - typed.length : undefined);
  const { suggestions, computed } = await suggestForExpression({
    query,
    expressionRoot: findRoot(command, from),
    command,
    cursorPosition,
    location: functions,
    context: context.context,
    callbacks,
    options: {
      preferredExpressionType: type,
      allowSubquery: subqueries,
      ignoredColumnsForEmptyExpression: unique ? columnsOf(command) : undefined,
    },
  });
  const { expressionType, isComplete, insideFunction } = computed;
  // Nothing of it is read as written, and what is at the cursor is still a word.
  const isOneWord = start === undefined && !isWrittenWhole(context.touching);
  const isWhole = isComplete && !insideFunction && (!type || expressionType === type);

  return {
    items: suggestions,
    then: isWhole ? await offerThen(then, isOneWord, context, offerNext) : [],
  };
};
