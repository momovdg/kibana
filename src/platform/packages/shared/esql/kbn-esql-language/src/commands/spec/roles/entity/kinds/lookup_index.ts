/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { i18n } from '@kbn/i18n';
import { SOURCES_TYPES } from '@kbn/esql-types';
import type { ESQLFieldWithMetadata, IndexAutocompleteItem } from '@kbn/esql-types';
import { SuggestionCategory } from '../../../../../language/autocomplete/utils/sorting/types';
import { COORDINATOR_LOOKUP_JOIN_PREFIX } from '../../../../definitions/constants';
import { getLookupIndexCreateSuggestion } from '../../../../definitions/utils/autocomplete/helpers';
import { getQueryThatReadsIndex } from '../../../../definitions/utils/sources';
import type { ISuggestionItem } from '../../../../registry/types';
import type { EntityEnv, EntityKindDefinition } from './types';

const ALIAS = i18n.translate('esqlLanguage.esql.autocomplete.specialIndexes.indexType.alias', {
  defaultMessage: 'Alias',
});

const buildName = (name: string, detail: string): ISuggestionItem => ({
  label: name,
  text: name,
  kind: 'Issue',
  detail,
});

/** The indices by their names, then by their other names. */
const buildIndices = (indices: IndexAutocompleteItem[]): ISuggestionItem[] => [
  ...indices.map(({ name, mode }) => buildName(name, mode ?? SOURCES_TYPES.INDEX)),
  ...indices.flatMap(({ aliases = [] }) => aliases.map((alias) => buildName(alias, ALIAS))),
];

/** The item that makes an index of the name being typed, where the user can and none has it. */
const buildCreateIndex = async ({ context, callbacks, typed = '' }: EntityEnv) => {
  const exists = context?.joinSources?.some(
    (index) => index.name === typed || index.aliases.includes(typed)
  );
  const canCreate = (await callbacks?.canCreateLookupIndex?.(typed)) ?? false;

  return canCreate && !exists ? [getLookupIndexCreateSuggestion(typed)] : [];
};

/** An index to look rows up in: its columns are read next to those of the query. */
export const lookupIndex: EntityKindDefinition<'lookupIndex'> = {
  load: async ({ getJoinIndices }) =>
    getJoinIndices ? { joinSources: (await getJoinIndices())?.indices ?? [] } : {},
  list: async (env) => ({
    entities: buildIndices(env.context?.joinSources ?? []),
    actions: await buildCreateIndex(env),
  }),
  names: {
    exists: (name, { context }) =>
      buildIndices(context?.joinSources ?? []).some(
        ({ label }) => label.toLocaleLowerCase() === name.toLocaleLowerCase()
      ),
  },
  // The index of the coordinating cluster is asked for with a prefix that is no part of its name.
  qualifiers: { names: [COORDINATOR_LOOKUP_JOIN_PREFIX] },
  // What the editor gives for a query on an index is its fields.
  columnsOf: async (name, { callbacks }) =>
    ((await callbacks?.getColumnsForQuery?.(getQueryThatReadsIndex(name))) ??
      []) as ESQLFieldWithMetadata[],
  shared: () => ({
    note: i18n.translate('esqlLanguage.esql.autocomplete.join.commonFieldNote', {
      defaultMessage: '(common field)',
    }),
    category: SuggestionCategory.LOOKUP_COMMON_FIELD,
    documentation: {
      value: i18n.translate('esqlLanguage.esql.autocomplete.join.sharedField', {
        defaultMessage: 'Field shared between the source and the lookup index',
      }),
    },
  }),
};
