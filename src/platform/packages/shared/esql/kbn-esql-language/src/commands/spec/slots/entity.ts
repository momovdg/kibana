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
import { format, withSymbol } from '../format';
import type { OfferContext } from '../offer';
import type { ExpectedSlot } from '../reading';
import type { EntityThatGives } from '../slot_types';
import type { EntityKind, EntitySlot } from '../types';
import { inferenceEndpoint } from './entities/inference_endpoint';
import { lookupIndex } from './entities/lookup_index';
import { policy } from './entities/policy';
import { setting } from './entities/setting';
import type { EntityKindDefinition } from './entities/types';

type Definitions = { [Kind in EntityKind]: EntityKindDefinition<Kind> };

// Read when asked for: the kinds are not all loaded when this file is.
const definitions = (): Definitions => ({ policy, lookupIndex, inferenceEndpoint, setting });

/** What the editor knows of a kind of entity: what that kind is said to be able to give. */
export const entityOf = <Kind extends EntityKind>(kind: Kind): Definitions[Kind] =>
  definitions()[kind];

// What is written before a name is followed by a colon, as in `_any:policy`.
const QUALIFIER_END = ':';

/**
 * The name of an entity that is written: without what can be written before a name of its
 * kind, and without the quotes it can be written in.
 */
export const nameOf = (kind: EntityKind, written: string): string => {
  const { qualifiers } = entityOf(kind);
  const end = written.indexOf(QUALIFIER_END);
  const isQualified = end > 0 && qualifiers?.names.includes(written.slice(0, end).toLowerCase());

  return (isQualified ? written.slice(end + 1) : written).replace(/"/g, '');
};

/**
 * The entities of a kind, as the editor offers them, with what it can do there. While the
 * word being typed can still become what is written before a name, that is offered in its
 * place.
 */
export const offerEntities = async (
  { entity }: EntitySlot,
  { followedBy }: Pick<ExpectedSlot, 'followedBy'>,
  { context, callbacks, cursor: { word, position } }: OfferContext
): Promise<ISuggestionItem[]> => {
  const { list, qualifiers } = entityOf(entity);
  const typed = word?.text ?? '';
  const startsQualifier =
    typed !== '' &&
    !typed.includes(QUALIFIER_END) &&
    qualifiers?.names.some((name) => name.startsWith(typed.toLowerCase()));

  if (startsQualifier && qualifiers?.items) {
    return qualifiers.items().map(withAutoSuggest);
  }

  const { entities, actions = [] } = await list({
    context,
    callbacks,
    typed: nameOf(entity, typed),
  });

  return [
    ...actions,
    // One that is always followed by a symbol comes with it, as a name with its `=`.
    ...entities.map((item) => withSymbol(format(item, 'value', position), followedBy)),
  ];
};

type Asked = Pick<OfferContext, 'references' | 'context'>;

/** The name written for the slot of an entity, wherever it is in the command. */
export const writtenEntity = (slot: EntitySlot, { references }: Asked): string | undefined => {
  const written = references.valueOf(slot);

  return written === undefined ? undefined : nameOf(slot.entity, written);
};

/** The fields of the entity written for a slot. None while it is not written, or not known. */
export const fieldsOfWritten = (slot: EntityThatGives<'fields'>, asked: Asked) => {
  const name = writtenEntity(slot, asked);

  return name === undefined ? undefined : entityOf(slot.entity).fieldsOf(name, asked.context);
};
