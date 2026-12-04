/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { withAutoSuggest } from '../../definitions/utils/autocomplete/helpers';
import { ReplacementRangeStrategyKind } from '../../../language/autocomplete/utils/prefix_range';
import type { ISuggestionItem } from '../../registry/types';
import { format, withSymbol } from '../format';
import type { OfferContext, SlotOffer } from '../offer';
import type { ExpectedSlot } from '../reading';
import type { EntityKind, EntitySlot } from '../types';
import type { EntityEnv } from './entities/types';
import { QUALIFIER_END, entityOf, nameOf } from './entity';
import { changingCommand } from './entity_command';
import { offerAround } from './typed_word';

/** What a kind of entity is asked with: what the editor knows, and what is typed of a name. */
export const envOf = (
  {
    context,
    callbacks,
    cursor,
  }: Pick<OfferContext, 'context' | 'callbacks'> & {
    cursor?: OfferContext['cursor'];
  },
  kind?: EntityKind
): EntityEnv => ({
  context,
  callbacks,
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

/** A list written in one text whose quote is still open: its items, and the one being typed. */
interface OpenText {
  listed: string[];
  typed: string;
}

const QUOTE = '"';

/** The text in a quote that is open at the cursor, right after what is read of the command. */
const openTextAt = ({ query, cursor, cursorPosition }: OfferContext): OpenText | undefined => {
  const last = cursor.tokens[cursor.tokens.length - 1];
  const unread = last ? query.slice(last.end, cursorPosition).trimStart() : '';

  if (!unread.startsWith(QUOTE)) {
    return undefined;
  }

  const items = unread.slice(QUOTE.length).split(',');

  return {
    listed: items.slice(0, -1).map((item) => item.trim()),
    typed: items[items.length - 1].trimStart(),
  };
};

/**
 * The entities a list in one text can still take, each as its name alone: it takes the place
 * of what is typed of it, and the text goes on after it.
 */
const offerInText = async (
  slot: EntitySlot,
  { listed, typed }: OpenText,
  context: OfferContext
): Promise<ISuggestionItem[]> => {
  const { entities } = await leftToList(slot, context);

  return entities
    .filter(({ label }) => !listed.includes(label))
    .map((item) => ({
      ...item,
      text: item.label,
      replacementRangeStrategy: {
        kind: ReplacementRangeStrategyKind.WHOLE_SCOPE,
        scopeText: typed,
        startOffset: context.cursorPosition - typed.length,
      },
    }));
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
  const inText = slot.inOneText && openTextAt(context);

  if (inText) {
    return { items: await offerInText(slot, inText, context) };
  }

  const { word, position } = context.cursor;
  const { qualifiers, names } = entityOf(slot.entity);
  const env = envOf(context, slot.entity);
  const typed = word?.text ?? '';
  // What ends an item of a list is written as one: the comma that can follow sticks to it.
  const write = (item: ISuggestionItem) => format(item, endsItem ? 'listed' : 'value', position);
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
      readByOther?.names.includes(item.label)
        ? changingCommand(item, readByOther.command, context)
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

  return { items: [...(isOneOfThem ? [] : actions), ...named], afterWord: following };
};

/** Whether a list is written as one text in quotes: its commas are in that text. */
const isInOneText = (slot: EntitySlot, { references }: OfferContext): boolean =>
  slot.inOneText === true &&
  references.writtenFor(slot).some(({ expression }) => expression.startsWith(QUOTE));

/**
 * Whether a list of entities can take another one: one of them is not written yet. One that
 * is written as one text takes the next inside its quotes, not after them.
 */
export const takesMoreEntities = async (slot: EntitySlot, context: OfferContext) =>
  !isInOneText(slot, context) && (await leftToList(slot, context)).entities.length > 0;

/** What the editor proposes at the end of a command that ends after an entity of a kind. */
export const offerAfterKind = async (
  kind: EntityKind,
  context: OfferContext
): Promise<ISuggestionItem[]> => (await entityOf(kind).thenOffers?.(envOf(context))) ?? [];

export const offerAfterEntity = ({ entity }: EntitySlot, context: OfferContext) =>
  offerAfterKind(entity, context);
