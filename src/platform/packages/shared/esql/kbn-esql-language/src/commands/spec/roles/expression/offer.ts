/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { isColumn, Walker } from '@elastic/esql';
import type { ESQLAstAllCommands } from '@elastic/esql/types';
import { ESQLVariableType } from '@kbn/esql-types';
import { suggestForExpression } from '../../../definitions/utils/autocomplete/expressions';
import { parseAutocompleteQuery } from '../../../../language/shared/parse_for_autocomplete_query';
import type { ISuggestionItem } from '../../../registry/types';
import { unquoted } from '../../read/references';
import type { OfferContext, SlotOffer } from '../../offer/offer';
import type { ExpectedSlot } from '../../read/reading';
import type { ExpressionSlot } from '../../types';
import { withControls, withoutControls } from '../controls';
import { formatExpressionItem } from './format';
import { functionsAt, getFunctionsToIgnore, isInCall } from './functions';
import { findExpressionRoot } from './root';
import { scopeOf } from './scope';
import { offerAround } from '../typed_word';
import { buildDateHistogram } from './date_histogram';
import { buildValueToFill } from '../fill';

/** An expression as it reads up to a place: the command it is in, and where it starts there. */
interface ExpressionRead {
  command: ESQLAstAllCommands;
  root: ReturnType<typeof findExpressionRoot>;
  upTo: number;
}

// The expression in front of the word being typed, where more of it is written before that word.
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

/** What starts or continues an expression and, once it is whole, what the spec has after it. */
export const offerExpression = async (
  slot: ExpressionSlot,
  { start, isNamed, then, afterWord }: ExpectedSlot,
  asked: OfferContext
): Promise<SlotOffer> => {
  // Only a slot that says so takes a control, whatever the editor knows of them.
  const context = slot.control ? withControls(asked) : withoutControls(asked);
  const { type, subqueries, unique, columns, computed, aggregates, dateHistogram } = slot;
  const { prefers, control, valueToFill, single } = slot;
  const { query, command, cursorPosition, cursor } = context;
  const scope = await scopeOf(slot, context);
  // Where each is listed once, a column written on its own in the command is not offered again.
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
  const callbacks = readsNoColumn
    ? { ...scope.callbacks, getByType: async () => [] }
    : scope.callbacks;
  // One value takes no operator after it; inside its brackets, what is written is not it.
  const takesNoOperator = single && cursor.open.length === 0;
  // The word being typed is a part of the expression, though it is not read as written yet.
  const root = findExpressionRoot(command, start ?? cursor.word?.start);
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
        allowOperators: !takesNoOperator,
        ignoredColumnsForEmptyExpression: listed,
        getFunctionsToIgnore: getFunctionsToIgnore(slot, cursor.open),
        ...(control && control !== true && { controlType: control }),
        ...(aggregates && { controlType: ESQLVariableType.FUNCTIONS }),
      },
    });
  const inFrontOfWord = readInFrontOfWord(context, start);
  const { suggestions, computed: found } = await ask({ command, root, upTo: cursorPosition });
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

  const startsValue =
    isStarting ||
    ((found.position === 'after_operator' || found.position === 'after_not') &&
      cursor.open.length === 0);

  const histogram =
    dateHistogram && isStarting && !cursor.isInText ? [await buildDateHistogram(context)] : [];

  // In a text that is still open, only what says which part of the text it takes the place of
  // is offered, as the key of a map: anything else would be written over the text.
  const fitsInText = (item: ISuggestionItem) =>
    !cursor.isInText ||
    item.replacementRangeStrategy !== undefined ||
    item.rangeToReplace !== undefined;

  const items = [
    ...suggestions
      .filter(fitsInText)
      .map((item) =>
        formatExpressionItem(item, cursor, { controlsAreFunctions: isTopOfAggregation })
      ),
    ...histogram,
    // A text to fill in is offered where a value starts and nothing is typed.
    ...(valueToFill && startsValue && !cursor.word
      ? [buildValueToFill(valueToFill, cursor.position)]
      : []),
  ];
  // A word that is a column the expression can read is whole: what follows it comes with it.
  const typed = cursor.word?.text;
  const columnsRead = scope.context?.columns;
  const isColumnTyped =
    typed !== undefined && (columnsRead?.has(typed) || columnsRead?.has(unquoted(typed))) === true;

  const isColumnWhole = isWhole && isColumnTyped;
  // The code the commands share proposes no value once one is written: it is asked again with
  // the expression as it is written up to the word, for the longer names.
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
