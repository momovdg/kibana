/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { i18n } from '@kbn/i18n';
import { SuggestionCategory } from '../../../../../language/autocomplete/utils/sorting/types';
import { ENRICH_MODES } from '../../../../definitions/policy_modes';
import { getSafeInsertText } from '../../../../definitions/utils/autocomplete/helpers';
import type { ESQLPolicy, ICommandContext, ISuggestionItem } from '../../../../registry/types';
import type { EntityKindDefinition } from './types';

const find = (name: string, context: ICommandContext | undefined): ESQLPolicy | undefined =>
  context?.policies?.get(name);

const buildPolicy = ({ name, sourceIndices }: ESQLPolicy): ISuggestionItem => ({
  label: name,
  text: getSafeInsertText(name, { dashSupported: true }),
  kind: 'Class',
  detail: i18n.translate('esqlLanguage.esql.autocomplete.policyDefinition', {
    defaultMessage: `Policy defined on {count, plural, one {index} other {indices}}: {indices}`,
    values: { count: sourceIndices.length, indices: sourceIndices.join(', ') },
  }),
  category: SuggestionCategory.VALUE,
});

const buildCreatePolicy = (): ISuggestionItem => ({
  label: i18n.translate('esqlLanguage.esql.autocomplete.noPoliciesLabel', {
    defaultMessage: 'No available policy',
  }),
  text: '',
  kind: 'Issue',
  detail: i18n.translate('esqlLanguage.esql.autocomplete.noPoliciesLabelsFound', {
    defaultMessage: 'Click to create',
  }),
  category: SuggestionCategory.CUSTOM_ACTION,
  command: {
    id: 'esql.policies.create',
    title: i18n.translate('esqlLanguage.esql.autocomplete.createNewPolicy', {
      defaultMessage: 'Click to create',
    }),
  },
});

const buildModes = (): ISuggestionItem[] =>
  ENRICH_MODES.map(({ name, description }) => ({
    label: `_${name}`,
    text: `_${name}:$0`,
    asSnippet: true,
    kind: 'Reference',
    detail: i18n.translate('esqlLanguage.esql.definitions.ccqModeDoc', {
      defaultMessage: 'Cross-cluster query mode - ${description}',
      values: { description },
    }),
    // Listed after the policies.
    category: SuggestionCategory.COMMAND_MODIFIER,
  }));

/** An enrich policy: its fields are the ones it adds, and it is matched on its match field. */
export const policy: EntityKindDefinition<'policy'> = {
  load: async ({ getPolicies }) =>
    getPolicies
      ? { policies: new Map(((await getPolicies()) ?? []).map((found) => [found.name, found])) }
      : {},
  list: ({ context }) => {
    const entities = [...(context?.policies?.values() ?? [])].map(buildPolicy);

    // Where there is none, the editor offers to make one.
    return { entities, actions: entities.length ? [] : [buildCreatePolicy()] };
  },
  names: { exists: (name, { context }) => find(name, context) !== undefined },
  // Where the enrich takes place across clusters: its mode.
  qualifiers: { names: ENRICH_MODES.map(({ name }) => `_${name}`), items: buildModes },
  fieldsOf: (name, context) => find(name, context)?.enrichFields,
  describeMatch: (name, context) => {
    const found = find(name, context);

    return (
      found &&
      i18n.translate('esqlLanguage.esql.autocomplete.matchingFieldDefinition', {
        defaultMessage: `Use to match on {matchingField} on the policy`,
        values: { matchingField: found.matchField },
      })
    );
  },
};
