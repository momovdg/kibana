/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { SOURCES_TYPES } from '@kbn/esql-types';
import type { ISuggestionItem } from '../../../../registry/types';
import { ReplacementRangeStrategyKind } from '../../../../../language/autocomplete/utils/prefix_range';
import {
  buildDatasetsDefinitions,
  buildNamedSubqueriesDefinitions,
  buildSourcesDefinitions,
  buildViewsDefinitions,
  getSourceSuggestions,
  removeSourceNameQuotes,
  sourceExists,
} from '../../../../definitions/utils/sources';
import { getIndicesBrowserSuggestion } from '../../../../definitions/utils/autocomplete/resource_browser_suggestions';
import { getRecommendedQueriesSuggestions } from '../../../../registry/options/recommended_queries';
import type { KnownOfQuery } from '../type';
import type { EntityEnv, EntityKindDefinition } from './types';

const NO_EXTENSIONS = { recommendedFields: [], recommendedQueries: [] };

/** What the editor recommends for the query as it is written. */
export const recommendedFor = async ({ callbacks, context, written = '' }: EntityEnv) =>
  (await callbacks?.resources?.getEditorExtensions?.(written)) ??
  context?.editorExtensions ??
  NO_EXTENSIONS;

/** A query to go on with starts on its own line: it takes the place of the space before it. */
export const onLineOfItsOwn = (items: ISuggestionItem[]): ISuggestionItem[] =>
  items.map((item) => ({
    ...item,
    replacementRangeStrategy: { kind: ReplacementRangeStrategyKind.TRAILING_WHITESPACE },
  }));

/** What a query can read from, by kind. A query in brackets with a name hides what has it. */
const visibleSources = (context: KnownOfQuery | undefined) => {
  const namedSubqueries = context?.namedSubqueries?.map(({ name }) => name) ?? [];
  const isVisible = ({ name }: { name: string }) => !namedSubqueries.includes(name);

  return {
    namedSubqueries,
    sources: (context?.entities?.source?.sources ?? []).filter(isVisible),
    views: (context?.entities?.source?.views ?? []).filter(isVisible),
    datasets: (context?.entities?.source?.datasets ?? []).filter(isVisible),
  };
};

/** The item that opens the browser of sources: where the editor has one, and nothing is typed. */
export const browseSources = async ({ context, callbacks, typed }: EntityEnv) => {
  const { source: sources, timeSeriesSource } = context?.entities ?? {};
  // The browser is told of the sources as the code the commands share reads them.
  const shown = context && {
    ...context,
    sources: sources?.sources ?? timeSeriesSource?.sources,
    timeSeriesSources: timeSeriesSource?.indices,
  };
  const item = typed ? undefined : await getIndicesBrowserSuggestion({ callbacks, context: shown });

  return item ? [item] : [];
};

const namesOf = (context: KnownOfQuery | undefined): Set<string> => {
  const { namedSubqueries, sources, views, datasets } = visibleSources(context);

  return new Set([...namedSubqueries, ...[...sources, ...views, ...datasets].map((s) => s.name)]);
};

/** The sources a group stands for, as the data streams of an integration. */
const insideOf = (name: string, context: KnownOfQuery | undefined) =>
  visibleSources(context).sources.find((source) => source.name === name)?.dataStreams;

/** What a query reads from: an index, a view, a dataset, or a query in brackets with a name. */
export const source: EntityKindDefinition<'source'> = {
  load: async ({ getSources, getViews, getDatasets }) => {
    const [sources, views, datasets] = await Promise.all([
      getSources?.(),
      getViews?.(),
      getDatasets?.(),
    ]);

    return {
      source: {
        ...(getSources && { sources: sources ?? [] }),
        ...(getViews && { views: views?.views ?? [] }),
        ...(getDatasets && { datasets: datasets?.datasets ?? [] }),
      },
    };
  },
  list: async (env) => {
    const { namedSubqueries, sources, views, datasets } = visibleSources(env.context);
    const indices = getSourceSuggestions(sources, []);
    const timeSeries = new Set(
      sources.filter(({ type }) => type === SOURCES_TYPES.TIMESERIES).map(({ name }) => name)
    );

    return {
      entities: [
        ...buildNamedSubqueriesDefinitions(namedSubqueries),
        ...indices,
        ...buildViewsDefinitions(views),
        ...buildDatasetsDefinitions(datasets),
      ],
      actions: await browseSources(env),
      readByOther: indices
        .filter(({ text }) => timeSeries.has(removeSourceNameQuotes(text)))
        .map(({ label }) => label),
    };
  },
  names: {
    exists: (name, { context }) => sourceExists(name, namesOf(context)),
    inside: (name, { context }) => {
      const dataStreams = insideOf(name, context);

      return (
        dataStreams &&
        buildSourcesDefinitions(dataStreams.map((stream) => ({ ...stream, isIntegration: false })))
      );
    },
  },
  thenOffers: async (env) =>
    onLineOfItsOwn(
      await getRecommendedQueriesSuggestions(await recommendedFor(env), env.callbacks?.getByType)
    ),
};
