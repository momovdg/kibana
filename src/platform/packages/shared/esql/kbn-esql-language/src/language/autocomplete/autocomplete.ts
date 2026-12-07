/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { ControlTriggerSource, ESQLVariableType, type ESQLCallbacks } from '@kbn/esql-types';
import type { LicenseType } from '@kbn/licensing-types';
import { isHeaderCommand, Walker } from '@elastic/esql';
import type { ESQLColumn, ESQLCommandOption, ESQLAstAllCommands } from '@elastic/esql/types';
import { esqlCommandRegistry } from '../../commands';
import {
  getCommandNameSuggestions,
  type CommandStart,
} from '../../commands/registry/command_names';
import { SuggestionOrderingEngine, SuggestionCategory } from './utils';
import { ESQL_VARIABLES_PREFIX } from '../../commands/registry/constants';
import type {
  ESQLColumnData,
  GetColumnsByTypeFn,
  ISuggestionItem,
} from '../../commands/registry/types';
import { getControlSuggestionIfSupported } from '../../commands/definitions/utils';
import { getAutocompleteCursorContext } from '../shared/parse_for_autocomplete_query';
import { getFunctionsContext } from './get_functions_context';
import { getQueryForFields } from '../shared/get_query_for_fields';
import type { ColumnsMap, GetColumnMapFn } from '../shared/columns_retrieval_helpers';
import { getColumnsByTypeRetriever } from '../shared/columns_retrieval_helpers';
import { getUnmappedFieldsStrategy } from '../../commands/definitions/utils/settings';
import {
  getNamedSubqueries,
  type NamedSubquery,
} from '../../commands/definitions/utils/named_subqueries';
import { isTimeseriesSourceCommand } from '../../commands/definitions/utils/timeseries_check';
import { attachReplacementRanges } from './utils/prefix_range';
import { endsInOpenText } from '../shared/lexer_scope';
import { getQueriesToStartWith } from './queries_to_start_with';

const orderingEngine = new SuggestionOrderingEngine();

export async function suggest(
  fullText: string,
  offset: number,
  resourceRetriever?: ESQLCallbacks
): Promise<ISuggestionItem[]> {
  const { innerText, root, astContext, tokens } = getAutocompleteCursorContext(fullText, offset);

  if (astContext.type === 'comment') {
    return [];
  }

  const completedHeader = root.header?.filter(({ location }) => location.max < offset);
  // Keep the current pipeline's fields and the outer header commands completed before the cursor.
  const astForFields = { ...astContext.astForContext, header: completedHeader };

  const { getColumnsByType, getColumnMap } = getColumnsByTypeRetriever(
    getQueryForFields(innerText, astForFields),
    innerText,
    resourceRetriever
  );

  const supportsControls = resourceRetriever?.canSuggestVariables?.() ?? false;
  const getVariables = resourceRetriever?.getVariables;

  const activeProduct = resourceRetriever?.getActiveProduct?.();
  const licenseInstance = await resourceRetriever?.getLicense?.();
  const hasMinimumLicenseRequired = licenseInstance
    ? (license: LicenseType) => licenseInstance.hasAtLeast(license)
    : undefined;

  if (astContext.type === 'newCommand') {
    const isStartingSubquery =
      astContext.isCursorInSubquery && !astContext.astForContext.commands.length;
    const precedingCommandNames = new Set(
      [...(completedHeader ?? []), ...astContext.astForContext.commands].map(({ name }) => name)
    );

    const start: CommandStart = isStartingSubquery
      ? 'sourceInBrackets'
      : astContext.astForContext.commands.length
        ? 'afterCommand'
        : 'query';
    const suggestions = getCommandNameSuggestions(start, {
      hasMinimumLicenseRequired,
      activeProduct,
      readsTimeSeries: isTimeseriesSourceCommand(astContext.astForContext.commands),
      precedingCommandNames,
      queryContainsSubqueries: astContext.queryContainsSubqueries,
    });

    // At the start of a query, the whole queries the editor recommends come with the names.
    const wholeQueries =
      start === 'query' ? await getQueriesToStartWith(innerText, resourceRetriever) : [];

    // Wherever a command starts, what is offered is ordered and takes the place of what is
    // typed alike.
    return orderingEngine.sort(
      attachReplacementRanges(innerText, [...suggestions, ...wholeQueries], {
        fullText,
        offset,
        tokens,
      }),
      { command: '' }
    );
  }

  // ToDo: Reconsider where it belongs when this is resolved https://github.com/elastic/kibana/issues/216492
  // A question mark starts the name of a control, but not where it is a character of a text:
  // one for a value, two for a field.
  if (innerText.endsWith(ESQL_VARIABLES_PREFIX) && !endsInOpenText(innerText)) {
    const variableType = innerText.endsWith(ESQL_VARIABLES_PREFIX.repeat(2))
      ? ESQLVariableType.FIELDS
      : ESQLVariableType.VALUES;

    return orderingEngine.sort(
      getControlSuggestionIfSupported(
        supportsControls,
        variableType,
        ControlTriggerSource.QUESTION_MARK,
        getVariables?.(),
        false
      ),
      { command: '' }
    );
  }

  if (astContext.type === 'expression') {
    let columnMapPromise: Promise<ColumnsMap> | undefined;
    const getColumnMapOnce = () => {
      if (!columnMapPromise) {
        columnMapPromise = getColumnMap();
      }

      return columnMapPromise;
    };

    const commands = [...(root.header ?? []), ...astContext.astForContext.commands];
    const commandsSpecificSuggestions = await getSuggestionsWithinCommandExpression(
      fullText,
      commands,
      astContext,
      getColumnsByType,
      getColumnMapOnce,
      resourceRetriever,
      offset,
      hasMinimumLicenseRequired,
      // Only the LET bindings completed before the cursor can be referenced.
      getNamedSubqueries(completedHeader)
    );

    // A new line is not offered on a line that has nothing written on it yet.
    const lineStart = fullText.lastIndexOf('\n', offset - 1) + 1;
    const isAtStartOfLine = fullText.slice(lineStart, offset).trim() === '';
    const visibleSuggestions = isAtStartOfLine
      ? commandsSpecificSuggestions.filter(
          ({ category }) => category !== SuggestionCategory.NEW_LINE
        )
      : commandsSpecificSuggestions;

    return attachReplacementRanges(innerText, visibleSuggestions, { tokens });
  }
  return [];
}

function findNewUserDefinedColumn(userDefinedColumns: Set<string>) {
  let autoGeneratedColumnCounter = 0;
  let name = `col${autoGeneratedColumnCounter++}`;
  while (userDefinedColumns.has(name)) {
    name = `col${autoGeneratedColumnCounter++}`;
  }
  return name;
}

async function getSuggestionsWithinCommandExpression(
  fullText: string,
  commands: ESQLAstAllCommands[],
  astContext: {
    command: ESQLAstAllCommands;
    option?: ESQLCommandOption;
    isCursorInSubquery: boolean;
  },
  getColumnsByType: GetColumnsByTypeFn,
  getColumnMap: GetColumnMapFn,
  callbacks?: ESQLCallbacks,
  offset?: number,
  hasMinimumLicenseRequired?: (minimumLicenseRequired: LicenseType) => boolean,
  namedSubqueries: readonly NamedSubquery[] = []
) {
  const commandDefinition = esqlCommandRegistry.getCommandByName(astContext.command.name);
  const getColumnsFor = callbacks?.getColumnsFor;

  if (!commandDefinition) {
    return [];
  }

  // collect all fields + userDefinedColumns to suggest
  const columnMap: Map<string, ESQLColumnData> = await getColumnMap();
  const references = { columns: columnMap };

  const getSuggestedUserDefinedColumnName = () => {
    const allUserDefinedColumns = new Set(
      Walker.findAll(commands, (node) => node.type === 'column').map((col) =>
        (col as ESQLColumn).parts.join('.')
      )
    );
    return findNewUserDefinedColumn(allUserDefinedColumns);
  };

  const headers = commands.filter((cmd) => isHeaderCommand(cmd));
  const unmappedFieldsStrategy = getUnmappedFieldsStrategy(headers);

  // What the functions written in the command need. What a command itself needs, it asks for.
  const functionsContext = await getFunctionsContext(astContext.command, callbacks);

  const isInsideSubquery = astContext.isCursorInSubquery; // We only show resource browser suggestions in the main query
  const canSuggestResourceBrowser = (await callbacks?.canSuggestResourceBrowser?.()) ?? false;

  const context = {
    ...references,
    ...functionsContext,
    activeProduct: callbacks?.getActiveProduct?.(),
    isCursorInSubquery: astContext.isCursorInSubquery,
    isFieldsBrowserEnabled: canSuggestResourceBrowser && !isInsideSubquery,
    unmappedFieldsStrategy,
    isTimeseriesSource: isTimeseriesSourceCommand(commands.filter((cmd) => cmd.type === 'command')),
    // The commands written before this one: what can start in its brackets comes after them.
    precedingCommandNames: commands
      .filter(({ location }) => location.max < astContext.command.location.min)
      .map(({ name }) => name),
    namedSubqueries,
  };

  // Wrap getColumnsByType so the fields browser option is injected from context;
  // command autocompletes and getFieldsSuggestions stay agnostic.
  const getByTypeWithContext: GetColumnsByTypeFn = (type, ignored, options) =>
    getColumnsByType(type, ignored, {
      ...options,
      isFieldsBrowserEnabled: context.isFieldsBrowserEnabled,
    });

  // does it make sense to have a different context per command?
  const suggestions = await commandDefinition.methods.autocomplete(
    fullText,
    astContext.command,
    {
      resources: callbacks,
      getByType: getByTypeWithContext,
      getSuggestedUserDefinedColumnName,
      getColumnsForQuery: getColumnsFor && (async (query: string) => getColumnsFor({ query })),
      hasMinimumLicenseRequired,
      getKqlSuggestions: callbacks?.getKqlSuggestions,
      canCreateLookupIndex: callbacks?.canCreateLookupIndex,
      canSuggestResourceBrowser: callbacks?.canSuggestResourceBrowser,
      isServerless: callbacks?.isServerless,
    },
    context,
    offset
  );

  // Apply context-aware ordering
  const orderedSuggestions = orderingEngine.sort(suggestions, {
    command: astContext.command.name.toUpperCase(),
    location: astContext.option?.name.toUpperCase(),
  });

  return orderedSuggestions;
}
