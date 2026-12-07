/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { mockContext } from '../../../../__tests__/commands/context_fixtures';
import type { ICommandContext } from '../../../registry/types';
import type { OfferContext } from '../../offer/offer';
import { slot } from '../../types';
import { offerEmbedded } from './offer';
import * as languages from './languages';

const query = slot('embedded', { language: 'promql' });
const NAME = 'PROMQL ';

interface Written {
  /** Where the query starts in what is written after the name of the command. */
  start?: number;
  isNamed?: boolean;
  /** The word being typed at the end of what is written. */
  typed?: string;
  /** What is written after the cursor. */
  after?: string;
}

/** What is offered at the end of what is written after the name of the command. */
const offerAt = (
  written: string,
  { start, isNamed, typed = '', after = '' }: Written = {},
  known: ICommandContext = mockContext
) => {
  const text = `${NAME}${written}`;
  const context = {
    context: known,
    query: `${text}${after}`,
    cursorPosition: text.length,
    command: { name: 'promql', location: { min: 0, max: text.length + after.length } },
    cursor: {
      open: [],
      word: typed
        ? { text: typed, start: text.length - typed.length, end: text.length }
        : undefined,
    },
  } as unknown as OfferContext;
  const expected = {
    kind: 'slot' as const,
    slot: query,
    listed: [],
    isNamed,
    start: start === undefined ? undefined : NAME.length + start,
  };

  return offerEmbedded(query, expected, context);
};

const textsAt = async (written: string, options?: Written) =>
  (await offerAt(written, options)).items.map(({ text }) => text);

describe('a query in another language', () => {
  const starting = textsAt('');

  it('is offered what starts one where nothing of it is written', async () => {
    expect(await starting).toContain('rate($0) ');
  });

  it('is offered it in brackets where it is given a name: it is written in them then', async () => {
    expect(await textsAt('col0 = ', { isNamed: true })).toContain('(rate($0))');
  });

  it('is read by its language from its start to the end of the command', async () => {
    const afterMetric = await textsAt('doubleField ', { start: 0 });

    expect(afterMetric).toContain('+ ');
    expect(afterMetric).not.toContain('rate($0) ');
    expect(await textsAt('doubleField ', { start: 0, after: ' | LIMIT 1' })).toEqual(afterMetric);
  });

  it('is read without the brackets it is all in', async () => {
    expect(await textsAt('(doubleField ', { start: 0 })).toEqual(
      await textsAt('doubleField ', { start: 0 })
    );
    expect(await textsAt('(doubleField ', { start: 0, after: ')' })).toContain('+ ');
  });

  it('has nothing written where its brackets are empty: what starts it brings no space between two closing brackets', async () => {
    expect(await textsAt('(', { start: 0, after: ')' })).toEqual(
      (await starting).map((text) => text.replace(/\) $/, ')'))
    );
  });

  it('can still start with anything while a name is typed: the editor filters by it', async () => {
    expect(await textsAt('ra', { typed: 'ra' })).toEqual(await starting);
  });

  it('can have that name as all of its start: a known column comes with what follows it', async () => {
    const next = [expect.objectContaining({ slot: query, start: NAME.length })];

    expect((await offerAt('doubleField', { typed: 'doubleField' })).afterWord).toEqual(next);
    expect((await offerAt('ra', { typed: 'ra' })).afterWord).toBeUndefined();
    expect((await offerAt('', {})).afterWord).toBeUndefined();
    expect((await offerAt('metric{', { typed: 'metric{' })).afterWord).toBeUndefined();
  });

  it('keeps the longer names next to what follows a known column, and nothing else', async () => {
    const name = 'doubleFieldTotal';
    const known = mockContext.columns.get('doubleField');
    const columns = new Map(mockContext.columns);

    if (known) {
      columns.set(name, { ...known, name });
    }

    const { items } = await offerAt(
      'doubleField',
      { typed: 'doubleField' },
      {
        ...mockContext,
        columns,
      }
    );

    expect(items.map(({ label }) => label)).toEqual([name]);
  });

  it('has started with the word being typed, where that is more than a name', async () => {
    expect(await textsAt('doubleField{', { typed: 'doubleField{' })).not.toEqual(await starting);
  });
});

describe('a language', () => {
  afterEach(() => jest.restoreAllMocks());

  it('can take its time to answer, and is handed what the editor can be asked', async () => {
    const callbacks = { isServerless: true };
    const offer = jest.fn(async () => [
      { label: 'later', text: 'later', kind: 'Value' as const, detail: '' },
    ]);

    jest.spyOn(languages, 'languageOf').mockReturnValue({
      offer,
      isWholeName: () => false,
      replaces: () => 0,
    });

    const context = { query: NAME, cursorPosition: NAME.length, callbacks } as OfferContext;
    const { items } = await offerEmbedded(query, { kind: 'slot', slot: query, listed: [] }, {
      ...context,
      command: { name: 'promql', location: { min: 0, max: NAME.length } },
      cursor: { open: [] },
    } as unknown as OfferContext);

    expect(items.map(({ label }) => label)).toEqual(['later']);
    expect(offer).toHaveBeenCalledWith(expect.objectContaining({ callbacks }));
  });
});
