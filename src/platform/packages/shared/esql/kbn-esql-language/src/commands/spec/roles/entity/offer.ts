/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { withAutoSuggest } from '../../../definitions/utils/autocomplete/helpers';
import type { ISuggestionItem } from '../../../registry/types';
import { format, withSymbol } from '../../offer/format';
import type { OfferContext, SlotOffer } from '../../offer/offer';
import type { ExpectedSlot } from '../../read/reading';
import type { EntityKind, EntitySlot } from '../../types';
import type { EntityEnv } from './kinds/types';
import { QUALIFIER_END, entityOf, nameOf, qualifierOf } from './entity';
import { changingCommand } from './command';
import { isWrittenInOneText, offerInText, openTextAt } from './in_text';
import { offerAround } from '../typed_word';

/** What a kind of entity is asked with: what the editor knows, and what is typed of a name. */
export const envOf = (
  {
    context,
    callbacks,
    cursor,
    query,
    cursorPosition,
  }: Pick<OfferContext, 'context' | 'callbacks'> &
    Partial<Pick<OfferContext, 'cursor' | 'query' | 'cursorPosition'>>,
  kind?: EntityKind
): EntityEnv => ({
  context,
  callbacks,
  written: query?.substring(0, cursorPosition),
  typed: kind && cursor?.word ? nameOf(kind, cursor.word.text) : undefined,
});

/**
 * The entities written for a slot, wherever they are in the command. An entity is listed once:
 * no list of them takes one twice.
 */
const listedEntities = (slot: EntitySlot, { references }: OfferContext): string[] =>
  references.writtenFor(slot).map(({ expression }) => nameOf(slot.entity, expression));

/** The entities of a kind that a list of them can still take. */
const leftToList = async (slot: EntitySlot, context: OfferContext) => {
  const listed = listedEntities(slot, context);
  const offered = await entityOf(slot.entity).list(envOf(context, slot.entity));
  const isListed = ({ label, text }: ISuggestionItem) =>
    [label, text].some((name) => listed.includes(nameOf(slot.entity, name)));

  return { ...offered, entities: offered.entities.filter((item) => !isListed(item)) };
};

/**
 * The entities of a kind, as the editor offers them, with what it can do there. While the
 * word being typed can still become what is written before a name, that is offered in its
 * place. A name typed in full that the kind knows comes with what follows it, or with what it
 * stands for where it is a group.
 */
export const offerEntities = async (
  slot: EntitySlot,
  { followedBy, afterWord, endsItem }: ExpectedSlot,
  context: OfferContext
): Promise<SlotOffer> => {
  if (slot.inOneText) {
    const inText = openTextAt(context);

    // A list written as one text goes on inside its quotes, and nowhere else.
    if (inText || isWrittenInOneText(slot, context)) {
      const left = inText ? (await leftToList(slot, context)).entities : [];

      return { items: inText ? offerInText(left, inText, context) : [] };
    }
  }

  const { word, position } = context.cursor;
  const { qualifiers, names } = entityOf(slot.entity);
  const env = envOf(context, slot.entity);
  const typed = word?.text ?? '';
  // A name takes the place of what is typed of it: what is written before a name stays.
  const nameStart = word && word.start + qualifierOf(slot.entity, typed).length;
  const afterQualifier = (item: ISuggestionItem): ISuggestionItem =>
    word && nameStart !== word.start
      ? { ...item, rangeToReplace: { start: nameStart ?? 0, end: context.cursorPosition } }
      : item;
  // What ends an item of a list is written as one: the comma that can follow sticks to it.
  const write = (item: ISuggestionItem) =>
    afterQualifier(format(item, endsItem ? 'listed' : 'value', position));
  const startsQualifier =
    typed !== '' &&
    !typed.includes(QUALIFIER_END) &&
    qualifiers?.names.some((name) => name.startsWith(typed.toLowerCase()));

  if (startsQualifier && qualifiers?.items) {
    return { items: qualifiers.items().map(withAutoSuggest) };
  }

  const isOneOfThem = env.typed !== undefined && names?.exists(env.typed, env) === true;
  const members = isOneOfThem ? names?.inside?.(env.typed ?? '', env) : undefined;

  if (members) {
    return { items: members.map(write) };
  }

  const { entities, actions = [], readByOther } = await leftToList(slot, context);
  const items = entities
    // What the choice of one does comes first: how it is written is added to it.
    .map((item) =>
      slot.readByCommand && readByOther?.includes(item.label)
        ? changingCommand(item, slot.readByCommand, context)
        : item
    )
    // One that is always followed by a symbol comes with it, as a name with its `=`.
    .map((item) => withSymbol(write(item), followedBy));
  const { items: named, afterWord: following } = offerAround(
    items,
    env.typed,
    isOneOfThem,
    afterWord
  );

  // What can be written before a name is listed after the names, where none is started: the
  // editor then shows it once what is typed can only be that.
  const before = word ? [] : (qualifiers?.items?.() ?? []).map(withAutoSuggest);

  return { items: [...(isOneOfThem ? [] : actions), ...named, ...before], afterWord: following };
};

/**
 * Whether a list of entities can take another one: one of them is not written yet. One that
 * is written as one text takes the next inside its quotes, not after them.
 */
export const takesMoreEntities = async (slot: EntitySlot, context: OfferContext) =>
  !isWrittenInOneText(slot, context) && (await leftToList(slot, context)).entities.length > 0;

/** What the editor proposes at the end of a command that ends after an entity of a kind. */
export const offerAfterKind = async (
  kind: EntityKind,
  context: OfferContext
): Promise<ISuggestionItem[]> => (await entityOf(kind).thenOffers?.(envOf(context))) ?? [];

export const offerAfterEntity = ({ entity }: EntitySlot, context: OfferContext) =>
  offerAfterKind(entity, context);
