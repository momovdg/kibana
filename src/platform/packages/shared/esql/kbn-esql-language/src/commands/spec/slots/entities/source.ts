/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ICommandContext, ISuggestionItem } from '../../../registry/types';
import {
  buildDatasetsDefinitions,
  buildNamedSubqueriesDefinitions,
  buildSourcesDefinitions,
  buildViewsDefinitions,
  getSourceSuggestions,
  sourceExists,
} from '../../../definitions/utils/sources';
import { getIndicesBrowserSuggestion } from '../../../definitions/utils/autocomplete/resource_browser_suggestions';
import { getRecommendedQueriesSuggestions } from '../../../registry/options/recommended_queries';
import type { EntityEnv, EntityKindDefinition } from './types';

const NO_EXTENSIONS = { recommendedFields: [], recommendedQueries: [] };

/** What a query can read from, by kind. A query in brackets with a name hides what has it. */
const visibleSources = (context: ICommandContext | undefined) => {
  const namedSubqueries = context?.namedSubqueries?.map(({ name }) => name) ?? [];
  const isVisible = ({ name }: { name: string }) => !namedSubqueries.includes(name);

  return {
    namedSubqueries,
    sources: (context?.sources ?? []).filter(isVisible),
    views: (context?.views ?? []).filter(isVisible),
    datasets: (context?.datasets ?? []).filter(isVisible),
  };
};

/** The item that opens the browser of sources: where the editor has one, and nothing is typed. */
export const browseSources = async ({ context, callbacks, typed }: EntityEnv) => {
  const item = typed ? undefined : await getIndicesBrowserSuggestion({ callbacks, context });

  return item ? [item] : [];
};

const namesOf = (context: ICommandContext | undefined): Set<string> => {
  const { namedSubqueries, sources, views, datasets } = visibleSources(context);

  return new Set([...namedSubqueries, ...[...sources, ...views, ...datasets].map((s) => s.name)]);
};

/** The sources a group stands for, as the data streams of an integration. */
const insideOf = (name: string, context: ICommandContext | undefined) =>
  visibleSources(context).sources.find((source) => source.name === name)?.dataStreams;

/**
 * What a query reads from: an index, a view, a dataset, or a query in brackets that was given
 * a name. Where it is the only one of its command, an index that is a time series comes with
 * the change of the command to the one that reads time series.
 */
export const source: EntityKindDefinition<'source'> = {
  list: async (env) => {
    const { context, listed = [], isOnly, written } = env;
    const { namedSubqueries, sources, views, datasets } = visibleSources(context);

    return {
      entities: [
        ...buildNamedSubqueriesDefinitions(namedSubqueries, listed),
        ...getSourceSuggestions(sources, listed, isOnly ? written : undefined),
        ...buildViewsDefinitions(views, listed),
        ...buildDatasetsDefinitions(datasets, listed),
      ].map((item): ISuggestionItem => ({ ...item, text: item.text.trim() })),
      actions: await browseSources(env),
    };
  },
  exists: (name, { context }) => sourceExists(name, namesOf(context)),
  inside: (name, { context }) => {
    const dataStreams = insideOf(name, context);

    return (
      dataStreams &&
      buildSourcesDefinitions(dataStreams.map((stream) => ({ ...stream, isIntegration: false })))
    );
  },
  // The queries the editor recommends to go on with, once the query has what it reads from.
  thenOffers: ({ context, callbacks }) =>
    getRecommendedQueriesSuggestions(
      context?.editorExtensions ?? NO_EXTENSIONS,
      callbacks?.getByType
    ),
};
