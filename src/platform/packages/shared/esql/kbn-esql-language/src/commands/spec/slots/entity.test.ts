/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { mockContext } from '../../../__tests__/commands/context_fixtures';
import type { ICommandContext } from '../../registry/types';
import type { OfferContext } from '../offer';
import { slot } from '../types';
import { entityOf, nameOf, offerEntities } from './entity';

const policySlot = slot('entity', { entity: 'policy' });

const at = (typed: string, context: ICommandContext = mockContext): OfferContext =>
  ({
    context,
    cursor: {
      position: typed ? 'in_word' : 'at_start',
      word: typed ? { text: typed, start: 0, end: typed.length } : undefined,
    },
  }) as OfferContext;

const labelsAt = async (typed: string, context?: ICommandContext) =>
  (await offerEntities(policySlot, {}, at(typed, context))).map(({ label }) => label);

describe('the entities a slot takes', () => {
  const names = [...(mockContext.policies?.keys() ?? [])];

  it('are the ones there are, each followed by a space', async () => {
    expect(names.length).toBeGreaterThan(0);
    expect(await labelsAt('')).toEqual(names);
    expect(
      (await offerEntities(policySlot, {}, at(''))).every(({ text }) => text.endsWith(' '))
    ).toBe(true);
  });

  it('are offered while a name is typed: the editor filters by it', async () => {
    expect(await labelsAt('pol')).toEqual(names);
  });

  it('give way to what can be written before a name, once its first character is typed', async () => {
    expect(await labelsAt('_')).toEqual(['_any', '_coordinator', '_remote']);
    expect(await labelsAt('_CO')).toEqual(['_any', '_coordinator', '_remote']);
  });

  it('come back once what is before the name is written', async () => {
    expect(await labelsAt('_any:')).toEqual(names);
    expect(await labelsAt('_any:pol')).toEqual(names);
  });

  it('are replaced by a way to make one where there is none', async () => {
    const [only, ...others] = await offerEntities(
      policySlot,
      {},
      at('', { ...mockContext, policies: new Map() })
    );

    expect(others).toEqual([]);
    expect(only.command?.id).toBe('esql.policies.create');
  });
});

describe('what the editor knows of a policy that is written', () => {
  const { fieldsOf, describeMatch } = entityOf('policy');
  const written = (text: string) => nameOf('policy', text);
  const [name] = [...(mockContext.policies?.keys() ?? [])];
  const known = mockContext.policies?.get(name);

  it('is its fields, whatever is written before its name or around it', async () => {
    expect(fieldsOf(written(name), mockContext)).toEqual(known?.enrichFields);
    expect(fieldsOf(written(`_ANY:${name}`), mockContext)).toEqual(known?.enrichFields);
    expect(fieldsOf(written(`"${name}"`), mockContext)).toEqual(known?.enrichFields);
  });

  it('is the field it is matched on', async () => {
    expect(describeMatch(name, mockContext)).toContain(known?.matchField);
  });

  it('is nothing where the policy is not a known one', async () => {
    expect(fieldsOf('unknown', mockContext)).toBeUndefined();
    // What is before the colon is no mode of a policy: it is a part of the name.
    expect(written(`_else:${name}`)).toBe(`_else:${name}`);
    expect(describeMatch('unknown', mockContext)).toBeUndefined();
  });
});

describe('the indices to look rows up in', () => {
  const indexSlot = slot('entity', { entity: 'lookupIndex' });
  const joinSources = [{ name: 'join_index', mode: 'lookup', aliases: ['join_alias'] }];
  const offered = async (typed: string, canCreate: boolean) =>
    (
      await offerEntities(
        indexSlot,
        {},
        {
          ...at(typed, { ...mockContext, joinSources }),
          callbacks: { canCreateLookupIndex: async () => canCreate },
        }
      )
    ).map(({ label }) => label);

  it('are the indices and their other names', async () => {
    expect(await offered('', false)).toEqual(['join_index', 'join_alias']);
  });

  it('come with a way to make one of the name being typed, where the user can', async () => {
    expect(await offered('new_one', true)).toEqual([
      'Create lookup index "new_one"',
      'join_index',
      'join_alias',
    ]);
    expect(await offered('_coordinator:new_one', true)).toContain('Create lookup index "new_one"');
  });

  it('do not come with it where an index has that name already, under any of its names', async () => {
    expect(await offered('join_alias', true)).not.toContain('Create lookup index "join_alias"');
  });

  it('are no longer offered once the name of one is typed in full', async () => {
    expect(await offered('join_index', false)).toEqual([]);
    expect(await offered('JOIN_INDEX', false)).toEqual([]);
    expect(await offered('_coordinator:join_index', false)).toEqual([]);
  });

  it('are each written as a value is, their other names too', async () => {
    const texts = (await offerEntities(indexSlot, {}, at('', { ...mockContext, joinSources }))).map(
      ({ text }) => text
    );

    expect(texts).toEqual(['join_index ', 'join_alias ']);
  });
});
