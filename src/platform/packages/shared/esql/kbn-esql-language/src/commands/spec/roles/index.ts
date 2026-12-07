/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ISuggestionItem } from '../../registry/types';
import type { OfferContext, SlotOffer } from '../offer/offer';
import { readBracketed } from '../read/read_bracketed';
import { readEmbedded, readExpression, readValue } from '../read/read_slot';
import type { Expected, ExpectedSlot, Reading, WrittenValue } from '../read/reading';
import type { KindAsked, SlotNode, SlotOf, SlotRole } from './types';
import type { SpecToken } from '../read/tokens';
import { canBeColumn, canBeConstant, canBeName } from '../read/value_rules';
import { isKnownColumn, offerColumns, takesMoreColumns } from './column/offer';
import { offerConstants } from './constant/offer';
import { offerEmbedded } from './embedded/offer';
import { offerAfterEntity, offerEntities, takesMoreEntities } from './entity/offer';
import { offerExpression } from './expression/offer';
import { kindsOfMap, offerMap } from './map/offer';
import { offerNewName } from './new_name/offer';
import { offerAfterSubquery, offerSubquery } from './subquery/offer';

/*
 * What each role says of its slots, in one place: how one is read, what its value can be made
 * of, what fits it, and what it offers. The code that reads a spec and the code that offers
 * what it allows both ask here, and neither knows a role.
 */

/** What a reading is asked with, to tell whether a written value fits its slot. */
type Asked = Pick<OfferContext, 'references' | 'context'>;

/** What a role says of its slots. */
interface RoleDefinition<Slot extends SlotNode> {
  /** Each way a slot can be read where the text is. */
  read: (slot: Slot, reading: Reading) => Reading[];
  /** Whether some tokens written against each other can be its value: any can, by default. */
  canBeValue?: (slot: Slot, tokens: SpecToken[]) => boolean;
  /**
   * A word of the spec that the grammar reads as a name is no value of it, where this is
   * false: by default it can be, as the name of a column.
   */
  readsWordsAsValues?: false;
  /** Whether a list of them takes nothing more, given what is listed. */
  isListClosed?: (slot: Slot, listed: string[]) => boolean;
  /**
   * Whether a written value can be what the slot takes. It tells apart two forms that start
   * the same way, as `name = value` and `value`. By default it can.
   */
  fits?: (value: WrittenValue, asked: Asked) => boolean;
  /**
   * Whether the code that offers the slot reads the text itself, so that it can go on where
   * the lexer made no token of what is written, as inside a quote that is open.
   */
  readsText?: (slot: Slot, expected: ExpectedSlot) => boolean;
  /** What the slot offers at the cursor. */
  offer: (
    slot: Slot,
    expected: ExpectedSlot,
    context: OfferContext
  ) => SlotOffer | Promise<SlotOffer>;
  /** Whether a list can take another one: where the role cannot tell, it can. */
  takesMore?: (slot: Slot, context: OfferContext) => boolean | Promise<boolean>;
  /** What the editor proposes at the end of a command that ends after one. */
  atEnd?: (slot: Slot, context: OfferContext) => Promise<ISuggestionItem[]>;
  /** The kinds of entity it names: what each knows is asked for before the command is read. */
  kinds?: (slot: Slot) => KindAsked[];
}

type Roles = { [Role in SlotRole]: RoleDefinition<SlotOf<Role>> };

const readOne =
  (read: (slot: SlotNode, reading: Reading) => Reading) =>
  (slot: SlotNode, reading: Reading): Reading[] => [read(slot, reading)];

// Read when asked for: the roles are not all loaded when this file is.
const roles = (): Roles => ({
  column: {
    read: readOne(readValue),
    canBeValue: (_slot, tokens) => canBeColumn(tokens),
    // A list of columns that is `*` alone has nothing after that `*`.
    isListClosed: ({ list }, listed) => list?.wildcard === 'alone' && listed.includes('*'),
    // A column is one the slot can read.
    fits: ({ slot, text }, asked) => isKnownColumn(slot, text, asked),
    offer: offerColumns,
    takesMore: takesMoreColumns,
  },
  constant: {
    read: readOne(readValue),
    canBeValue: canBeConstant,
    readsWordsAsValues: false,
    // One whose values are texts: a text can be chosen while its quote is open.
    readsText: ({ valuesBy }) => valuesBy !== undefined,
    offer: offerConstants,
  },
  embedded: {
    read: readOne(readEmbedded),
    readsText: () => true,
    offer: offerEmbedded,
  },
  entity: {
    read: readOne(readValue),
    // Entities that are listed in one text: one can be chosen while its quote is open.
    readsText: ({ inOneText }) => inOneText === true,
    offer: offerEntities,
    takesMore: takesMoreEntities,
    atEnd: offerAfterEntity,
    kinds: ({ entity }) => [{ kind: entity }],
  },
  expression: {
    read: readExpression,
    readsText: () => true,
    offer: offerExpression,
  },
  map: {
    read: readOne((slot, reading) => readBracketed(slot, '{', reading)),
    readsText: () => true,
    offer: offerMap,
    kinds: kindsOfMap,
  },
  newName: {
    read: readOne(readValue),
    canBeValue: (_slot, tokens) => canBeName(tokens),
    // A new name is not one that what it names could read.
    fits: ({ text, naming }, asked) => !isKnownColumn(naming, text, asked),
    offer: offerNewName,
  },
  subquery: {
    read: readOne((slot, reading) => readBracketed(slot, '(', reading)),
    // One whose inside is offered, once it is opened: the command the cursor is in reads it.
    // Before that, nothing of it is written to read.
    readsText: ({ continues }, { start }) => continues !== undefined && start !== undefined,
    offer: offerSubquery,
    atEnd: offerAfterSubquery,
    kinds: ({ standsFor }) => (standsFor ? [{ kind: standsFor }] : []),
  },
});

// A slot is asked through its own role: the two are told apart together, by the role.
const roleOf = (slot: SlotNode) => roles()[slot.role] as RoleDefinition<SlotNode>;

/** A slot, each way it can be read. */
export const readSlot = (slot: SlotNode, reading: Reading): Reading[] =>
  roleOf(slot).read(slot, reading);

/** Whether some tokens written against each other can be the value of a slot. */
export const canBeValue = (slot: SlotNode, tokens: SpecToken[]): boolean =>
  roleOf(slot).canBeValue?.(slot, tokens) ?? true;

/** Whether a word of the spec that the grammar reads as a name can be the value of a slot. */
export const readsWordsAsValues = (slot: SlotNode): boolean =>
  roleOf(slot).readsWordsAsValues !== false;

/** Whether a list of a slot takes nothing more, given what is listed. */
export const isListClosed = (slot: SlotNode, listed: string[]): boolean =>
  roleOf(slot).isListClosed?.(slot, listed) ?? false;

/** Whether a written value can be what its slot takes. */
export const fitsSlot =
  (asked: Asked) =>
  (value: WrittenValue): boolean =>
    roleOf(value.slot).fits?.(value, asked) ?? true;

/** Whether what is expected is a slot whose code reads the text itself. */
export const readsText = (expected: Expected): boolean =>
  expected.kind === 'slot' && (roleOf(expected.slot).readsText?.(expected.slot, expected) ?? false);

/** What a slot offers at the cursor. */
export const offerSlot = (expected: ExpectedSlot, context: OfferContext) =>
  roleOf(expected.slot).offer(expected.slot, expected, context);

/** Whether a list can take another item that starts with a slot. */
export const takesMore = async (slot: SlotNode, context: OfferContext): Promise<boolean> =>
  (await roleOf(slot).takesMore?.(slot, context)) ?? true;

/** What the editor proposes at the end of a command that ends after a slot. */
export const offerAtEnd = async (
  slot: SlotNode | undefined,
  context: OfferContext
): Promise<ISuggestionItem[]> => (slot && (await roleOf(slot).atEnd?.(slot, context))) || [];

/** The kinds of entity a slot names. */
export const kindsOf = (slot: SlotNode): KindAsked[] => roleOf(slot).kinds?.(slot) ?? [];
