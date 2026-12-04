/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { Walker, isSubQuery } from '@elastic/esql';
import type { ESQLAstAllCommands } from '@elastic/esql/types';
import { esqlCommandRegistry } from '../../registry';
import { withAutoSuggest } from '../../definitions/utils/autocomplete/helpers';
import { pipePrecedesCurrentWord } from '../../definitions/utils/shared';
import { getCommandAutocompleteDefinitions } from '../../registry/complete_items';
import type { ISuggestionItem } from '../../registry/types';
import { BRACKETS, afterWritten, withSymbol } from '../format';
import type { OfferContext } from '../offer';
import type { ExpectedSlot } from '../reading';
import type { SubquerySlot } from '../slot_types';

type Continuing = NonNullable<SubquerySlot['continues']>;

/** The brackets that open the query, with the cursor inside them. */
const buildOpening = (
  { opening }: Continuing,
  { followedBy }: ExpectedSlot,
  { cursor }: OfferContext
): ISuggestionItem =>
  withSymbol(
    withAutoSuggest({
      ...opening,
      kind: 'Issue',
      text: afterWritten(BRACKETS, 'value', cursor.position),
      asSnippet: true,
    }),
    followedBy
  );

/** The command the cursor is in, in the brackets that open at an offset, as they are parsed. */
const commandIn = ({ command }: OfferContext, start: number): ESQLAstAllCommands | undefined => {
  const brackets = Walker.find(command, (node) => isSubQuery(node) && node.location.min === start);
  const commands = brackets && isSubQuery(brackets) ? brackets.child.commands : [];

  return commands[commands.length - 1];
};

/**
 * Whether a command starts at the cursor, after a pipe. Not where the lexer could not read
 * what is written: a pipe can be in a text that is still open.
 */
const isAfterPipe = ({ query, cursor, cursorPosition }: OfferContext): boolean =>
  !cursor.hasUnreadText && Boolean(pipePrecedesCurrentWord(query.substring(0, cursorPosition)));

/**
 * What a query that goes on from the one it is in offers. Before it is opened, its brackets:
 * one can be opened right before another, and none while a word is typed. Inside it, where a
 * command starts, at its start and after a pipe, the commands that work on rows; anywhere else, what the command the cursor
 * is in offers there.
 */
export const offerContinuing = async (
  continues: Continuing,
  expected: ExpectedSlot,
  context: OfferContext
): Promise<ISuggestionItem[]> => {
  const { query, command, callbacks, cursor, cursorPosition } = context;
  const { start } = expected;

  if (start === undefined) {
    return cursor.word ? [] : [buildOpening(continues, expected, context)];
  }

  const current = commandIn(context, start);

  if (!current || isAfterPipe(context)) {
    const names = esqlCommandRegistry.getProcessingCommandNames();

    return getCommandAutocompleteDefinitions(
      continues.notInItself ? names.filter((name) => name !== command.name) : names
    );
  }

  // The command reads the whole query: what is written after the cursor counts for it.
  const { autocomplete } = esqlCommandRegistry.getCommandMethods(current.name) ?? {};

  return (await autocomplete?.(query, current, callbacks, context.context, cursorPosition)) ?? [];
};
