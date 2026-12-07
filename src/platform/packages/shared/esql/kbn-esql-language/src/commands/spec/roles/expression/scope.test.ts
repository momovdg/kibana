/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { Parser, Walker } from '@elastic/esql';
import { mockContext } from '../../../../__tests__/commands/context_fixtures';
import { Location, type ICommandCallbacks, type ISuggestionItem } from '../../../registry/types';
import { readCursor } from '../../read/cursor';
import type { OfferContext } from '../../offer/offer';
import { createReferences } from '../../read/references';
import { choice, keyword, named, optional, repeat, slot, type CommandSpec } from '../../types';
import { scopeOf } from './scope';

const grouping = slot('expression', { functions: Location.STATS_BY });
const aggregation = slot('expression', { functions: Location.STATS, reads: grouping });
const groupings = [keyword('BY'), repeat(named(grouping))] as const;
const spec: CommandSpec = [choice([repeat(named(aggregation)), optional(...groupings)], groupings)];

const given = (name: string): ISuggestionItem => ({
  label: name,
  text: name,
  kind: 'Variable',
  detail: '',
});

const callbacks: ICommandCallbacks = {
  getByType: async () => [given('doubleField'), given('keywordField')],
};

/** Where the cursor (`▮`) is in a query, as the code that offers a slot is given it. */
const at = (marked: string): OfferContext => {
  const cursorPosition = marked.indexOf('▮');
  const query = marked.replace('▮', '');
  const before = query.slice(0, cursorPosition);
  // The command the cursor is in: the last one to start, also in a query in brackets.
  const commands = Walker.commands(Parser.parse(before).root);
  const command = commands[commands.length - 1];

  const cursor = readCursor(before, command);

  return {
    query,
    command,
    callbacks,
    context: mockContext,
    cursorPosition,
    cursor,
    references: createReferences({ spec, query, command, cursorPosition, cursor }),
    readReferences: (moved: Pick<typeof cursor, 'tokens' | 'open'>) =>
      createReferences({ spec, query, command, cursorPosition, cursor: moved }),
  };
};

const columnsFor = async (marked: string, type: string | string[] = 'any') => {
  const scope = await scopeOf(aggregation, at(marked));

  return ((await scope.callbacks?.getByType?.(type)) ?? []).map(({ label }) => label);
};

describe('what an expression reads of another part of its command', () => {
  it('is what the editor gives, where the slot reads no other part', async () => {
    const context = at('FROM a | STATS AVG(▮) BY abc = doubleField');

    expect(await scopeOf(grouping, context)).toEqual({
      context: mockContext,
      callbacks,
    });
  });

  it('is what the editor gives, where the other part is not written', async () => {
    const context = at('FROM a | STATS AVG(▮)');

    expect(await scopeOf(aggregation, context)).toEqual({
      context: mockContext,
      callbacks,
    });
  });

  it('has the names the other part defines, though they are written after the cursor', async () => {
    expect(await columnsFor('FROM a | STATS AVG(▮) BY abc = doubleField')).toEqual([
      'abc',
      'doubleField',
      'keywordField',
    ]);
  });

  it('has each name with the type of its expression', async () => {
    const marked = 'FROM a | STATS AVG(▮) BY abc = doubleField, def = keywordField';
    const { context } = await scopeOf(aggregation, at(marked));

    expect(context?.columns.get('abc')).toMatchObject({ type: 'double', userDefined: true });
    expect(context?.columns.get('def')).toMatchObject({ type: 'keyword', userDefined: true });
    expect(await columnsFor(marked, ['double'])).toContain('abc');
    expect(await columnsFor(marked, ['double'])).not.toContain('def');
  });

  it('has an expression with no name under its own text', async () => {
    expect(await columnsFor('FROM a | STATS COUNT() WHERE ▮ BY BUCKET(doubleField, 10)')).toContain(
      'BUCKET(doubleField, 10)'
    );
  });

  it('has no new name for a column written on its own', async () => {
    expect(await columnsFor('FROM a | STATS AVG(▮) BY keywordField')).toEqual([
      'doubleField',
      'keywordField',
    ]);
  });

  it('hides a column the editor gives under a name that is defined', async () => {
    expect(
      await columnsFor('FROM a | STATS AVG(▮) BY doubleField = keywordField', ['double'])
    ).toEqual(['keywordField']);
  });

  it('has them after a bracket left open at the cursor, with commands after', async () => {
    expect(await columnsFor('FROM a | STATS AVG(▮ BY abc = doubleField')).toContain('abc');
    expect(await columnsFor('FROM a | STATS AVG(▮ BY abc = doubleField | KEEP abc')).toContain(
      'abc'
    );
  });

  it('has them where only some of the brackets open at the cursor are closed after it', async () => {
    expect(await columnsFor('FROM a | STATS AVG(ROUND(▮) BY abc = doubleField')).toContain('abc');
  });

  it("has them in a query in brackets, whose own bracket is not the command's", async () => {
    expect(
      await columnsFor('FROM x | WHERE y IN (FROM a | STATS AVG(▮ BY abc = BUCKET(doubleField, 5))')
    ).toContain('abc');
  });

  it('has an expression with no name under its text as it is written, quotes and all', async () => {
    expect(await columnsFor('FROM a | STATS COUNT() WHERE ▮ BY `doubleField` + 1')).toContain(
      '`doubleField` + 1'
    );
  });

  it('says where each name is written in the query', async () => {
    const { context } = await scopeOf(
      aggregation,
      at('FROM a | STATS AVG(▮) BY abc = doubleField')
    );

    expect(context?.columns.get('abc')).toMatchObject({ location: { min: 24, max: 26 } });
  });

  it('does not read past the end of the command', async () => {
    expect(
      await columnsFor('FROM a | STATS COUNT() WHERE ▮ | STATS SUM(x) BY bucket = keywordField')
    ).toEqual(['doubleField', 'keywordField']);
  });
});
