/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ISuggestionItem } from '../../registry/types';
import type { OfferContext, SlotOffer } from '../offer';
import type { ExpectedSlot } from '../reading';
import type { SlotNode, SlotOf, SlotRole } from '../slot_types';
import { offerColumns, takesMoreColumns } from './column';
import { offerConstants } from './constant';
import { offerEmbedded } from './embedded';
import { offerAfterEntity, offerEntities, takesMoreEntities } from './entity_offer';
import { offerExpression } from './expression';
import { offerMap } from './map';
import { offerNewName } from './new_name';
import { offerAfterSubquery, offerSubquery } from './subquery';

/** What a role says of its slots, for the code that offers what a spec allows. */
interface RoleOffers<Slot extends SlotNode> {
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
}

type Roles = { [Role in SlotRole]: RoleOffers<SlotOf<Role>> };

// Read when asked for: the roles are not all loaded when this file is.
const roles = (): Roles => ({
  column: { offer: offerColumns, takesMore: takesMoreColumns },
  constant: { offer: offerConstants },
  embedded: { offer: offerEmbedded },
  entity: { offer: offerEntities, takesMore: takesMoreEntities, atEnd: offerAfterEntity },
  expression: { offer: offerExpression },
  map: { offer: offerMap },
  newName: { offer: offerNewName },
  subquery: { offer: offerSubquery, atEnd: offerAfterSubquery },
});

// A slot is asked through its own role: the two are told apart together, by the role.
const roleOf = (slot: SlotNode) => roles()[slot.role] as RoleOffers<SlotNode>;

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
