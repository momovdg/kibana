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
import { readCursor, type Cursor } from './cursor';
import { fitsSlot } from './fit';
import { matchSpec } from './match';
import { offerAll } from './offer';
import { createReferences } from './references';
import type { CommandSpec } from './types';

/**
 * The autocomplete of a command, from the spec of its syntax: read what is written up to the
 * cursor, find what the spec allows there, and offer it.
 */
export function createSpecAutocomplete(
  spec: CommandSpec
): ICommandMethods<ICommandContext>['autocomplete'] {
  return async (query, command, callbacks, context, cursorPosition = query.length) => {
    const cursor = readCursor(query.substring(0, cursorPosition), command);
    const { tokens, word, hasUnreadText } = cursor;
    const readReferences = (at: Pick<Cursor, 'tokens' | 'open'>) =>
      createReferences({ spec, query, command, cursorPosition, cursor: at });
    const references = readReferences(cursor);
    const fits = fitsSlot({ context, references });
    const { after } = references;
    const expected = matchSpec(spec, tokens, { word, hasUnreadText, fits, after });

    return offerAll(expected, {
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
