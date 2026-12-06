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
import { isCommandAllowed } from '../../registry/gates';
import { withAutoSuggest } from '../../definitions/utils/autocomplete/helpers';
import { pipePrecedesCurrentWord, pipeTouchesCurrentWord } from '../../definitions/utils/shared';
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

/** The commands in the brackets that open at an offset, as they are parsed. */
const commandsIn = ({ command }: OfferContext, start: number): ESQLAstAllCommands[] => {
  const brackets = Walker.find(command, (node) => isSubQuery(node) && node.location.min === start);

  return brackets && isSubQuery(brackets) ? brackets.child.commands : [];
};

/**
 * The commands that can start at the cursor, in the brackets: those that work on rows and can
 * come next where the query is, after what is written before the brackets and in them.
 */
const offerCommands = (
  { notInItself }: Continuing,
  written: ESQLAstAllCommands[],
  { command, callbacks, context }: OfferContext
): ISuggestionItem[] => {
  const gates = {
    hasMinimumLicenseRequired: callbacks?.hasMinimumLicenseRequired,
    activeProduct: context?.activeProduct,
    readsTimeSeries: context?.isTimeseriesSource,
    precedingCommandNames: [
      ...(context?.precedingCommandNames ?? []),
      ...written.map(({ name }) => name),
    ],
  };
  const names = esqlCommandRegistry
    .getProcessingCommandNames()
    .filter((name) => !notInItself || name !== command.name)
    .filter((name) => {
      const known = esqlCommandRegistry.getCommandByName(name);

      return known !== undefined && isCommandAllowed(known, gates);
    });

  return getCommandAutocompleteDefinitions(names);
};

/**
 * Whether a command starts at the cursor, after a pipe, with or without a space. Not where the lexer could not read
 * what is written: a pipe can be in a text that is still open.
 */
const isAfterPipe = ({ query, cursor, cursorPosition }: OfferContext): boolean => {
  const written = query.substring(0, cursorPosition);

  return (
    !cursor.hasUnreadText &&
    (Boolean(pipePrecedesCurrentWord(written)) || pipeTouchesCurrentWord(written))
  );
};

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
  const { query, callbacks, cursor, cursorPosition } = context;
  const { start } = expected;

  if (start === undefined) {
    return cursor.word ? [] : [buildOpening(continues, expected, context)];
  }

  const written = commandsIn(context, start);
  const current = written[written.length - 1];

  if (!current || isAfterPipe(context)) {
    return offerCommands(continues, written, context);
  }

  // The command reads the whole query: what is written after the cursor counts for it.
  const { autocomplete } = esqlCommandRegistry.getCommandMethods(current.name) ?? {};

  return (await autocomplete?.(query, current, callbacks, context.context, cursorPosition)) ?? [];
};
