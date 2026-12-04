/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { Walker, isSubQuery } from '@elastic/esql';
import type { ESQLAstQueryExpression } from '@elastic/esql/types';
import { esqlCommandRegistry } from '../../registry';
import { pipePrecedesCurrentWord } from '../../definitions/utils/shared';
import { getCommandAutocompleteDefinitions } from '../../registry/complete_items';
import type { ISuggestionItem } from '../../registry/types';
import type { OfferContext } from '../offer';

/** The query in the brackets that open at an offset, as the command is parsed. */
const queryOpenedAt = (
  { command }: OfferContext,
  start: number
): ESQLAstQueryExpression | undefined => {
  const brackets = Walker.find(command, (node) => isSubQuery(node) && node.location.min === start);

  return brackets && isSubQuery(brackets) ? brackets.child : undefined;
};

/**
 * What is offered inside a query in brackets that goes on from the query it is in. Where a
 * command starts, at its start and after a pipe, the commands that work on rows: all but the
 * one the brackets are of, which is not written inside itself. Anywhere else, what the
 * command the cursor is in offers there.
 */
export const offerInsideSubquery = async (
  start: number,
  context: OfferContext
): Promise<ISuggestionItem[]> => {
  const { query, command, callbacks, cursorPosition } = context;
  const commands = queryOpenedAt(context, start)?.commands ?? [];
  const current = commands[commands.length - 1];

  if (!current || pipePrecedesCurrentWord(query.substring(0, cursorPosition))) {
    return getCommandAutocompleteDefinitions(
      esqlCommandRegistry.getProcessingCommandNames().filter((name) => name !== command.name)
    );
  }

  const { autocomplete } = esqlCommandRegistry.getCommandMethods(current.name) ?? {};

  return (await autocomplete?.(query, current, callbacks, context.context, cursorPosition)) ?? [];
};
