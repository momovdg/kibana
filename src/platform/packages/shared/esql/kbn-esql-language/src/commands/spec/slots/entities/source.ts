/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { SOURCES_TYPES } from '@kbn/esql-types';
import { esqlCommandRegistry } from '../../../registry';
import type { ICommandContext, ISuggestionItem } from '../../../registry/types';
import { ReplacementRangeStrategyKind } from '../../../../language/autocomplete/utils/prefix_range';
import {
  buildDatasetsDefinitions,
  buildNamedSubqueriesDefinitions,
  buildSourcesDefinitions,
  buildViewsDefinitions,
  getSourceSuggestions,
  removeSourceNameQuotes,
  sourceExists,
} from '../../../definitions/utils/sources';
import { getIndicesBrowserSuggestion } from '../../../definitions/utils/autocomplete/resource_browser_suggestions';
import { getRecommendedQueriesSuggestions } from '../../../registry/options/recommended_queries';
import type { EntityEnv, EntityKindDefinition } from './types';

const NO_EXTENSIONS = { recommendedFields: [], recommendedQueries: [] };

/**
 * What the editor recommends for the query as it is written: asked for once the query has
 * what it reads from, and not before.
 */
export const recommendedFor = async ({ callbacks, context, written = '' }: EntityEnv) =>
  (await callbacks?.resources?.getEditorExtensions?.(written)) ??
  context?.editorExtensions ??
  NO_EXTENSIONS;

/**
 * A query to go on with starts on a line of its own: it takes the place of the space that
 * is written before it, so the line it comes after does not end in one.
 */
export const onLineOfItsOwn = (items: ISuggestionItem[]): ISuggestionItem[] =>
  items.map((item) => ({
    ...item,
    replacementRangeStrategy: { kind: ReplacementRangeStrategyKind.TRAILING_WHITESPACE },
  }));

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

/** The command that reads time series, as it is written. */
const timeSeriesCommand = (): string | undefined =>
  esqlCommandRegistry.getTimeseriesCommandNames()[0]?.toUpperCase();

/**
 * What a query reads from: an index, a view, a dataset, or a query in brackets that was given
 * a name. An index that holds time series is read by the command for time series.
 */
export const source: EntityKindDefinition<'source'> = {
  load: async ({ getSources, getViews, getDatasets }) => {
    const [sources, views, datasets] = await Promise.all([
      getSources?.(),
      getViews?.(),
      getDatasets?.(),
    ]);

    return {
      ...(getSources && { sources: sources ?? [] }),
      ...(getViews && { views: views?.views ?? [] }),
      ...(getDatasets && { datasets: datasets?.datasets ?? [] }),
    };
  },
  list: async (env) => {
    const { namedSubqueries, sources, views, datasets } = visibleSources(env.context);
    const indices = getSourceSuggestions(sources, []);
    const timeSeries = new Set(
      sources.filter(({ type }) => type === SOURCES_TYPES.TIMESERIES).map(({ name }) => name)
    );
    const command = timeSeriesCommand();

    return {
      entities: [
        ...buildNamedSubqueriesDefinitions(namedSubqueries),
        ...indices,
        ...buildViewsDefinitions(views),
        ...buildDatasetsDefinitions(datasets),
      ],
      actions: await browseSources(env),
      ...(command && {
        readByOther: {
          command,
          names: indices
            .filter(({ text }) => timeSeries.has(removeSourceNameQuotes(text)))
            .map(({ label }) => label),
        },
      }),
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
  // The queries the editor recommends to go on with, once the query has what it reads from.
  thenOffers: async (env) =>
    onLineOfItsOwn(
      await getRecommendedQueriesSuggestions(await recommendedFor(env), env.callbacks?.getByType)
    ),
};
