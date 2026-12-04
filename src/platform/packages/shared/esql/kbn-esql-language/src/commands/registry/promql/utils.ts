/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { isBinaryExpression, isIdentifier, type PromQLAstExpression, Walker } from '@elastic/esql';
import type { ESQLAstPromqlCommand, ESQLIdentifier } from '@elastic/esql/types';

export enum PromqlParamValueType {
  TimeseriesSources = 'timeseries_sources',
  DateLiterals = 'date_literals',
  Static = 'static',
}

export enum PromqlParamName {
  Index = 'index',
  Time = 'time',
  Step = 'step',
  Start = 'start',
  End = 'end',
  Buckets = 'buckets',
  ScrapeInterval = 'scrape_interval',
}

export interface PromqlParamDefinition {
  name: string;
  description: string;
  valueType: PromqlParamValueType;
  required?: boolean;
  suggestedValues?: string[];
}

// ============================================================================
// Types
// ============================================================================

export interface PromqlOutputMetadata {
  expression: PromQLAstExpression | undefined;
  metrics: Set<string>;
  breakdownLabels: Set<string>;
}

// ============================================================================
// Constants
// ============================================================================

// Shared identifier pattern for param names, column names, etc.
export const IDENTIFIER_PATTERN = '[A-Za-z_][A-Za-z0-9_]*';

export const PROMQL_PARAMS: PromqlParamDefinition[] = [
  {
    name: PromqlParamName.Index,
    description: 'Index pattern to query',
    valueType: PromqlParamValueType.TimeseriesSources,
  },
  {
    name: PromqlParamName.Time,
    description: 'Instant query evaluation time',
    valueType: PromqlParamValueType.DateLiterals,
  },
  {
    name: PromqlParamName.Step,
    description: 'Query resolution step (e.g. 1m, 5m, 1h)',
    valueType: PromqlParamValueType.Static,
  },
  {
    name: PromqlParamName.Start,
    description: 'Range query start time (requires end)',
    valueType: PromqlParamValueType.DateLiterals,
  },
  {
    name: PromqlParamName.End,
    description: 'Range query end time (requires start)',
    valueType: PromqlParamValueType.DateLiterals,
  },
  {
    name: PromqlParamName.Buckets,
    description: 'Number of time buckets (alternative to step)',
    valueType: PromqlParamValueType.Static,
  },
  {
    name: PromqlParamName.ScrapeInterval,
    description: 'Scrape interval for implicit range selector window (e.g. 1m)',
    valueType: PromqlParamValueType.Static,
  },
];

export const PROMQL_PARAM_NAMES: string[] = PROMQL_PARAMS.map(({ name }) => name);

export const PROMQL_RANGE_PARAM_NAMES = [
  PromqlParamName.Step,
  PromqlParamName.Buckets,
  PromqlParamName.Start,
  PromqlParamName.End,
] as const;

const PARAM_ASSIGNMENT_PATTERNS = PROMQL_PARAM_NAMES.map((param) => ({
  param,
  pattern: new RegExp(`${param}\\s*=`, 'i'),
}));

// ============================================================================
// Output Column Helpers
// ============================================================================

/** Returns the identifier assigned to the PROMQL query, if one is present. */
export const getPromqlUserDefinedColumn = (
  command: ESQLAstPromqlCommand
): ESQLIdentifier | undefined => {
  const { query } = command;

  if (!isBinaryExpression(query) || query.name !== '=') {
    return undefined;
  }

  const target = query.args[0];
  return isIdentifier(target) ? target : undefined;
};

/** Collects the query expression, referenced metrics, and grouping labels. */
export const getPromqlOutputMetadata = (command: ESQLAstPromqlCommand): PromqlOutputMetadata => {
  const metrics = new Set<string>();
  const breakdownLabels = new Set<string>();
  let expression: PromQLAstExpression | undefined;

  Walker.walk(command, {
    promql: {
      visitPromqlQuery: (node) => {
        expression ??= node.expression;
      },
      visitPromqlSelector: (node) => {
        if (node.metric?.name) {
          metrics.add(node.metric.name);
        }
      },
      visitPromqlFunction: (node) => {
        if (node.grouping) {
          for (const label of node.grouping.args) {
            if (label.name) {
              breakdownLabels.add(label.name);
            }
          }
        }
      },
    },
  });

  return { expression, metrics, breakdownLabels };
};

// ============================================================================
// Param text helpers
// ============================================================================

export const isPromqlParamName = (name: string): boolean => PROMQL_PARAM_NAMES.includes(name);

/**
 * Detects if text looks like a param assignment.
 * Matches: "index", "index=", "index=value", or ",..." (comma continuation).
 */
export function looksLikePromqlParamAssignment(text: string): boolean {
  const trimmed = text.trim().toLowerCase();
  if (trimmed.startsWith(',')) {
    return true;
  }

  return PROMQL_PARAM_NAMES.some(
    (param) =>
      trimmed === param ||
      (trimmed.startsWith(param) && trimmed.substring(param.length).trimStart().startsWith('='))
  );
}

/** Scans command text to find used params (includes params after cursor for filtering). */
export function getUsedPromqlParamNames(commandText: string): Set<string> {
  const used = new Set<string>();

  for (const { param, pattern } of PARAM_ASSIGNMENT_PATTERNS) {
    if (pattern.test(commandText)) {
      used.add(param);
    }
  }

  return used;
}

export function getPromqlParam(name: string): PromqlParamDefinition | undefined {
  return PROMQL_PARAMS.find((param) => param.name === name);
}
