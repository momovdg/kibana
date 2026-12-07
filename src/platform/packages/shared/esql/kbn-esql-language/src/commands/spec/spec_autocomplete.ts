/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ESQLAstAllCommands } from '@elastic/esql/types';
import type { EsqlLexerReading } from '../../language/shared/lexer_scope';
import type { ICommandCallbacks, ICommandContext, ISuggestionItem } from '../registry/types';
import { readCursor, type Cursor } from './read/cursor';
import { matchSpec } from './read/match';
import { offerAtCursor } from './offer/offer';
import { createReferences } from './read/references';
import { isPastEnd } from './read/rest';
import { loadEntities } from './roles/entity/load';
import { fitsSlot } from './roles';
import type { CommandSpec } from './types';

/** What a command offers at the cursor, given the query, what is known of it and what can be asked. */
export type SpecAutocomplete = (
  query: string,
  command: ESQLAstAllCommands,
  callbacks?: ICommandCallbacks,
  context?: ICommandContext,
  cursorPosition?: number,
  /** The text up to the cursor as the query read it: it is read here where none is given. */
  lexed?: EsqlLexerReading
) => Promise<ISuggestionItem[]>;

/**
 * The autocomplete of a command, from its spec. The editor's entry point has found the cursor
 * inside this command and finished its name, also where the name has several words.
 *
 * 1. `readCursor`: of the tokens up to the cursor, those of the command, and the word being typed.
 * 2. `loadEntities`: the kinds of entity the spec names ask the editor what exists.
 * 3. `matchSpec`: the tokens are read against the spec, to find what it expects at the cursor.
 * 4. `offerAtCursor`: what is expected is turned into suggestions, with their spacing.
 */
export function createSpecAutocomplete(spec: CommandSpec): SpecAutocomplete {
  return async (query, command, callbacks, known, cursorPosition = query.length, lexed) => {
    const cursor = readCursor(query.substring(0, cursorPosition), command, lexed);
    const { tokens, word, hasUnreadText } = cursor;

    // What is written after the pipe that ends the command is not its to read.
    if (isPastEnd(tokens)) {
      return [];
    }

    const context = await loadEntities(spec, callbacks, known);
    const readReferences = (at: Pick<Cursor, 'tokens' | 'open'>) =>
      createReferences({ spec, query, command, cursorPosition, cursor: at });
    const references = readReferences(cursor);
    const fits = fitsSlot({ context, references });
    const { after } = references;
    const expected = matchSpec(spec, tokens, { word, hasUnreadText, fits, after });

    return offerAtCursor(expected, {
      query,
      command,
      callbacks,
      context,
      cursorPosition,
      cursor,
      references,
      readReferences,
    });
  };
}
