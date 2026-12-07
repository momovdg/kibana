/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { Parser, isColumn } from '@elastic/esql';
import type { ESQLSingleAstItem } from '@elastic/esql/types';
import { NOT_SUGGESTED_TYPES } from '../../../../query_columns_service';
import { getExpressionType } from '../../../definitions/utils/expressions';
import { buildColumnSuggestions } from '../../../definitions/utils/functions';
import type {
  ESQLColumnData,
  ESQLUserDefinedColumn,
  GetColumnsByTypeFn,
  ICommandCallbacks,
  ICommandContext,
} from '../../../registry/types';
import { joinWith } from './joined';
import { unquoted, type Definition } from '../../read/references';
import type { OfferContext } from '../../offer/offer';
import type { ExpressionSlot } from '../../types';

/** What an expression can read: what the editor knows of the query, and how it gets columns. */
export interface ExpressionScope {
  context?: ICommandContext;
  callbacks?: ICommandCallbacks;
  /** The columns that the query and an entity it is joined with both have. */
  shared?: ReadonlySet<string>;
}

/** An expression read on its own. None where its text is not one: it defines nothing then. */
const parse = (expression: string): ESQLSingleAstItem | undefined => {
  try {
    return Parser.parseExpression(expression).root;
  } catch {
    return undefined;
  }
};

/**
 * What a part defines as columns, each typed from its expression read on its own against the
 * columns before the command. A column on its own defines nothing: it is the column it names,
 * unless it takes up a name given before it.
 */
const toColumns = (
  definitions: Definition[],
  { columns, unmappedFieldsStrategy }: ICommandContext
): Map<string, ESQLUserDefinedColumn> => {
  const defined = new Map<string, ESQLUserDefinedColumn>();

  for (const { name, expression, location } of definitions) {
    const root = parse(expression);
    // An expression with no name is written again as it is, quotes and all.
    const columnName = name ? unquoted(name) : expression;

    if (root && (name || !isColumn(root) || defined.has(columnName))) {
      defined.set(columnName, {
        name: columnName,
        type: getExpressionType(root, columns, unmappedFieldsStrategy),
        location,
        userDefined: true,
      });
    }
  }

  return defined;
};

/** The columns the editor gives and those defined, which hide the ones they share a name with. */
const withColumns =
  (getByType: GetColumnsByTypeFn, defined: Map<string, ESQLColumnData>): GetColumnsByTypeFn =>
  async (type = 'any', ignored = [], options) => {
    const types = Array.isArray(type) ? type : [type];
    const fitting = [...defined.values()].filter(
      (column) =>
        !ignored.includes(column.name) &&
        (types[0] === 'any' || types.includes(column.type)) &&
        !NOT_SUGGESTED_TYPES.includes(column.type)
    );
    const given = await getByType(type, ignored, options);

    return [
      // The columns the editor gives come with the browser of fields: one is enough.
      ...buildColumnSuggestions(fitting, [], { ...options, isFieldsBrowserEnabled: false }),
      ...given.filter(({ label }) => !defined.has(label)),
    ];
  };

/** The scope of a slot that reads another part of the command: with the names that part defines. */
const withDefinitions = (
  reads: NonNullable<ExpressionSlot['reads']>,
  { references, context, callbacks }: OfferContext
): ExpressionScope => {
  const defined = context && toColumns(references.writtenFor(reads), context);

  if (!context || !defined?.size) {
    return { context, callbacks };
  }

  return {
    context: { ...context, columns: new Map([...context.columns, ...defined]) },
    callbacks: callbacks?.getByType && {
      ...callbacks,
      getByType: withColumns(callbacks.getByType, defined),
    },
  };
};

/**
 * What an expression reads: what the editor gives; for a slot that reads another part of the
 * command, the names that part defines too, wherever it is written; and for one that joins
 * the query with an entity, the columns of that entity.
 */
export const scopeOf = async (
  { reads, joinedWith }: ExpressionSlot,
  context: OfferContext
): Promise<ExpressionScope> => {
  if (reads) {
    return withDefinitions(reads, context);
  }

  return joinedWith
    ? joinWith(joinedWith, context)
    : { context: context.context, callbacks: context.callbacks };
};
