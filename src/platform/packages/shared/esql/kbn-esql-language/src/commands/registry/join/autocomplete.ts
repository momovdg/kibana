/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import type { ESQLAstAllCommands } from '@elastic/esql/types';
import { withAutoSuggest } from '../../definitions/utils/autocomplete/helpers';
import { createSpecAutocomplete } from '../../spec/suggest';
import type { ICommandCallbacks } from '../types';
import { type ISuggestionItem, type ICommandContext } from '../types';
import { getFullCommandMnemonics } from './utils';
import { esqlCommandRegistry } from '..';
import { joinSpec } from './spec';

const joinAutocomplete = createSpecAutocomplete(joinSpec);

// The type of the join, and what is typed of the word `JOIN` after it.
const NAME_BEING_WRITTEN = /^\w+(\s+(JOIN|JOI|JO|J)?)?$/i;

export async function autocomplete(
  query: string,
  command: ESQLAstAllCommands,
  callbacks?: ICommandCallbacks,
  context?: ICommandContext,
  cursorPosition: number = query.length
): Promise<ISuggestionItem[]> {
  if (!callbacks?.getByType || !callbacks?.getColumnsForQuery) {
    return [];
  }
  const commandText = query.substring(command.location?.min ?? 0, cursorPosition);

  // Once the two words of its name are written, with what separates them from the rest, the
  // command follows its spec.
  if (!NAME_BEING_WRITTEN.test(commandText)) {
    return joinAutocomplete(query, command, callbacks, context, cursorPosition);
  }

  const joinCommandDefinition = esqlCommandRegistry.getCommandByName('join');
  const names = joinCommandDefinition ? getFullCommandMnemonics(joinCommandDefinition) : [];

  return names
    .filter(([name]) => name.startsWith(commandText.toUpperCase()))
    .map(([name, description]) =>
      withAutoSuggest({
        label: name,
        text: name + ' $0',
        asSnippet: true,
        detail: description,
        kind: 'Keyword',
      })
    );
}
