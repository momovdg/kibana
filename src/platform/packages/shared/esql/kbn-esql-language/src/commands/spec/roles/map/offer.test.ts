/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { mockContext } from '../../../../__tests__/commands/context_fixtures';
import type { OfferContext } from '../../offer/offer';
import { slot } from '../../types';
import { offerMap } from './offer';

const map = slot('map', {
  parameters: {
    inference_id: {
      type: 'string',
      description: 'Inference endpoint',
      valuesOf: 'inferenceEndpoint',
      valuesFor: 'task',
    },
    lambda: { type: 'number' },
  },
});

const [endpoint] = mockContext.inferenceEndpoints ?? [];

const at = (query: string): OfferContext =>
  ({ query, cursorPosition: query.length, context: mockContext }) as OfferContext;

const textsAt = async (query: string) =>
  (
    await offerMap(
      map,
      { kind: 'slot', slot: map, listed: [], start: query.indexOf('{') },
      at(query)
    )
  ).items.map(({ text }) => text);

describe('what a map offers', () => {
  it('is its braces before it is opened, the cursor left between them', async () => {
    const expected = { kind: 'slot', slot: map, listed: [] } as const;
    const { items } = await offerMap(map, { ...expected, listed: [] }, at('WITH '));
    const [opening, ...others] = items;

    expect(others).toEqual([]);
    expect(opening).toMatchObject({ label: '{ }', text: '{ $0 }', asSnippet: true });
  });

  it('is its keys once it is opened, and those not written yet after a comma', async () => {
    expect(await textsAt('WITH { ')).toEqual(['"inference_id": "$0"', '"lambda": ']);
    expect(await textsAt('WITH { "lambda": 1, ')).toEqual(['"inference_id": "$0"']);
  });

  it('is the values of a key after its colon: the entities of the kind it takes', async () => {
    expect(endpoint).toBeDefined();
    expect(await textsAt('WITH { "inference_id": ')).toContain(`"${endpoint.inference_id}"`);
    expect(await textsAt('WITH { "inference_id": "')).toContain(`"${endpoint.inference_id}"`);
  });

  describe('by what the value of a key is', () => {
    const typed = slot('map', {
      parameters: {
        lambda: { type: 'number', suggestedValues: ['0.5'] },
        file: { type: 'string', suggestedValues: ['_default_'] },
        first_only: { type: 'boolean' },
        properties: { type: 'list', values: ['name', 'version', 'os'] },
      },
    });
    const typedAt = async (query: string) =>
      (
        await offerMap(
          typed,
          { kind: 'slot', slot: typed, listed: [], start: query.indexOf('{') },
          at(query)
        )
      ).items.map(({ text }) => text);

    it('offers the values proposed for a number or a text, the text in quotes', async () => {
      expect(await typedAt('WITH { "lambda": ')).toEqual(['0.5']);
      expect(await typedAt('WITH { "file": ')).toEqual(['"_default_"']);
    });

    it('offers yes and no for a boolean, and its brackets for a list', async () => {
      expect(await typedAt('WITH { "first_only": ')).toEqual(['true', 'false']);
      expect(await typedAt('WITH { "properties": ')).toEqual(['[ $0 ]']);
    });

    it('offers, inside a list, the texts it can hold that are not written in it', async () => {
      expect(await typedAt('WITH { "properties": [ ')).toEqual(['"name"', '"version"', '"os"']);
      expect(await typedAt('WITH { "properties": ["name", ')).toEqual(['"version"', '"os"']);
      expect(await typedAt('WITH { "properties": ["name", "version", "os", ')).toEqual([]);
    });

    describe('that depends on another key', () => {
      const byFile = slot('map', {
        parameters: {
          file: { type: 'string' },
          properties: {
            type: 'list',
            values: {
              key: 'file',
              matching: { 'a*': ['one'], 'b*': ['two'] },
              whenNotWritten: 'a*',
            },
          },
        },
      });
      const listedAt = async (query: string) =>
        (
          await offerMap(
            byFile,
            { kind: 'slot', slot: byFile, listed: [], start: query.lastIndexOf('WITH {') + 5 },
            at(query)
          )
        ).items.map(({ text }) => text);

      it('reads that key in its own map, not in one written before it', async () => {
        expect(await listedAt('X WITH { "file": "b1" } | X WITH { "properties": [ ')).toEqual([
          '"one"',
        ]);
        expect(await listedAt('X WITH { "file": "b1", "properties": [ ')).toEqual(['"two"']);
      });
    });

    it('offers keys again once the list is closed', async () => {
      expect(await typedAt('WITH { "properties": ["name"], ')).toEqual([
        '"lambda": ',
        '"file": "$0"',
        '"first_only": ',
      ]);
    });
  });

  describe('whose keys depend on the value written for a slot', () => {
    const method = slot('constant', { words: { linear: 'Linear', rrf: 'Reciprocal rank' } });
    const rrf = { rank_constant: { type: 'number', suggestedValues: ['60'] } } as const;
    const linear = { normalizer: { type: 'string' } } as const;
    const options = slot('map', {
      parametersBy: { slot: method, values: { rrf, linear }, whenNotWritten: 'rrf' },
    });
    const keysFor = async (written: string | undefined) =>
      (
        await offerMap(
          options,
          { kind: 'slot', slot: options, listed: [], start: 5 },
          {
            ...at('WITH { '),
            references: {
              valueOf: () => written,
              writtenFor: () => [],
              isEmptyBesidesCursor: () => true,
              after: () => [],
            },
          }
        )
      ).items.map(({ text }) => text);

    it('has the keys of the name that holds while none is written', async () => {
      expect(await keysFor(undefined)).toEqual(['"rank_constant": ']);
    });

    it('has the keys of the value that is written, whatever its case', async () => {
      expect(await keysFor('LINEAR')).toEqual(['"normalizer": "$0"']);
    });

    it('has no key the editor knows for a value that is not listed', async () => {
      expect(await keysFor('other')).toEqual([]);
    });
  });

  it('is nothing for a key it does not have', async () => {
    expect(await textsAt('WITH { "other": ')).toEqual([]);
  });
});
