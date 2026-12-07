/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { readEsqlLexer } from '../shared/lexer_scope';
import { getAutocompleteCursorContext } from '../shared/parse_for_autocomplete_query';

/** The query, where the cursor is in it, and what is read of it up to the cursor. */
export type QueryAtCursor = ReturnType<typeof readQueryAtCursor>;

/** Reads the query up to the cursor: its text, its tokens and its tree. */
export const readQueryAtCursor = (fullText: string, offset: number) => {
  const { innerText, root, astContext, tokens } = getAutocompleteCursorContext(fullText, offset);

  return {
    fullText,
    offset,
    /** The text up to the cursor. */
    innerText,
    root,
    tokens,
    /** The text up to the cursor as the lexer reads it: a command is handed this reading. */
    lexed: readEsqlLexer(innerText),
    astContext,
    /** The commands of the header that end before the cursor: only those count at the cursor. */
    completedHeader: root.header?.filter(({ location }) => location.max < offset),
  };
};
