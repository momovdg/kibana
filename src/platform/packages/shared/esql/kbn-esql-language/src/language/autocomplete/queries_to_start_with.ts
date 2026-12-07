/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { EsqlQuery } from '@elastic/esql';
import type { ESQLCallbacks } from '@kbn/esql-types';
import { getRecommendedQueriesSuggestionsFromStaticTemplates } from '../../commands/registry/options/recommended_queries';
import type { ISuggestionItem } from '../../commands/registry/types';
import { getColumnsByTypeRetriever } from '../shared/columns_retrieval_helpers';
import { getFromCommandHelper } from '../shared/resources_helpers';
import { mapRecommendedQueriesFromExtensions } from './recommended_queries_helpers';
import { ReplacementRangeStrategyKind } from './utils/prefix_range';

/**
 * The whole queries the editor recommends where no command is written yet: those Kibana has
 * for the source a query would read by default, then the ones every source has. Each takes
 * the place of all that is written. The queries to go on with, once a source is written, are
 * offered by the source itself.
 */
export const getQueriesToStartWith = async (
  innerText: string,
  resourceRetriever?: ESQLCallbacks
): Promise<ISuggestionItem[]> => {
  const fromCommand = await getFromCommandHelper(resourceRetriever);
  const { getColumnsByType } = getColumnsByTypeRetriever(
    EsqlQuery.fromSrc(fromCommand).ast,
    innerText,
    resourceRetriever
  );
  const { recommendedQueries } = (await resourceRetriever?.getEditorExtensions?.(
    `${fromCommand} `
  )) ?? { recommendedQueries: [] };

  return [
    ...mapRecommendedQueriesFromExtensions(recommendedQueries),
    ...(await getRecommendedQueriesSuggestionsFromStaticTemplates(getColumnsByType, fromCommand)),
  ].map((suggestion) => ({
    ...suggestion,
    replacementRangeStrategy: { kind: ReplacementRangeStrategyKind.ROOT_QUERY as const },
  }));
};
