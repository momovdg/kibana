/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import type { ESQLCallbacks, ESQLFieldWithMetadata, IndexAutocompleteItem } from '@kbn/esql-types';
import type { ESQLAstCommand } from '@elastic/esql/types';
import { BasicPrettyPrinter, isSubQuery, synth, Walker } from '@elastic/esql';
import { esqlCommandRegistry, TRANSFORMATIONAL_COMMANDS } from '../..';
import {
  UnmappedFieldsStrategy,
  type ESQLColumnData,
  type ESQLPolicy,
} from '../commands/registry/types';
import type { IAdditionalFields } from '../commands/registry/registry';
import { enrichFieldsWithECSInfo } from './enrich_fields_with_ecs';
import {
  columnIsPresent,
  columnsWithFlattenedKeys,
  escapeEsqlColumnName,
} from '../commands/definitions/utils/columns';
import { getUnmappedFieldType } from '../commands/definitions/utils/settings';
import { getQueryThatReadsIndex } from '../commands/definitions/utils/sources';
import { isTimeseriesSourceCommand } from '../commands/definitions/utils/timeseries_check';
import type { NamedSubquery } from '../commands/definitions/utils/named_subqueries';

async function getEcsMetadata(resourceRetriever?: ESQLCallbacks) {
  if (!resourceRetriever?.getFieldsMetadata) {
    return undefined;
  }
  const client = await resourceRetriever?.getFieldsMetadata;
  if (client.find) {
    // Fetch full list of ECS field
    // This list should be cached already by fieldsMetadataClient
    const results = await client.find({ attributes: ['type'] });
    return results?.fields;
  }
}

/** The columns of a lookup index: those of the query that reads all of it. */
const createGetLookupIndexColumns =
  (fetchFields: (query: string) => Promise<ESQLFieldWithMetadata[]>) =>
  (name: string): Promise<ESQLFieldWithMetadata[]> =>
    fetchFields(getQueryThatReadsIndex(name));

/** The fields an enrich policy adds: read from the indices it is defined on. */
const createGetPolicyColumns =
  (
    fetchFields: (query: string) => Promise<ESQLFieldWithMetadata[]>,
    getPolicies: () => Promise<Map<string, ESQLPolicy>>
  ) =>
  async (name: string): Promise<ESQLFieldWithMetadata[]> => {
    const policy = (await getPolicies()).get(name);

    if (!policy) {
      return [];
    }

    const fields = policy.enrichFields.map((field) => escapeEsqlColumnName(field)).join(', ');

    return fetchFields(`FROM ${policy.sourceIndices.join(', ')} | KEEP ${fields}`);
  };

/** The columns of the sources a command reads from: those of the command as it is written. */
const createGetSourceColumns =
  (fetchFields: (query: string) => Promise<ESQLFieldWithMetadata[]>) =>
  (command: ESQLAstCommand): Promise<ESQLFieldWithMetadata[]> =>
    fetchFields(BasicPrettyPrinter.command(command));

/** The columns of indices that hold time series: of every one there is where none is named. */
const createGetTimeSeriesColumns =
  (
    fetchFields: (query: string) => Promise<ESQLFieldWithMetadata[]>,
    getTimeseriesIndices?: () => Promise<{ indices: IndexAutocompleteItem[] }>
  ) =>
  async (names?: string): Promise<ESQLFieldWithMetadata[]> => {
    const read =
      names ?? ((await getTimeseriesIndices?.())?.indices ?? []).map(({ name }) => name).join(',');

    return read ? fetchFields(synth.cmd`FROM ${read}`.toString()) : [];
  };

// Get the fields from the FROM clause, enrich them with ECS metadata
export async function getFieldsFromES(query: string, resourceRetriever?: ESQLCallbacks) {
  const [metadata, fieldsOfType] = await Promise.all([
    getEcsMetadata(resourceRetriever),
    resourceRetriever?.getColumnsFor?.({ query }),
  ]);
  return enrichFieldsWithECSInfo(fieldsOfType || [], metadata);
}

/**
 * After KEEP or STATS, no new unmapped fields are added as they were erased by those destructive commands.
 */
export function areNewUnmappedFieldsAllowed(previousCommands: ESQLAstCommand[]): boolean {
  return !previousCommands.find((cmd) =>
    TRANSFORMATIONAL_COMMANDS.includes(cmd.name.toLowerCase())
  );
}

export function getUnmappedFields(
  command: ESQLAstCommand,
  previousCommands: ESQLAstCommand[],
  previousPipeFields: ESQLColumnData[],
  unmappedFieldsStrategy?: UnmappedFieldsStrategy
): ESQLColumnData[] {
  // Not collect unmmaped fields if the strategy is DEFAULT or undefined
  if (!unmappedFieldsStrategy || unmappedFieldsStrategy === UnmappedFieldsStrategy.DEFAULT) {
    return [];
  }

  // No unmaped fields can be collected after certain commands
  if (!areNewUnmappedFieldsAllowed(previousCommands)) {
    return [];
  }

  const unmappedFields: ESQLColumnData[] = [];
  const columsSet = new Set(previousPipeFields.map((col) => col.name));

  Walker.walk(command, {
    // FORK branches belong to this pipeline; an IN subquery has its own columns.
    visitParens: (node, parent, walker) => {
      if (isSubQuery(node) && parent !== command) {
        walker.skipChildren();
      }
    },
    visitColumn: (node) => {
      if (
        !columnIsPresent(node, columsSet) &&
        unmappedFields.findIndex((f) => f.name === node.name) === -1
      ) {
        unmappedFields.push({
          name: node.parts.join('.'),
          type: getUnmappedFieldType(unmappedFieldsStrategy),
          isUnmappedField: true,
          userDefined: false,
        });
      }
    },
  });

  return unmappedFields;
}

/**
 * @param query, the ES|QL query
 * @param commands, the AST commands
 * @param previousPipeFields, the fields from the previous pipe
 * @returns a list of fields that are available for the current pipe
 */
export async function getCurrentQueryAvailableColumns(
  commands: ESQLAstCommand[],
  previousPipeFields: ESQLColumnData[],
  fetchFields: (query: string) => Promise<ESQLFieldWithMetadata[]>,
  getPolicies: () => Promise<Map<string, ESQLPolicy>>,
  getTimeseriesIndices: () => Promise<{ indices: IndexAutocompleteItem[] }>,
  originalQueryText: string,
  unmappedFieldsStrategy?: UnmappedFieldsStrategy,
  namedSubqueries?: readonly NamedSubquery[]
) {
  if (commands.length === 0) {
    return previousPipeFields;
  }
  const lastCommand = commands[commands.length - 1];
  const commandDef = esqlCommandRegistry.getCommandByName(lastCommand.name);

  const additionalFields: IAdditionalFields = {
    sourceColumns: createGetSourceColumns(fetchFields),
    lookupIndexColumns: createGetLookupIndexColumns(fetchFields),
    policyColumns: createGetPolicyColumns(fetchFields, getPolicies),
    timeSeriesColumns: createGetTimeSeriesColumns(fetchFields, getTimeseriesIndices),
    isTimeseriesSource: isTimeseriesSourceCommand(commands),
    namedSubqueries,
  };

  const previousCommands = commands.slice(0, -1);
  const fieldsBeforeUnmapped = columnsWithFlattenedKeys(lastCommand, previousPipeFields);
  const unmappedFields = getUnmappedFields(
    lastCommand,
    previousCommands,
    fieldsBeforeUnmapped,
    unmappedFieldsStrategy
  );

  const fields = [...fieldsBeforeUnmapped, ...unmappedFields];

  const columns = commandDef?.methods.columnsAfter
    ? await commandDef.methods.columnsAfter(
        lastCommand,
        fields,
        originalQueryText,
        additionalFields,
        unmappedFieldsStrategy ?? UnmappedFieldsStrategy.DEFAULT
      )
    : fields;

  // A command that does not keep each row tied to one document breaks the link with the WHERE
  // conditions a HIGHLIGHT could reuse.
  return commandDef?.metadata.docPreserving ? columns : withoutFullTextMatch(columns);
}

const withoutFullTextMatch = (columns: ESQLColumnData[]): ESQLColumnData[] =>
  columns.map((column) => {
    if (column.fullTextMatch === undefined) {
      return column;
    }

    const { fullTextMatch, ...rest } = column;

    return rest;
  });
