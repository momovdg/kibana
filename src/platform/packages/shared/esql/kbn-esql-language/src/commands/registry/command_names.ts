/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { getCommandAutocompleteDefinitions } from './complete_items';
import { isCommandAllowed, type CommandGates } from './gates';
import { esqlCommandRegistry } from '.';
import type { ICommand } from './registry';
import type { ISuggestionItem } from './types';

/**
 * Where a command starts: at the start of a query, at the start of brackets that stand for a
 * source, or after another command (after a pipe, and at the start of a branch).
 */
export type CommandStart = 'query' | 'sourceInBrackets' | 'afterCommand';

export interface CommandNamesOptions extends CommandGates {
  /** Whether the query has a query in brackets among its sources. */
  queryContainsSubqueries?: boolean;
  /** A command that is not offered: the one whose brackets the cursor is in, where it cannot be in itself. */
  except?: string;
}

const STARTS_AT: Record<CommandStart, (command: ICommand) => boolean> = {
  query: ({ metadata: { type } }) => type === 'source' || type === 'header',
  // The registry keeps those that can start such brackets.
  sourceInBrackets: () => true,
  afterCommand: ({ metadata: { type } }) => type !== 'source' && type !== 'header',
};

/**
 * The names of the commands that can start at a place, as suggestions. It is the one list
 * wherever a command starts: in the query, after a pipe, and in brackets.
 */
export const getCommandNameSuggestions = (
  start: CommandStart,
  { queryContainsSubqueries, except, ...gates }: CommandNamesOptions
): ISuggestionItem[] => {
  const names = esqlCommandRegistry
    .getAllCommands({ isStartingSubquery: start === 'sourceInBrackets', queryContainsSubqueries })
    .filter(
      (command) =>
        command.name !== except && STARTS_AT[start](command) && isCommandAllowed(command, gates)
    )
    .map(({ name }) => name);

  return getCommandAutocompleteDefinitions(names);
};
