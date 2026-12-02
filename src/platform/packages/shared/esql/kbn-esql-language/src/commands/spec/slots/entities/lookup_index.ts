/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { i18n } from '@kbn/i18n';
import type { ESQLFieldWithMetadata } from '@kbn/esql-types';
import { COORDINATOR_LOOKUP_JOIN_PREFIX } from '../../../definitions/constants';
import { getLookupIndexCreateSuggestion } from '../../../definitions/utils/autocomplete/helpers';
import { specialIndicesToSuggestions } from '../../../definitions/utils/sources';
import type { EntityEnv, EntityKindDefinition } from './types';

// The index of the coordinating cluster is asked for with a prefix that is no part of its name.
const QUALIFIER = `${COORDINATOR_LOOKUP_JOIN_PREFIX}:`;

const nameOf = (written: string): string =>
  written.startsWith(QUALIFIER) ? written.slice(QUALIFIER.length) : written;

/** The item that makes an index of the name being typed, where the user can and none has it. */
const buildCreateIndex = async ({ context, callbacks, typed = '' }: EntityEnv) => {
  const name = nameOf(typed);
  const exists = context?.joinSources?.some(
    (index) => index.name === name || index.aliases.includes(name)
  );
  const canCreate = (await callbacks?.canCreateLookupIndex?.(name)) ?? false;

  return canCreate && !exists ? [getLookupIndexCreateSuggestion(name)] : [];
};

/** An index to look rows up in: its columns are read next to those of the query. */
export const lookupIndex: EntityKindDefinition = {
  list: async (env) => {
    const { context, typed = '' } = env;
    const indices = specialIndicesToSuggestions(context?.joinSources ?? []);
    // Once the name of one is typed in full, the others are no longer offered in its place.
    const isOneOfThem = indices.some(
      ({ label }) => typed !== '' && label.toLocaleLowerCase() === typed.toLocaleLowerCase()
    );

    return { entities: isOneOfThem ? [] : indices, actions: await buildCreateIndex(env) };
  },
  // What the editor gives for a query on an index is its fields.
  columnsOf: async (written, { callbacks }) =>
    ((await callbacks?.getColumnsForQuery?.(`FROM ${nameOf(written)}`)) ??
      []) as ESQLFieldWithMetadata[],
  describeShared: () => ({
    note: i18n.translate('esqlLanguage.esql.autocomplete.join.commonFieldNote', {
      defaultMessage: '(common field)',
    }),
    documentation: i18n.translate('esqlLanguage.esql.autocomplete.join.sharedField', {
      defaultMessage: 'Field shared between the source and the lookup index',
    }),
  }),
};
