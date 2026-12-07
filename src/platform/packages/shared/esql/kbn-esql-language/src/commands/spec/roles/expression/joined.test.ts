/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ESQLFieldWithMetadata } from '@kbn/esql-types';
import { mockContext } from '../../../../__tests__/commands/context_fixtures';
import { SuggestionCategory } from '../../../../language/autocomplete/utils/sorting/types';
import type { ICommandCallbacks, ISuggestionItem } from '../../../registry/types';
import type { OfferContext } from '../../offer/offer';
import { slot } from '../../types';
import { joinWith } from './joined';

const given = (name: string, detail = ''): ISuggestionItem => ({
  label: name,
  text: name,
  kind: 'Variable',
  detail,
});

const field = (name: string, type: ESQLFieldWithMetadata['type'] = 'keyword') =>
  ({ name, type, userDefined: false }) as ESQLFieldWithMetadata;

const [ours] = [...mockContext.columns.keys()];

const index = slot('entity', { entity: 'lookupIndex' });

/**
 * The query has `ours` and `onlyOurs`; the index that is written has the columns given. None
 * is written where no name is given.
 */
const contextWith = (
  theirs: ESQLFieldWithMetadata[],
  written: string | null = 'join_index'
): OfferContext => {
  const callbacks: ICommandCallbacks = {
    getByType: jest.fn(async () => [given(ours, 'A field'), given('onlyOurs')]),
    getColumnsForQuery: jest.fn(async () => theirs),
  };
  const references = { writtenFor: () => [], valueOf: () => written ?? undefined };

  return { context: mockContext, callbacks, references } as unknown as OfferContext;
};

const columnsOf = async (scope: Awaited<ReturnType<typeof joinWith>>, type: string | string[]) =>
  (await scope.callbacks?.getByType?.(type)) ?? [];

describe('what an expression reads where it joins the query with an entity', () => {
  it('asks for the columns of the entity that is written, by its name alone', async () => {
    const context = contextWith([field('onlyTheirs')], '_coordinator:join_index');

    await joinWith(index, context);

    expect(context.callbacks?.getColumnsForQuery).toHaveBeenCalledWith('FROM "join_index"');
  });

  it('has the columns of the query, then those only the entity has', async () => {
    const scope = await joinWith(index, contextWith([field(ours), field('onlyTheirs')]));

    expect((await columnsOf(scope, 'any')).map(({ label }) => label)).toEqual([
      ours,
      'onlyOurs',
      'onlyTheirs',
    ]);
  });

  it('says of a column both have that it is shared, and leaves the others as they are', async () => {
    const scope = await joinWith(index, contextWith([field(ours), field('onlyTheirs')]));
    const [shared, onlyOurs] = await columnsOf(scope, 'any');

    expect(shared).toMatchObject({
      detail: 'A field (common field)',
      category: SuggestionCategory.LOOKUP_COMMON_FIELD,
    });
    expect(shared.documentation).toBeDefined();
    expect(onlyOurs).toEqual(given('onlyOurs'));
    expect([...(scope.shared ?? [])]).toEqual([ours]);
  });

  it('offers a column of the entity only where its type is asked for', async () => {
    const scope = await joinWith(
      index,
      contextWith([field('aKeyword'), field('aNumber', 'integer')])
    );
    const labels = (await columnsOf(scope, ['integer'])).map(({ label }) => label);

    expect(labels).toContain('aNumber');
    expect(labels).not.toContain('aKeyword');
  });

  it('knows the columns of the entity as columns, without hiding those of the query', async () => {
    const scope = await joinWith(index, contextWith([field(ours, 'integer'), field('onlyTheirs')]));

    expect(scope.context?.columns.get('onlyTheirs')).toMatchObject({ type: 'keyword' });
    expect(scope.context?.columns.get(ours)).toBe(mockContext.columns.get(ours));
  });

  it('is what the editor gives where the entity has no column, or is not written', async () => {
    const empty = contextWith([]);
    const notWritten = contextWith([field('onlyTheirs')], null);

    expect(await joinWith(index, empty)).toEqual({
      context: mockContext,
      callbacks: empty.callbacks,
    });
    expect(await joinWith(index, notWritten)).toEqual({
      context: mockContext,
      callbacks: notWritten.callbacks,
    });
    expect(notWritten.callbacks?.getColumnsForQuery).not.toHaveBeenCalled();
  });
});
