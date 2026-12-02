/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ESQLFieldWithMetadata } from '@kbn/esql-types';
import { SuggestionCategory } from '../../../language/autocomplete/utils/sorting/types';
import { buildFieldsDefinitionsWithMetadata } from '../../definitions/utils';
import type { GetColumnsByTypeFn, ICommandContext, ISuggestionItem } from '../../registry/types';
import type { OfferContext } from '../offer';
import type { EntityKind } from '../types';
import { entityOf } from './entity';
import type { EntityKindDefinition } from './entities/types';
import type { ExpressionScope } from './expression_scope';

type Shared = ReturnType<NonNullable<EntityKindDefinition['describeShared']>>;

/** A column of the query that the entity has too, said to be shared. */
const asShared = (item: ISuggestionItem, { note, documentation }: Shared): ISuggestionItem => ({
  ...item,
  detail: item.detail ? `${item.detail} ${note}` : note,
  category: SuggestionCategory.LOOKUP_COMMON_FIELD,
  documentation: { value: documentation },
});

/**
 * The columns of the query with those of an entity after them. A column both have is offered
 * once, as the query's, and said to be shared.
 */
const withJoined =
  (
    getByType: GetColumnsByTypeFn,
    joined: ESQLFieldWithMetadata[],
    described: Shared | undefined,
    context: ICommandContext | undefined
  ): GetColumnsByTypeFn =>
  async (type, ignored, options) => {
    const types = Array.isArray(type) ? type : [type];
    const fitting = joined.filter(
      ({ name, type: columnType }) =>
        !ignored?.includes(name) && (types[0] === 'any' || types.includes(columnType))
    );
    const theirs = buildFieldsDefinitionsWithMetadata(fitting, [], options, context?.variables);
    const ours = await getByType(type, ignored, options);
    const [ourLabels, theirLabels] = [ours, theirs].map(
      (items) => new Set(items.map(({ label }) => label))
    );

    return [
      ...ours.map((item) =>
        described && theirLabels.has(item.label) ? asShared(item, described) : item
      ),
      ...theirs.filter(({ label }) => !ourLabels.has(label)),
    ];
  };

/**
 * The scope of an expression that joins the query with an entity that is written: the columns
 * of that entity are read next to those of the query, which come first where both have one.
 */
export const joinWith = async (
  kind: EntityKind,
  written: string,
  { context, callbacks }: OfferContext
): Promise<ExpressionScope> => {
  const { columnsOf, describeShared } = entityOf(kind);
  const joined = (await columnsOf?.(written, { context, callbacks })) ?? [];

  if (!context || !joined.length) {
    return { context, callbacks };
  }

  const columns = new Map([
    ...joined.map((column) => [column.name, column] as const),
    ...context.columns,
  ]);

  return {
    context: { ...context, columns },
    callbacks: callbacks?.getByType && {
      ...callbacks,
      getByType: withJoined(callbacks.getByType, joined, describeShared?.(), context),
    },
    shared: new Set(joined.map(({ name }) => name).filter((name) => context.columns.has(name))),
  };
};
