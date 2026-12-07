/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ICommandMethods } from '../registry/registry';
import type { ICommandContext } from '../registry/types';
import { offerRestOfName } from './command_name';
import { readCursor, type Cursor } from './cursor';
import { matchSpec } from './match';
import { offerAtCursor } from './offer';
import { createReferences } from './references';
import { isPastEnd } from './rest';
import { loadEntities } from './slots/entity_load';
import { fitsSlot } from './slots/roles';
import type { CommandSpec } from './types';

/**
 * The autocomplete of a command, from the spec of its syntax: read what is written up to the
 * cursor, find what the spec allows there, and offer it. A name of several words is finished
 * first, and the kinds of entity the spec names say what they know before it is read.
 */
export function createSpecAutocomplete(
  spec: CommandSpec
): ICommandMethods<ICommandContext>['autocomplete'] {
  return async (query, command, callbacks, known, cursorPosition = query.length) => {
    // While the name of the command is being written, what is left of it comes first.
    const restOfName = offerRestOfName(query, command, cursorPosition);

    if (restOfName) {
      return restOfName;
    }

    const cursor = readCursor(query.substring(0, cursorPosition), command);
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
