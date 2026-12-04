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
import { offerEmbedded } from './embedded';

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
    command: { location: { min: 0, max: text.length + after.length } },
    cursor: {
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

const textsAt = (written: string, options?: Written) =>
  offerAt(written, options).items.map(({ text }) => text);

describe('a query in another language', () => {
  const starters = textsAt('');

  it('is offered what starts one where nothing of it is written', () => {
    expect(starters).toContain('rate($0) ');
  });

  it('is offered it in brackets where it is given a name: it is written in them then', () => {
    expect(textsAt('col0 = ', { isNamed: true })).toContain('(rate($0) )');
  });

  it('is read by its language from its start to the end of the command', () => {
    const afterMetric = textsAt('doubleField ', { start: 0 });

    expect(afterMetric).toContain('+ ');
    expect(afterMetric).not.toContain('rate($0) ');
    expect(textsAt('doubleField ', { start: 0, after: ' | LIMIT 1' })).toEqual(afterMetric);
  });

  it('is read without the brackets it is all in', () => {
    expect(textsAt('(doubleField ', { start: 0 })).toEqual(textsAt('doubleField ', { start: 0 }));
    expect(textsAt('(doubleField ', { start: 0, after: ')' })).toContain('+ ');
  });

  it('has nothing written where its brackets are empty', () => {
    expect(textsAt('(', { start: 0, after: ')' })).toEqual(starters);
  });

  it('can still start with anything while a name is typed: the editor filters by it', () => {
    expect(textsAt('ra', { typed: 'ra' })).toEqual(starters);
  });

  it('can have that name as all of its start: a known column comes with what follows it', () => {
    const next = [expect.objectContaining({ slot: query, start: NAME.length })];

    expect(offerAt('doubleField', { typed: 'doubleField' }).afterWord).toEqual(next);
    expect(offerAt('ra', { typed: 'ra' }).afterWord).toBeUndefined();
    expect(offerAt('', {}).afterWord).toBeUndefined();
    expect(offerAt('metric{', { typed: 'metric{' }).afterWord).toBeUndefined();
  });

  it('keeps the longer names next to what follows a known column, and nothing else', () => {
    const name = 'doubleFieldTotal';
    const known = mockContext.columns.get('doubleField');
    const columns = new Map(mockContext.columns);

    if (known) {
      columns.set(name, { ...known, name });
    }

    const { items } = offerAt(
      'doubleField',
      { typed: 'doubleField' },
      {
        ...mockContext,
        columns,
      }
    );

    expect(items.map(({ label }) => label)).toEqual([name]);
  });

  it('has started with the word being typed, where that is more than a name', () => {
    expect(textsAt('doubleField{', { typed: 'doubleField{' })).not.toEqual(starters);
  });
});
