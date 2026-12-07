/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { Location } from '../registry/types';
import type { ColumnSlot, EntitySlot, ExpressionSlot, MapParameters } from './roles/types';
import type { named, several } from './types';
import { anyOrder, notTogether, optional, word } from './types';
import {
  slot,
  type ChoiceNode,
  type KeywordNode,
  type Keyword,
  type OptionalNode,
  type OptionsArgument,
  type RepeatNode,
  type SlotNode,
  type SlotRole,
} from './types';

/*
 * What a spec cannot say, checked by the compiler: a line here stops compiling when the
 * vocabulary starts to accept it.
 */

type Accepts<Allowed, Given> = Given extends Allowed ? true : false;

describe('the vocabulary of a spec', () => {
  it('takes only the roles and the keywords it lists', () => {
    const unknownRole: Accepts<SlotRole, 'colum'> = false;
    const unknownKeyword: Accepts<Keyword, 'BYE'> = false;

    expect([unknownRole, unknownKeyword]).toEqual([false, false]);
  });

  it('takes the options of a role as that role needs them', () => {
    const noneForARoleWithout: Accepts<OptionsArgument<'column'>, []> = true;
    const noneForARoleThatNeedsThem: Accepts<OptionsArgument<'expression'>, []> = false;
    const anOptionOfTheWrongType: Accepts<
      OptionsArgument<'constant'>,
      [{ suggestedValues: number[] }]
    > = false;

    expect([noneForARoleWithout, noneForARoleThatNeedsThem, anOptionOfTheWrongType]).toEqual([
      true,
      false,
      false,
    ]);
  });

  it('takes what holds for a list only where the slot is listed', () => {
    const onASlotOnItsOwn: Accepts<OptionsArgument<'column'>, [{ unique: true }]> = false;
    const aListSetByHand: Accepts<OptionsArgument<'column'>, [{ list: { unique: true } }]> = false;

    expect([onASlotOnItsOwn, aListSetByHand]).toEqual([false, false]);
  });

  it('lets a slot read a part that reads no other: an order of parts has no circle', () => {
    const read = slot('expression', { functions: Location.STATS_BY });
    const reader = slot('expression', { functions: Location.STATS, reads: read });
    type Readable = NonNullable<ExpressionSlot['reads']>;
    const aPartThatReadsNone: Accepts<Readable, typeof read> = true;
    const aPartThatReadsAnother: Accepts<Readable, typeof reader> = false;

    expect([aPartThatReadsNone, aPartThatReadsAnother]).toEqual([true, false]);
    expect(reader.reads).toBe(read);
  });

  it('repeats at least one part, and chooses between forms that each have one', () => {
    const nothingRepeated: Accepts<RepeatNode['nodes'], []> = false;
    const noForm: Accepts<ChoiceNode['forms'], []> = false;
    const anEmptyForm: Accepts<ChoiceNode['forms'], [[]]> = false;

    expect([nothingRepeated, noForm, anEmptyForm]).toEqual([false, false, false]);
  });

  it('gives a name to a value: an expression, a column or a constant', () => {
    const aKeyword: Accepts<Parameters<typeof named>[0], KeywordNode> = false;
    const anEntity: Accepts<Parameters<typeof named>[0], EntitySlot> = false;
    const aColumn: Accepts<Parameters<typeof named>[0], ColumnSlot> = true;

    expect([aKeyword, anEntity, aColumn]).toEqual([false, false, true]);
  });

  it('takes an option that is there or not as there, not as a yes or a no', () => {
    const switchedOff: Accepts<
      OptionsArgument<'expression'>,
      [{ functions: Location; computed: false }]
    > = false;

    expect(switchedOff).toBe(false);
  });

  it('takes for a key of a map only what a value of its type can have', () => {
    type Parameters = MapParameters[string];
    const aListWithItsValues: Accepts<Parameters, { type: 'list'; values: ['a'] }> = true;
    const aListWithoutValues: Accepts<Parameters, { type: 'list' }> = false;
    const valuesOfTheWrongKind: Accepts<Parameters, { type: 'list'; values: number[] }> = false;

    expect([aListWithItsValues, aListWithoutValues, valuesOfTheWrongKind]).toEqual([
      true,
      false,
      false,
    ]);
  });

  it('builds no slot with an option its role does not have', () => {
    const typo = slot('map', { parameters: {}, opensWith: 'key' });
    const isASlot: Accepts<SlotNode, typeof typo> = false;
    const known = slot('map', { parameters: {} });
    const isOne: Accepts<SlotNode, typeof known> = true;

    expect([isASlot, isOne]).toEqual([false, true]);
  });

  it('gives a map its keys one way: listed, or by what is written for a slot', () => {
    const method = slot('constant', { words: { rrf: '' } });
    const byMethod = { slot: method, values: { rrf: {} } };
    const listed = slot('map', { parameters: {} });
    const bySlot = slot('map', { parametersBy: byMethod });
    type Options = OptionsArgument<'map'>[0];
    const none: Accepts<OptionsArgument<'map'>, []> = false;
    const neither: Accepts<Options, {}> = false;
    const both: Accepts<Options, { parameters: {}; parametersBy: typeof byMethod }> = false;
    const isOne: Accepts<SlotNode, typeof listed> = true;
    const isOneToo: Accepts<SlotNode, typeof bySlot> = true;

    expect([none, neither, both, isOne, isOneToo]).toEqual([false, false, false, true, true]);
  });

  it('gives a query in brackets one form: from a source, or going on from the query', () => {
    const opening = { label: '', detail: '' };
    const sourced = slot('subquery', { standsFor: 'source' });
    const plain = slot('subquery');
    const continuing = slot('subquery', { continues: { opening, notInItself: true } });
    type Options = OptionsArgument<'subquery'>[0];
    const both: Accepts<Options, { continues: { opening: typeof opening }; standsFor: 'source' }> =
      false;
    const unnamed: Accepts<Options, { continues: {} }> = false;
    const areSlots: Accepts<SlotNode, typeof sourced | typeof plain | typeof continuing> = true;

    expect([both, unnamed, areSlots]).toEqual([false, false, true]);
  });

  it('starts each of several parts in a row with something that is written', () => {
    type First = Parameters<typeof several>[0];
    const aSlot: Accepts<First, SlotNode> = true;
    const leftOut: Accepts<First, OptionalNode> = false;

    expect([aSlot, leftOut]).toEqual([true, false]);
  });

  it('writes a query in another language only in one the engine knows, with a name or not', () => {
    const query = slot('embedded', { language: 'promql' });
    type Options = OptionsArgument<'embedded'>[0];
    const unknown: Accepts<Options, { language: 'sql' }> = false;
    const unsaid: Accepts<OptionsArgument<'embedded'>, []> = false;
    const isNamed: Accepts<Parameters<typeof named>[0], typeof query> = true;

    expect([unknown, unsaid, isNamed]).toEqual([false, false, true]);
  });

  it('takes an option that says something holds as said, or left out', () => {
    type Constant = OptionsArgument<'constant'>[0];
    type Entity = OptionsArgument<'entity'>[0];
    const noUnit: Accepts<Constant, { withUnit: false }> = false;
    const noPointInTime: Accepts<Constant, { pointInTime: false }> = false;
    const notInOneText: Accepts<Entity, { entity: 'policy'; inOneText: false }> = false;
    const inOneText: Accepts<Entity, { entity: 'timeSeriesSource'; inOneText: true }> = true;
    const withUnit: Accepts<Constant, { withUnit: true }> = true;

    expect([noUnit, noPointInTime, notInOneText]).toEqual([false, false, false]);
    expect([inOneText, withUnit]).toEqual([true, true]);
  });

  it('keeps apart only parts that may be left out, two at a time', () => {
    const step = optional(word('step'));
    const buckets = optional(word('buckets'));
    type Pair = Parameters<typeof notTogether>[1];
    const three: Accepts<Pair, [OptionalNode, OptionalNode, OptionalNode]> = false;
    const aSlot: Accepts<Pair, [SlotNode, OptionalNode]> = false;

    const time = optional(word('time'));
    const apart = notTogether(anyOrder(step, buckets, time), [step, buckets]);

    expect(apart.apart).toEqual([[step, buckets]]);
    // Said in two goes, the pairs add up.
    expect(notTogether(apart, [time, step]).apart).toEqual([
      [step, buckets],
      [time, step],
    ]);
    expect([three, aSlot]).toEqual([false, false]);
  });

  it('starts a part that may be left out with a keyword', () => {
    const startsWithASlot: Accepts<OptionalNode['nodes'], [SlotNode]> = false;

    expect(startsWithASlot).toBe(false);
  });
});
