/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ESQLCallbacks } from '@kbn/esql-types';
import type { LicenseType } from '@kbn/licensing-types';
import type { GetColumnsByTypeFn } from '../../commands/registry/types';
import { getColumnsByTypeRetriever, type ColumnsMap } from '../shared/columns_retrieval_helpers';
import { getQueryForFields } from '../shared/get_query_for_fields';
import type { QueryAtCursor } from './query_at_cursor';

/** Asks once, at the first call: the calls after it get the same answer. */
const once = <T>(ask: () => T): (() => T) => {
  let answer: { value: T } | undefined;

  return () => (answer ??= { value: ask() }).value;
};

/**
 * What Kibana provides for a query: the license, the product, the columns of the query and
 * the controls. Each is asked for when a place needs it, and once.
 */
export type KibanaResources = ReturnType<typeof kibanaResourcesFor>;

export const kibanaResourcesFor = (
  { innerText, astContext, completedHeader }: QueryAtCursor,
  callbacks?: ESQLCallbacks
) => {
  const columns = once(() =>
    getColumnsByTypeRetriever(
      // The fields of the query the cursor is in, with the header commands completed before it.
      getQueryForFields(innerText, { ...astContext.astForContext, header: completedHeader }),
      innerText,
      callbacks
    )
  );
  const getColumnsByType: GetColumnsByTypeFn = (...args) => columns().getColumnsByType(...args);
  const columnMap = once((): Promise<ColumnsMap> => columns().getColumnMap());

  return {
    callbacks,
    getActiveProduct: () => callbacks?.getActiveProduct?.(),
    /** Whether the license covers the one that is asked for; undefined where none is known. */
    getLicenseCheck: once(async () => {
      const license = await callbacks?.getLicense?.();

      return license && ((required: LicenseType) => license.hasAtLeast(required));
    }),
    getColumnsByType,
    getColumnMap: columnMap,
    supportsControls: () => callbacks?.canSuggestVariables?.() ?? false,
    getVariables: () => callbacks?.getVariables?.(),
  };
};
