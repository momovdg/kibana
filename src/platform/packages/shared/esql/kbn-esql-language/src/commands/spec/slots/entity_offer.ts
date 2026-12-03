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
import type { OfferContext, SlotOffer } from '../offer';
import type { ExpectedSlot } from '../reading';
import type { EntityKind, EntitySlot } from '../types';
import type { EntityEnv } from './entities/types';
import { QUALIFIER_END, entityOf, nameOf } from './entity';

/** What a kind of entity is asked with, where the cursor is. */
const envAt = (slot: EntitySlot, { listed }: ExpectedSlot, context: OfferContext): EntityEnv => {
  const { query, cursorPosition, command, cursor, references } = context;
  const typed = cursor.word?.text ?? '';
  // The one being typed is the one the cursor is in: it is no other.
  const others = references.writtenFor(slot).length - (typed ? 1 : 0);
  // Nor is anything else written before it in the command.
  const isFirst = cursor.tokens.length === 0;

  return {
    context: context.context,
    callbacks: context.callbacks,
    typed: nameOf(slot.entity, typed),
    listed: listed.map((name) => nameOf(slot.entity, name)),
    isOnly: others <= 0 && isFirst,
    written: {
      textBeforeCursor: query.substring(0, cursorPosition),
      commandStart: command.location.min,
    },
  };
};

/**
 * The entities of a kind, as the editor offers them, with what it can do there. While the
 * word being typed can still become what is written before a name, that is offered in its
 * place. A name typed in full that the kind knows comes with what follows it, or with what it
 * stands for where it is a group.
 */
export const offerEntities = async (
  slot: EntitySlot,
  expected: ExpectedSlot,
  context: OfferContext
): Promise<SlotOffer> => {
  const { followedBy, afterWord = [], isRepeated } = expected;
  const { position } = context.cursor;
  // One of several is written as an item of a list is: the comma that can follow sticks to it.
  const spacedAs = isRepeated ? 'listed' : 'value';
  const { list, qualifiers, exists, inside } = entityOf(slot.entity);
  const env = envAt(slot, expected, context);
  const typed = context.cursor.word?.text ?? '';
  const startsQualifier =
    typed !== '' &&
    !typed.includes(QUALIFIER_END) &&
    qualifiers?.names.some((name) => name.startsWith(typed.toLowerCase()));

  if (startsQualifier && qualifiers?.items) {
    return { items: qualifiers.items().map(withAutoSuggest) };
  }
  if (env.typed && exists?.(env.typed, env)) {
    const members = inside?.(env.typed, env);

    return members
      ? { items: members.map((item) => format(item, spacedAs, position)) }
      : { items: [], afterWord };
  }

  const { entities, actions = [] } = await list(env);

  return {
    items: [
      ...actions,
      // One that is always followed by a symbol comes with it, as a name with its `=`.
      ...entities.map((item) => withSymbol(format(item, spacedAs, position), followedBy)),
    ],
  };
};

/**
 * Whether a list of entities can go on: one of them is not written yet. Where the editor
 * cannot tell, it can.
 */
export const hasMoreEntities = async (
  slot: EntitySlot,
  context: OfferContext
): Promise<boolean> => {
  const written = context.references.writtenFor(slot).map(({ expression }) => expression);
  const listed = [
    ...written,
    ...(context.wordTakenAsWritten ? [context.wordTakenAsWritten] : []),
  ].map((name) => nameOf(slot.entity, name));
  const { entities } = await entityOf(slot.entity).list({
    context: context.context,
    callbacks: context.callbacks,
    listed,
  });

  return entities.length > 0 || listed.length === 0;
};

/**
 * What the editor proposes at the end of a command that ends after an entity of a kind, or
 * after what stands for one.
 */
export const offerAfterEntity = async (
  kind: EntityKind,
  context: OfferContext
): Promise<ISuggestionItem[]> =>
  (await entityOf(kind).thenOffers?.({
    context: context.context,
    callbacks: context.callbacks,
  })) ?? [];
