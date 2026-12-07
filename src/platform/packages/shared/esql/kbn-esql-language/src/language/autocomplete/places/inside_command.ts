/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { isColumn, isHeaderCommand, Walker } from '@elastic/esql';
import { esqlCommandRegistry } from '../../../commands';
import { getNamedSubqueries } from '../../../commands/definitions/utils/named_subqueries';
import { getUnmappedFieldsStrategy } from '../../../commands/definitions/utils/settings';
import { isTimeseriesSourceCommand } from '../../../commands/definitions/utils/timeseries_check';
import type {
  GetColumnsByTypeFn,
  ICommandCallbacks,
  ISuggestionItem,
} from '../../../commands/registry/types';
import { createSpecAutocomplete } from '../../../commands/spec/spec_autocomplete';
import { locateCursorInBrackets } from './inside_brackets';
import type { KibanaResources } from '../kibana_resources';
import { getFunctionsContext } from '../get_functions_context';
import type { CursorPlace } from '../cursor_place';
import type { QueryAtCursor } from '../query_at_cursor';

/** The first of `col0`, `col1`, … that no column of the query is named. */
const newColumnName = (taken: Set<string>): string => {
  let count = 0;

  while (taken.has(`col${count}`)) {
    count++;
  }

  return `col${count}`;
};

/** Suggestions, with the place they were made for. */
export interface SuggestedAtPlace {
  suggestions: ISuggestionItem[];
  place: CursorPlace;
}

/** How the query offers what a place takes: asked back for a place found in brackets. */
export type SuggestAtPlace = (
  place: CursorPlace,
  query: QueryAtCursor,
  resources: KibanaResources
) => Promise<SuggestedAtPlace>;

/**
 * Inside a command: what the command offers at the cursor. The command is handed what it
 * reads of the query around it, and what it can ask Kibana for. Where the cursor is in
 * brackets of the command that hold commands, the command asks back, and the place the
 * suggestions were made for is the one found in the brackets.
 */
export const suggestInsideCommand = async (
  place: Extract<CursorPlace, { kind: 'inCommand' }>,
  query: QueryAtCursor,
  resources: KibanaResources,
  suggestAtPlace: SuggestAtPlace
): Promise<SuggestedAtPlace> => {
  const { fullText, offset, root, astContext, completedHeader } = query;
  const { callbacks, getActiveProduct, getLicenseCheck, getColumnsByType, getColumnMap } =
    resources;
  const { command, isCursorInSubquery } = place;
  const definition = esqlCommandRegistry.getCommandByName(command.name);

  if (!definition) {
    return { suggestions: [], place };
  }

  const commands = [...(root.header ?? []), ...astContext.astForContext.commands];
  const hasMinimumLicenseRequired = await getLicenseCheck();
  const columns = await getColumnMap();
  // What the functions written in the command need. What a command itself needs, it asks for.
  const functionsContext = await getFunctionsContext(command, callbacks);
  // The browser of fields is for the main query only.
  const isFieldsBrowserEnabled =
    ((await callbacks?.canSuggestResourceBrowser?.()) ?? false) && !isCursorInSubquery;

  const context = {
    columns,
    ...functionsContext,
    activeProduct: getActiveProduct(),
    isCursorInSubquery,
    isFieldsBrowserEnabled,
    unmappedFieldsStrategy: getUnmappedFieldsStrategy(commands.filter(isHeaderCommand)),
    isTimeseriesSource: isTimeseriesSourceCommand(commands.filter((cmd) => cmd.type === 'command')),
    // The commands written before this one: what can start in its brackets comes after them.
    precedingCommandNames: commands
      .filter(({ location }) => location.max < command.location.min)
      .map(({ name }) => name),
    // Only the queries bound to a name before the cursor can be referred to.
    namedSubqueries: getNamedSubqueries(completedHeader),
  };

  // The columns come with the item that opens the browser of fields where there is one: the
  // commands do not have to know of it.
  const getByType: GetColumnsByTypeFn = (type, ignored, options) =>
    getColumnsByType(type, ignored, { ...options, isFieldsBrowserEnabled });
  const getColumnsFor = callbacks?.getColumnsFor;

  let placeInBrackets: CursorPlace | undefined;
  const forCommand: ICommandCallbacks = {
    resources: callbacks,
    getByType,
    getSuggestedUserDefinedColumnName: () =>
      newColumnName(
        new Set(
          Walker.findAll(commands, isColumn).flatMap((node) =>
            isColumn(node) ? [node.parts.join('.')] : []
          )
        )
      ),
    getColumnsForQuery: getColumnsFor && (async (text: string) => getColumnsFor({ query: text })),
    hasMinimumLicenseRequired,
    getKqlSuggestions: callbacks?.getKqlSuggestions,
    canCreateLookupIndex: callbacks?.canCreateLookupIndex,
    canSuggestResourceBrowser: callbacks?.canSuggestResourceBrowser,
    isServerless: callbacks?.isServerless,
    // The place found in the brackets is one of the query's: it is offered as any other, and
    // the suggestions are finalized for it.
    suggestInBrackets: async (brackets) => {
      const inBrackets = await suggestAtPlace(
        locateCursorInBrackets(brackets, { fullText, offset, command, context }),
        query,
        resources
      );

      placeInBrackets = inBrackets.place;

      return inBrackets.suggestions;
    },
  };
  const suggestions = await createSpecAutocomplete(definition.spec)(
    fullText,
    command,
    forCommand,
    context,
    offset
  );

  return { suggestions, place: placeInBrackets ?? place };
};
