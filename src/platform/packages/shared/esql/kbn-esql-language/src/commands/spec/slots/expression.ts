/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { isColumn, isLiteral, Walker } from '@elastic/esql';
import type { ESQLAstAllCommands } from '@elastic/esql/types';
import { ESQLVariableType } from '@kbn/esql-types';
import { suggestForExpression } from '../../definitions/utils/autocomplete/expressions';
import { parseAutocompleteQuery } from '../../../language/shared/parse_for_autocomplete_query';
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
import { offerAround } from './typed_word';
import { buildValueToFill, buildVectorToFill } from './fill';
import { isKnownColumn } from './column';

// A name on its own, as a column or a new column is written.
const NAME_ALONE = /^(`[^`]+`|[\w.@]+)$/;

/**
 * Whether a written value is a name that no column has. It can be a new name or a column the
 * query is given: while a spec lets a name be given, it is the first.
 */
export const isUnknownName = (
  text: string,
  asked: Pick<OfferContext, 'references' | 'context'>
): boolean => NAME_ALONE.test(text) && !isKnownColumn(undefined, text, asked);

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

// The kinds of literal that are a number and a unit of time.
const SPANS_OF_TIME = ['date_period', 'time_duration'];

/** Whether what is written of a command ends, at a place, with a number and its unit of time. */
const endsWithSpanOfTime = (command: ESQLAstAllCommands, at: number): boolean =>
  Walker.find(
    command,
    (node) =>
      isLiteral(node) && SPANS_OF_TIME.includes(node.literalType) && node.location.max === at - 1
  ) !== undefined;

/** An expression as it reads up to a place: the command it is in, and where it starts there. */
interface ExpressionRead {
  command: ESQLAstAllCommands;
  root: ReturnType<typeof findExpressionRoot>;
  upTo: number;
}

/**
 * The expression as it reads in front of the word being typed, where more of it is written
 * before that word: the command is read again as it is up to the word. None where the word
 * is all of the expression.
 */
const readInFrontOfWord = (
  { query, command, cursor: { word } }: OfferContext,
  start: number | undefined
): ExpressionRead | undefined => {
  if (!word || start === undefined || start >= word.start) {
    return undefined;
  }

  const { root: tree } = parseAutocompleteQuery(query, word.start);
  const written = Walker.find(
    tree,
    (node) => node.type === 'command' && node.location.min === command.location.min
  ) as ESQLAstAllCommands | undefined;

  return (
    written && { command: written, root: findExpressionRoot(written, start), upTo: word.start }
  );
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
  const { prefers, control, valueToFill, vectorToFill, single } = slot;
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
  // What the code the commands share offers for the expression, as it is written up to a place.
  const ask = ({ command: written, root: expressionRoot, upTo }: ExpressionRead) =>
    suggestForExpression({
      query,
      expressionRoot,
      command: written,
      cursorPosition: upTo,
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
  const inFrontOfWord = readInFrontOfWord(context, start);
  // A number and a word after it read as one span of time. While that word is typed, the
  // expression is what is written before it: what can come there, the word narrows down.
  const isUnitOrNext = cursor.word !== undefined && endsWithSpanOfTime(command, cursorPosition);
  const { suggestions, computed: found } = await ask(
    (isUnitOrNext && inFrontOfWord) || { command, root, upTo: cursorPosition }
  );
  const { expressionType, isComplete, insideFunction } = found;
  const hasItsType = !type || expressionType === type;
  // Where a value is computed, a column on its own is whole only once it is given a name.
  const computesNothing = computed && !isNamed && root && isColumn(root);
  // A column that the query shares with what it is joined with is a whole condition.
  const isShared = root !== undefined && isColumn(root) && scope.shared?.has(root.name) === true;
  // A name that no column has may still be one the query is given: the type of what it holds
  // is not known, so it is whole wherever the slot asks for none.
  const isUnknown =
    root !== undefined &&
    isColumn(root) &&
    !type &&
    !scope.context?.columns?.has(root.name) &&
    !scope.context?.columns?.has(unquoted(root.name));
  const isWhole =
    !insideFunction &&
    ((isComplete && hasItsType && !computesNothing) || isShared || (isUnknown && !computesNothing));
  // Nothing of it is written before the cursor, or the word being typed there.
  const isStarting = start === undefined;

  const histogram = dateHistogram && isStarting ? [await buildDateHistogram(context)] : [];

  // One value takes no operator after it; inside its brackets, what is written is not it.
  const takesNoOperator = single && cursor.open.length === 0;

  const items = [
    ...suggestions
      .filter(({ kind }) => !takesNoOperator || kind !== 'Operator')
      .map((item) =>
        formatExpressionItem(item, cursor, { controlsAreFunctions: isTopOfAggregation })
      ),
    ...histogram,
    // A text to fill in is offered where nothing is typed: it takes the place of nothing.
    ...(valueToFill && isStarting && !cursor.word
      ? [buildValueToFill(valueToFill, cursor.position)]
      : []),
    ...(vectorToFill && isStarting && !cursor.word
      ? [buildVectorToFill(vectorToFill, cursor.position)]
      : []),
  ];
  // A word is all of the expression where it is a column the expression can read: what
  // follows it comes with it then, next to the longer names it can still go on to be.
  const typed = cursor.word?.text;
  const columnsRead = scope.context?.columns;
  const isColumnTyped =
    typed !== undefined && (columnsRead?.has(typed) || columnsRead?.has(unquoted(typed))) === true;

  const isColumnWhole = isWhole && isColumnTyped;
  // The code the commands share proposes no value once one is written. The longer names are
  // among what it offers in front of the word, of the types that can come there: it is asked
  // again with the expression as it is written up to the word.
  const offered = new Set(items.map(({ label }) => label));
  const columnsToGoOn =
    isColumnWhole && inFrontOfWord
      ? (await ask(inFrontOfWord)).suggestions
          .filter(({ label }) => !offered.has(label))
          .map((item) => formatExpressionItem(item, cursor))
      : [];

  return {
    ...offerAround([...items, ...columnsToGoOn], typed, isColumnWhole, afterWord),
    // What follows it comes on its own where no word is typed that it would take the place of.
    ...(isWhole && !isColumnWhole && { then }),
  };
};
