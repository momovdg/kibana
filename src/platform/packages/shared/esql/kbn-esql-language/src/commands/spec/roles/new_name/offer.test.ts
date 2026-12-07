/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { mockContext } from '../../../../__tests__/commands/context_fixtures';
import type { ICommandCallbacks } from '../../../registry/types';
import type { OfferContext } from '../../offer/offer';
import type { ExpectedSlot } from '../../read/reading';
import { slot } from '../../types';
import { offerNewName } from './offer';

const callbacks: ICommandCallbacks = { getSuggestedUserDefinedColumnName: () => 'col0' };

const context = { callbacks, cursor: { position: 'at_start' } } as OfferContext;

const textsOf = (
  slotNode: Parameters<typeof offerNewName>[0],
  followedBy: ',' | '=' | undefined,
  at: OfferContext
) =>
  offerNewName(slotNode, { kind: 'slot', slot: slotNode, listed: [], followedBy }, at).items.map(
    ({ text }) => text
  );

describe('a name for something new', () => {
  it('is one the editor makes up before an `=`, with that symbol', () => {
    expect(textsOf(slot('newName'), '=', context)).toEqual(['col0 = ']);
  });

  it('is left to the user where no `=` follows and the slot has no name to propose', () => {
    expect(textsOf(slot('newName'), undefined, context)).toEqual([]);
    expect(textsOf(slot('newName'), ',', context)).toEqual([]);
  });

  it('is the name of the slot where it has one, with the symbol that follows it', () => {
    const named = slot('newName', { suggestedName: 'changePointType' });

    expect(textsOf(named, ',', context)).toEqual(['changePointType, ']);
    expect(textsOf(named, undefined, context)).toEqual(['changePointType ']);
  });

  it('is there to be typed over where something is assigned to it', () => {
    const named = slot('newName', { suggestedName: 'user_agent' });
    const [item] = offerNewName(
      named,
      { kind: 'slot', slot: named, listed: [], followedBy: '=' },
      context
    ).items;

    expect(item).toMatchObject({ text: '${1:user_agent} = ', asSnippet: true });
  });

  describe('for a field of an entity', () => {
    const policy = slot('entity', { entity: 'policy' });
    const field = slot('column', { of: policy });
    const name = slot('newName');
    const expected: ExpectedSlot = {
      kind: 'slot',
      slot: name,
      listed: [],
      followedBy: '=',
      naming: field,
    };
    const getSuggestedUserDefinedColumnName = jest.fn(() => 'col0');
    const at = (written?: string) =>
      ({
        ...context,
        context: mockContext,
        callbacks: { getSuggestedUserDefinedColumnName },
        references: { writtenFor: () => [], valueOf: () => written },
      }) as unknown as OfferContext;
    const [known] = [...(mockContext.policies?.values() ?? [])];

    it('is made up so as to differ from the fields of that entity', () => {
      expect(offerNewName(name, expected, at(known.name)).items).toHaveLength(1);
      expect(getSuggestedUserDefinedColumnName).toHaveBeenCalledWith(known.enrichFields);
    });

    it('is not proposed while the entity is not a known one', () => {
      expect(offerNewName(name, expected, at('unknown')).items).toEqual([]);
      expect(offerNewName(name, expected, at()).items).toEqual([]);
    });
  });
});
