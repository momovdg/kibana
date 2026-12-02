/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { withAutoSuggest } from '../../definitions/utils/autocomplete/helpers';
import type { ISuggestionItem } from '../../registry/types';
import { format } from '../format';
import type { OfferContext } from '../offer';
import type { EntityKind, EntitySlot } from '../types';
import { lookupIndex } from './entities/lookup_index';
import { policy } from './entities/policy';
import type { EntityKindDefinition } from './entities/types';

/** What the editor knows of a kind of entity. */
export const entityOf = (kind: EntityKind): EntityKindDefinition => {
  switch (kind) {
    case 'policy':
      return policy;
    case 'lookupIndex':
      return lookupIndex;
  }
};

const QUALIFIER_END = ':';

/**
 * The entities of a kind, as the editor offers them, with what it can do there. Where the
 * word being typed starts as what can be written before a name, that is offered in its
 * place, until it is written.
 */
export const offerEntities = async (
  { entity }: EntitySlot,
  { context, callbacks, cursor: { word, position } }: OfferContext
): Promise<ISuggestionItem[]> => {
  const { list, qualifiers } = entityOf(entity);
  const typed = word?.text ?? '';

  if (qualifiers && typed.startsWith(qualifiers.startsWith) && !typed.includes(QUALIFIER_END)) {
    return qualifiers.items().map(withAutoSuggest);
  }

  const { entities, actions = [] } = await list({ context, callbacks, typed });

  return [
    ...actions,
    // What comes with a place for the cursor is written as it is.
    ...entities.map((item) => (item.asSnippet ? item : format(item, 'value', position))),
  ];
};
