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
import { readCursor } from './cursor';
import { fitsSlot } from './fit';
import { matchSpec } from './match';
import { offer } from './offer';
import type { CommandSpec } from './types';

/**
 * The autocomplete of a command, from the spec of its syntax: read what is written up to the
 * cursor, find what the spec allows there, and offer it.
 */
export const createSpecAutocomplete =
  (spec: CommandSpec): ICommandMethods<ICommandContext>['autocomplete'] =>
  async (query, command, callbacks, context, cursorPosition = query.length) => {
    const { tokens, hasUnreadText, ...cursor } = readCursor(
      query.substring(0, cursorPosition),
      command
    );
    const expected = matchSpec(spec, tokens, {
      word: cursor.word,
      hasUnreadText,
      fits: fitsSlot(context),
    });
    const offerContext = { query, command, callbacks, context, cursorPosition, cursor };
    const items = await Promise.all(expected.map((item) => offer(item, offerContext)));

    return items.flat();
  };
