/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { mockContext } from '../../../__tests__/commands/context_fixtures';
import type { OfferContext } from '../offer';
import { slot } from '../types';
import { offerMap } from './map';

const map = slot('map', {
  parameters: {
    inference_id: {
      type: 'string',
      description: 'Inference endpoint',
      valuesOf: 'inferenceEndpoint',
    },
    lambda: { type: 'number' },
  },
  opensWith: 'inference_id',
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
  ).map(({ text }) => text);

describe('what a map offers', () => {
  it('is its braces before it is opened, with the key it is opened with', async () => {
    const expected = { kind: 'slot', slot: map, listed: [] } as const;
    const [opening, ...others] = await offerMap(map, { ...expected, listed: [] }, at('WITH '));

    expect(others).toEqual([]);
    expect(opening).toMatchObject({
      label: 'inference_id',
      text: '{ "inference_id": "$0" }',
      asSnippet: true,
      detail: 'Inference endpoint',
    });
  });

  it('is plain braces where no key is always written', async () => {
    const plain = slot('map', { parameters: { lambda: { type: 'number' } } });
    const [opening] = await offerMap(plain, { kind: 'slot', slot: plain, listed: [] }, at('WITH '));

    expect(opening).toMatchObject({ text: '{ $0 }', asSnippet: true });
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

  it('is nothing for a key it does not have', async () => {
    expect(await textsAt('WITH { "other": ')).toEqual([]);
  });
});
