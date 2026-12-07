/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { getMockCallbacks, mockContext } from '../../../../__tests__/commands/context_fixtures';
import type { OfferContext } from '../../offer/offer';
import { listOf, slot } from '../../types';
import { offerColumns, takesMoreColumns } from './offer';

const columns = listOf(slot('column', { types: ['double'] }), { unique: true });
const afterWord = [{ kind: 'end' } as const];

const at = (typed: string, written: string[] = []): OfferContext =>
  ({
    context: mockContext,
    callbacks: getMockCallbacks(),
    cursor: {
      tokens: [],
      position: typed ? 'in_word' : 'at_start',
      word: typed ? { text: typed, start: 0, end: typed.length } : undefined,
    },
    references: {
      valueOf: () => undefined,
      writtenFor: () => written.map((expression) => ({ expression })),
      isEmptyBesidesCursor: () => true,
    },
  }) as unknown as OfferContext;

const offered = (typed: string, written: string[] = [], endsItem = true) =>
  offerColumns(
    columns,
    { kind: 'slot', slot: columns, listed: [], endsItem, afterWord },
    at(typed, written)
  );

describe('the columns a slot takes', () => {
  it('are the ones of its types, each written as an item of a list where it ends one', async () => {
    const texts = (await offered('')).items.map(({ text }) => text);

    expect(texts).toContain('doubleField');
    expect(texts).not.toContain('keywordField');
    expect((await offered('', [], false)).items.map(({ text }) => text)).toContain('doubleField ');
  });

  it('leave out the ones listed anywhere in the command, where each is listed once', async () => {
    const texts = (await offered('', ['doubleField'])).items.map(({ text }) => text);

    expect(texts).not.toContain('doubleField');
  });

  it('come with what follows once a column is typed in full: it is one the editor knows', async () => {
    expect((await offered('doubleField')).afterWord).toBe(afterWord);
    expect((await offered('doubleF')).afterWord).toBeUndefined();
  });

  it('can take another one while a column is left to list', async () => {
    const all = (await offered('')).items.map(({ label }) => label);

    expect(await takesMoreColumns(columns, at('', ['doubleField']))).toBe(true);
    expect(await takesMoreColumns(columns, at('', all))).toBe(false);
    // Where a column can be listed more than once, there is always one to list.
    expect(await takesMoreColumns(listOf(slot('column')), at('', all))).toBe(true);
  });
});
