/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { mockContext } from '../../../../__tests__/commands/context_fixtures';
import type { ICommandContext, ISuggestionItem } from '../../../registry/types';
import type { OfferContext } from '../../offer/offer';
import { slot } from '../../types';
import type { EntitySlot } from '../../types';
import { entityOf, nameOf } from './entity';
import type { KnownEntities } from './type';
import { offerAfterEntity, offerEntities as offerSlot, takesMoreEntities } from './offer';

const policySlot = slot('entity', { entity: 'policy' });

/** The context with what some kinds of entity keep, in place of what it has for them. */
const withEntities = (entities: KnownEntities): ICommandContext => ({
  ...mockContext,
  entities: { ...mockContext.entities, ...entities },
});

const at = (typed: string, context: ICommandContext = mockContext): OfferContext =>
  ({
    context,
    query: typed,
    cursorPosition: typed.length,
    command: { location: { min: 0, max: typed.length } },
    references: {
      valueOf: () => undefined,
      writtenFor: () => [],
      isEmptyBesidesCursor: () => true,
    },
    cursor: {
      tokens: [],
      position: typed ? 'in_word' : 'at_start',
      word: typed ? { text: typed, start: 0, end: typed.length } : undefined,
    },
  }) as unknown as OfferContext;

/** The items a slot offers, where nothing is listed and nothing follows it. */
const offerEntities = async (entity: EntitySlot, _expected: object, context: OfferContext) =>
  (await offerSlot(entity, { kind: 'slot', slot: entity, listed: [] }, context)).items;

const labelsAt = async (typed: string, context?: ICommandContext) =>
  (await offerEntities(policySlot, {}, at(typed, context))).map(({ label }) => label);

describe('the entities a slot takes', () => {
  const names = [...(mockContext.policies?.keys() ?? [])];

  it('are the ones there are, each followed by a space', async () => {
    expect(names.length).toBeGreaterThan(0);
    expect((await labelsAt('')).slice(0, names.length)).toEqual(names);
    expect(
      (await offerEntities(policySlot, {}, at('')))
        .slice(0, names.length)
        .every(({ text }) => text.endsWith(' '))
    ).toBe(true);
  });

  it('are listed with what can be written before a name, where none is started', async () => {
    expect((await labelsAt('')).slice(names.length)).toEqual(['_any', '_coordinator', '_remote']);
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

  it('go on to the longer names once one is typed in full, whatever is written before it', async () => {
    const [known] = [...(mockContext.policies?.values() ?? [])];
    const policies = new Map(
      ['policy', 'policy2', 'other'].map((name) => [name, { ...known, name }])
    );

    expect(await labelsAt('policy', withEntities({ policy: policies }))).toEqual(['policy2']);
    expect(await labelsAt('_any:policy', withEntities({ policy: policies }))).toEqual(['policy2']);
  });

  it('are replaced by a way to make one where there is none', async () => {
    const [only, ...others] = await offerEntities(
      policySlot,
      {},
      at('', withEntities({ policy: new Map() }))
    );

    expect(others.map(({ label }) => label)).toEqual(['_any', '_coordinator', '_remote']);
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
          ...at(typed, withEntities({ lookupIndex: joinSources })),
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
    const texts = (
      await offerEntities(indexSlot, {}, at('', withEntities({ lookupIndex: joinSources })))
    ).map(({ text }) => text);

    expect(texts).toEqual(['join_index ', 'join_alias ']);
  });
});

describe('what a kind of entity can say of a name', () => {
  const sourceSlot = slot('entity', { entity: 'source' });
  const sources = [
    { name: 'logs', hidden: false },
    { name: 'logs-prod', hidden: false },
    { name: 'metrics', hidden: false },
    { name: 'nginx', hidden: false, dataStreams: [{ name: 'nginx.access' }] },
  ];
  const context = withEntities({ source: { sources } });
  const afterWord = [{ kind: 'end' } as const];
  const writing = (names: string[], typed = '') =>
    ({
      ...at(typed, context),
      references: {
        valueOf: () => undefined,
        writtenFor: () => names.map((expression) => ({ expression })),
        isEmptyBesidesCursor: () => names.length === 0,
      },
    }) as unknown as OfferContext;
  const offer = (typed: string, endsItem = true, written: string[] = []) =>
    offerSlot(
      sourceSlot,
      { kind: 'slot', slot: sourceSlot, listed: [], endsItem, afterWord },
      writing(written, typed)
    );
  const texts = async (typed: string, endsItem = true, written: string[] = []) =>
    (await offer(typed, endsItem, written)).items.map(({ text }) => text);

  it('is that it is one of them: it comes with what follows it, next to the longer names', async () => {
    expect(await offer('logs')).toMatchObject({ afterWord });
    expect(await texts('logs')).toEqual(['logs-prod']);
    expect((await offer('log')).afterWord).toBeUndefined();
    expect(await texts('log')).toContain('logs');
  });

  it('is what it stands for where it is a group: that is offered in place of what follows', async () => {
    const { items, afterWord: following } = await offer('nginx');

    expect(items.map(({ text }) => text)).toEqual(['nginx.access']);
    expect(following).toBeUndefined();
  });

  it('leaves out the ones written anywhere in the command: each is listed once', async () => {
    expect(await texts('', true, ['logs'])).toEqual(['logs-prod', 'metrics', 'nginx']);
  });

  it('writes each as an item of a list where it ends one, and as a value where it does not', async () => {
    expect(await texts('', true)).toContain('logs');
    expect(await texts('', false)).toContain('logs ');
  });

  it('is what the editor proposes after one, at the end of the command', async () => {
    const proposed = await offerAfterEntity(sourceSlot, {
      ...at('', {
        ...context,
        editorExtensions: { recommendedQueries: [], recommendedFields: [] },
      }),
      callbacks: {},
    });

    // Without the columns of the query, the editor has no query of its own to recommend.
    expect(proposed).toEqual([]);
    expect(await offerAfterEntity(policySlot, at(''))).toEqual([]);
  });

  it('is whether a list of them can take another one: one is not written yet', async () => {
    const fieldSlot = slot('entity', { entity: 'metadataField' });
    const all = (
      await offerSlot(fieldSlot, { kind: 'slot', slot: fieldSlot, listed: [] }, at(''))
    ).items.map(({ label }) => label);

    expect(await takesMoreEntities(fieldSlot, writing(['_id']))).toBe(true);
    expect(await takesMoreEntities(fieldSlot, writing(all))).toBe(false);
  });

  it('takes no other after a list written as one text: its commas are in the quotes', async () => {
    const inText = slot('entity', { entity: 'metadataField', inOneText: true });

    expect(await takesMoreEntities(inText, writing(['_id']))).toBe(true);
    expect(await takesMoreEntities(inText, writing(['"_id"']))).toBe(false);
    expect(
      await takesMoreEntities(slot('entity', { entity: 'metadataField' }), writing(['"_id"']))
    ).toBe(true);
  });
});

describe('an entity that another command reads', () => {
  const sourceSlot = slot('entity', { entity: 'source', readByCommand: 'TS' });
  const sources = [
    { name: 'logs', hidden: false, type: 'Index' },
    { name: 'tsdb', hidden: false, type: 'Timeseries' },
  ];
  const offered = async (isEmptyBesidesCursor: () => boolean) =>
    (
      await offerSlot(sourceSlot, { kind: 'slot', slot: sourceSlot, listed: [] }, {
        ...at('', withEntities({ source: { sources } })),
        references: { valueOf: () => undefined, writtenFor: () => [], isEmptyBesidesCursor },
      } as unknown as OfferContext)
    ).items;
  const changesOf = (items: Awaited<ReturnType<typeof offered>>) =>
    items.filter(({ command }) => JSON.stringify(command ?? '').includes('TS tsdb'));

  it('changes the command to that one where it is all the command has', async () => {
    expect(changesOf(await offered(() => true)).map(({ label }) => label)).toEqual(['tsdb']);
  });

  it('replaces the command from its start to the end of the name, once that is written', async () => {
    const [{ command }] = changesOf(await offered(() => true));

    // It is the first of the things that choosing the entity does.
    const [{ commands }] = command?.arguments as Array<{ commands: string }>;

    expect(JSON.parse(commands)[0].arguments).toEqual([
      { replacementText: 'TS tsdb', replaceStart: '0', replaceEnd: String('tsdb'.length) },
    ]);
  });

  it('is offered as any other where something else is written in the command', async () => {
    expect(changesOf(await offered(() => false))).toEqual([]);
  });

  it('is offered as any other where the slot names no command to change to', async () => {
    const plain = slot('entity', { entity: 'source' });
    const { items } = await offerSlot(plain, { kind: 'slot', slot: plain, listed: [] }, {
      ...at('', withEntities({ source: { sources } })),
      references: {
        valueOf: () => undefined,
        writtenFor: () => [],
        isEmptyBesidesCursor: () => true,
      },
    } as unknown as OfferContext);

    expect(changesOf(items)).toEqual([]);
  });
});

describe('a list of entities written as one text in quotes', () => {
  const inText = slot('entity', { entity: 'policy', inOneText: true });
  const names = [...(mockContext.policies?.keys() ?? [])];
  const written = (text: string, entity = inText) => {
    const query = `index = ${text}`;
    const context = {
      ...at(''),
      query,
      cursorPosition: query.length,
      cursor: { tokens: [{ text: '=', start: 6, end: 7 }], position: 'at_start' },
    } as unknown as OfferContext;

    return offerSlot(entity, { kind: 'slot', slot: entity, listed: [] }, context);
  };

  it('are offered inside the quote while it is open, each as its name alone', async () => {
    const { items, afterWord } = await written('"');

    expect(items.map(({ text }) => text)).toEqual(names);
    expect(afterWord).toBeUndefined();
  });

  it('take the place of what is typed of the item the cursor is in', async () => {
    const [first] = (await written('"po')).items;

    expect(first.replacementRangeStrategy).toMatchObject({
      scopeText: 'po',
      startOffset: 'index = "'.length,
    });
  });

  it('leave out the ones the text lists already', async () => {
    const [listed, ...others] = names;

    expect((await written(`"${listed}, `)).items.map(({ text }) => text)).toEqual(others);
  });

  it('are offered as anywhere else where no quote is open, or the slot does not say so', async () => {
    const plainItems = ({ items }: { items: ISuggestionItem[] }) =>
      items.filter(({ asSnippet }) => !asSnippet);

    expect(plainItems(await written('')).every(({ text }) => text.endsWith(' '))).toBe(true);
    expect(plainItems(await written('"', policySlot)).every(({ text }) => text.endsWith(' '))).toBe(
      true
    );
  });
});
