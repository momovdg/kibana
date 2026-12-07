/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import type { ESQLCallbacks } from '@kbn/esql-types';
import type { ISuggestionItem } from '../../commands/registry/types';
import { kibanaResourcesFor, type KibanaResources } from './kibana_resources';
import { finalizeSuggestions } from './finalize';
import { nameBeingWritten } from './places/command_name';
import { suggestCommandNames } from './places/command_start';
import { suggestControls } from './places/control';
import { suggestInsideCommand, type SuggestedAtPlace } from './places/inside_command';
import { locateCursor, type CursorPlace } from './cursor_place';
import { readQueryAtCursor, type QueryAtCursor } from './query_at_cursor';

/** The suggestions of a place, by its kind: each kind has its own code. */
const suggestAtPlace = async (
  place: CursorPlace,
  query: QueryAtCursor,
  resources: KibanaResources
): Promise<SuggestedAtPlace> => {
  switch (place.kind) {
    case 'comment':
      return { suggestions: [], place };
    case 'commandStart':
      return { suggestions: await suggestCommandNames(place, query, resources), place };
    case 'commandName':
      return {
        suggestions: nameBeingWritten(query.fullText, place.command, query.offset)?.rest ?? [],
        place,
      };
    case 'control':
      return {
        suggestions: await suggestControls(place, resources, () =>
          suggestBeforeMarks(place.marks, query, resources)
        ),
        place,
      };
    // A command can hold commands in brackets: the place is then the one found in them.
    case 'inCommand':
      return suggestInsideCommand(place, query, resources);
  }
};

/** What the place offers before the question marks of a control are typed. */
const suggestBeforeMarks = async (
  marks: number,
  { fullText, offset }: QueryAtCursor,
  { callbacks }: KibanaResources
): Promise<ISuggestionItem[]> => {
  const before = readQueryAtCursor(
    `${fullText.slice(0, offset - marks)}${fullText.slice(offset)}`,
    offset - marks
  );
  const { suggestions } = await suggestAtPlace(
    locateCursor(before),
    before,
    kibanaResourcesFor(before, callbacks)
  );

  return suggestions;
};

/**
 * The suggestions at the cursor of a query, for the editor. This is the query's level: it
 * finds which command the cursor is in, or that it is in none. What a command offers inside
 * itself is worked out from its spec (`commands/spec/spec_autocomplete.ts`).
 *
 * 1. `readQueryAtCursor`: the query is parsed and lexed up to the cursor, once.
 * 2. `locateCursor`: the cursor is in a comment, where a command starts, in a name of several
 *    words, after the question marks of a control, or inside a command.
 * 3. `suggestAtPlace`: the code of that kind of place makes the suggestions, asking Kibana
 *    (`kibanaResourcesFor`) only for what it needs.
 * 4. `finalizeSuggestions`: they are ordered, the rules that hold everywhere are applied,
 *    and each gets the text it takes the place of.
 */
export async function suggest(
  fullText: string,
  offset: number,
  resourceRetriever?: ESQLCallbacks
): Promise<ISuggestionItem[]> {
  const query = readQueryAtCursor(fullText, offset);
  const place = locateCursor(query);
  const resources = kibanaResourcesFor(query, resourceRetriever);
  const { suggestions, place: suggestedFor } = await suggestAtPlace(place, query, resources);

  return finalizeSuggestions(suggestions, suggestedFor, query);
}
