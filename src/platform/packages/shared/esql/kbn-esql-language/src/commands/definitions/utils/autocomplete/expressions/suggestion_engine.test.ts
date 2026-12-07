/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import type { ESQLAstItem, ESQLFunction } from '@elastic/esql/types';
import { Location } from '../../../../registry/types';
import { findAutocompleteAstPosition } from '../../../../../language/shared/parse_for_autocomplete_query';
import { mockContext, getMockCallbacks } from '../../../../../__tests__/commands/context_fixtures';
import { suggestForExpression } from './suggestion_engine';
import type { ExpressionContextOptions } from './types';

const UNITS = ['y', 'q', 'mo', 'w', 'd', 'h', 'm', 's', 'ms'];

const isAssignment = (item: ESQLAstItem | undefined): item is ESQLFunction =>
  item !== undefined && !Array.isArray(item) && item.type === 'function' && item.name === '=';

/** The items of the expression that ends a query, as the code the commands share offers them. */
const itemsAt = async (query: string, location: Location, options?: ExpressionContextOptions) => {
  const { command } = findAutocompleteAstPosition(query, query.length);

  if (!command) {
    throw new Error(`No command in ${query}`);
  }
  const last = command.args[command.args.length - 1];
  const written = isAssignment(last) ? last.args[1] : last;
  const [expressionRoot] = [written].flat();
  const { suggestions } = await suggestForExpression({
    query,
    expressionRoot: expressionRoot as Parameters<typeof suggestForExpression>[0]['expressionRoot'],
    command,
    cursorPosition: query.length,
    location,
    context: mockContext,
    callbacks: getMockCallbacks(),
    options,
  });

  return suggestions;
};

const labelsAt = async (query: string, location: Location): Promise<string[]> =>
  (await itemsAt(query, location)).map(({ label }) => label);

describe('a unit of time that is being typed', () => {
  it('is read as the number it follows, in an operation', async () => {
    const before = await labelsAt('FROM a | WHERE dateField > NOW() - 1', Location.WHERE);
    const typing = await labelsAt('FROM a | WHERE dateField > NOW() - 1 ho', Location.WHERE);

    expect(before).toEqual(UNITS);
    expect(typing).toEqual(UNITS);
  });

  it('is read as the number it follows, in the argument of a function', async () => {
    const before = await labelsAt('FROM a | EVAL x = DATE_TRUNC(1', Location.EVAL);
    const typing = await labelsAt('FROM a | EVAL x = DATE_TRUNC(1 ho', Location.EVAL);

    expect(typing).toEqual(before);
    expect(typing.length).toBeGreaterThan(0);
  });
});

describe('an expression that is one value, not an operation', () => {
  const query = 'FROM a | WHERE doubleField ';

  it('is followed by operators, unless the caller says it is one value', async () => {
    const kinds = (items: Awaited<ReturnType<typeof itemsAt>>) => items.map(({ kind }) => kind);

    expect(kinds(await itemsAt(query, Location.WHERE))).toContain('Operator');
    expect(kinds(await itemsAt(query, Location.WHERE, { allowOperators: false }))).not.toContain(
      'Operator'
    );
  });
});

describe('how what is offered is spaced', () => {
  it.each([
    ['where an expression starts', 'FROM a | WHERE ', Location.WHERE],
    ['after an operator', 'FROM a | WHERE doubleField > ', Location.WHERE],
    ['after NOT', 'FROM a | WHERE NOT ', Location.WHERE],
    ['after a whole value', 'FROM a | WHERE doubleField ', Location.WHERE],
    ['in the first argument of a function', 'FROM a | EVAL x = DATE_DIFF(', Location.EVAL],
    ['in a later argument', 'FROM a | EVAL x = DATE_DIFF("day", ', Location.EVAL],
    ['after a number that takes a unit', 'FROM a | EVAL x = DATE_TRUNC(1', Location.EVAL],
    ['in a list of values', 'FROM a | WHERE keywordField IN (', Location.WHERE],
  ])(
    'is not said here, %s: no item starts or ends with a space',
    async (_name, query, location) => {
      const texts = (await itemsAt(query, location)).map(({ text }) => text);

      expect(texts.length).toBeGreaterThan(0);
      expect(texts.filter((text) => /^ | $/.test(text))).toEqual([]);
    }
  );

  it('gives a value another one must follow its comma, with no space', async () => {
    const texts = (await itemsAt('FROM a | EVAL x = DATE_DIFF(', Location.EVAL)).map(
      ({ text }) => text
    );

    expect(texts).toContain('"day",');
  });
});
