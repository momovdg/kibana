/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { getCommandNameSuggestions } from '../../../commands/registry/command_names';
import type { ISuggestionItem } from '../../../commands/registry/types';
import type { KibanaResources } from '../kibana_resources';
import type { CursorPlace } from '../cursor_place';
import { getQueriesToStartWith } from '../queries_to_start_with';
import type { QueryAtCursor } from '../query_at_cursor';

/**
 * Where a command starts: the names of the commands that can start there and, at the start
 * of a query, the whole queries the editor recommends.
 */
export const suggestCommandNames = async (
  { start, ...written }: Extract<CursorPlace, { kind: 'commandStart' }>,
  { innerText }: QueryAtCursor,
  { callbacks, getActiveProduct, getLicenseCheck }: KibanaResources
): Promise<ISuggestionItem[]> => [
  ...getCommandNameSuggestions(start, {
    ...written,
    hasMinimumLicenseRequired: await getLicenseCheck(),
    activeProduct: getActiveProduct(),
  }),
  ...(start === 'query' ? await getQueriesToStartWith(innerText, callbacks) : []),
];
