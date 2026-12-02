/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ICommandCallbacks } from '../../registry/types';
import type { OfferContext } from '../offer';
import { slot } from '../types';
import { offerNewName } from './new_name';

const callbacks: ICommandCallbacks = { getSuggestedUserDefinedColumnName: () => 'col0' };

const context = { callbacks, cursor: { position: 'at_start' } } as OfferContext;

const textsOf = (...args: Parameters<typeof offerNewName>) =>
  offerNewName(...args).map(({ text }) => text);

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
    expect(textsOf(named, '=', context)).toEqual(['changePointType = ']);
  });
});
