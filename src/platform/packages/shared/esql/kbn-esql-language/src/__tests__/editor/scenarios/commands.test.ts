/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { ESQLVariableType } from '@kbn/esql-types';
import { aggFunctionDefinitions } from '../../../commands/definitions/generated/aggregation_functions';
import { groupingFunctionDefinitions } from '../../../commands/definitions/generated/grouping_functions';
import { timeSeriesAggFunctionDefinitions } from '../../../commands/definitions/generated/time_series_agg_functions';
import { createEditor } from '../editor';

/** What is written of a command up to the cursor, for the places every command is tried in. */
const WRITTEN = [
  'KEEP ▮',
  'DROP message, ▮',
  'RENAME bytes ▮',
  'SORT bytes ▮',
  'LIMIT ▮',
  'WHERE status ▮',
  'EVAL kb = ▮',
  'STATS total = SUM(bytes) BY ▮',
  'ENRICH hosts_policy WITH ▮',
  'LOOKUP JOIN hosts ON ▮',
  'DISSECT message ▮',
  'MV_EXPAND ▮',
];

describe('the commands of a query', () => {
  const editor = createEditor();

  describe('where one can start', () => {
    it('are those that read, at the start of a query', async () => {
      const { ofKind } = await editor.at('▮');

      expect(ofKind('Method')).toEqual(expect.arrayContaining(['FROM', 'TS', 'ROW', 'SHOW']));
      expect(ofKind('Method')).not.toContain('KEEP');
    });

    it('are those that go on from what is read, after a pipe', async () => {
      const { labels } = await editor.at('FROM logs | ▮');

      expect(labels).toEqual(expect.arrayContaining(['KEEP', 'STATS', 'WHERE', 'LOOKUP JOIN']));
      expect(labels).not.toContain('FROM');
      expect(labels).not.toContain('TS_INFO');
    });

    it('are narrowed down by what is typed of a name', async () => {
      const { shown, accept } = await editor.typing('FROM logs | LI▮');

      expect(shown).toEqual(['LIMIT', 'IP_LOCATION', 'LOOKUP JOIN']);
      expect(accept('LIMIT')).toBe('FROM logs | LIMIT ▮');
    });

    it('can start right after a pipe, with no space, but not after one that is in a text', async () => {
      const { labels: afterSpace } = await editor.at('FROM logs | ▮');

      expect((await editor.at('FROM logs |▮')).labels).toEqual(afterSpace);
      expect((await editor.at('FROM logs|▮')).labels).toEqual(afterSpace);
      expect((await editor.typing('FROM logs |WHE▮')).shown).toEqual(['WHERE']);
      expect((await editor.at('FROM logs | WHERE message RLIKE "a|b▮')).labels).not.toContain(
        'WHERE'
      );
    });

    it('leave the rest of the query as it is where the name of one is chosen', async () => {
      expect((await editor.at('FR▮ logs | LIMIT 1')).accept('FROM')).toBe('FROM ▮ logs | LIMIT 1');
      expect((await editor.at('FROM logs | WH▮ status > 1 | LIMIT 1')).accept('WHERE')).toBe(
        'FROM logs | WHERE ▮ status > 1 | LIMIT 1'
      );
    });

    it('take the place of the word typed of them alike, wherever one starts', async () => {
      expect((await editor.typing('se▮')).accept('SET')).toBe('SET ▮');
      expect((await editor.typing('FROM logs\n  | ke▮')).accept('KEEP')).toBe(
        'FROM logs\n  | KEEP ▮'
      );
      expect((await editor.typing('FROM logs, (fr▮')).accept('FROM')).toBe('FROM logs, (FROM ▮');
      expect((await editor.typing('FROM logs | FORK (wh▮')).accept('WHERE')).toBe(
        'FROM logs | FORK (WHERE ▮'
      );

      for (const [query, name] of [
        ['se▮', 'SET'],
        ['FROM logs\n  | ke▮', 'KEEP'],
        ['FROM logs, (fr▮', 'FROM'],
        ['FROM logs | FORK (wh▮', 'WHERE'],
      ]) {
        const { rangeToReplace, sortText } = (await editor.at(query)).item(name);
        const cursor = query.indexOf('▮');

        expect(rangeToReplace).toEqual({ start: cursor - 2, end: cursor });
        expect(sortText).toBeDefined();
      }
    });

    it('include those for time series only after a source of them', async () => {
      const { labels } = await editor.at('TS metrics | ▮');

      expect(labels).toEqual(expect.arrayContaining(['TS_INFO', 'METRICS_INFO']));
    });

    it('leave out those the license does not cover', async () => {
      const onBasic = createEditor({ license: 'basic' });

      expect((await editor.at('FROM logs | ▮')).labels).toContain('CHANGE_POINT');
      expect((await onBasic.at('FROM logs | ▮')).labels).not.toContain('CHANGE_POINT');
      expect((await onBasic.at('FROM logs | FORK (▮')).labels).not.toContain('CHANGE_POINT');
    });

    it('leave out those the tier of the product does not cover', async () => {
      const essentials = createEditor({
        product: { type: 'observability', tier: 'logs_essentials' },
      });

      expect((await essentials.at('FROM logs | ▮')).labels).not.toContain('CHANGE_POINT');
      expect((await essentials.at('FROM logs | FORK (▮')).labels).not.toContain('CHANGE_POINT');
    });

    it('leave out the setting of a query once a query is bound to a name', async () => {
      expect((await editor.at('SET unmapped_fields = "LOAD"; ▮')).ofKind('Method')).toEqual([
        'FROM',
        'LET',
        'PROMQL',
        'ROW',
        'SET',
        'SHOW',
        'TS',
      ]);
      expect((await editor.at('LET a = (FROM logs); ▮')).ofKind('Method')).toEqual([
        'FROM',
        'LET',
        'PROMQL',
        'ROW',
        'SHOW',
        'TS',
      ]);
    });

    it('are the same in a branch, in the same order, but for branching again', async () => {
      const afterPipe = (await editor.at('FROM logs | ▮')).labels;
      const inBranch = (await editor.at('FROM logs | FORK (▮')).labels;

      expect(inBranch).toEqual(afterPipe.filter((name) => name !== 'FORK'));
    });
  });

  describe('each one that can come after a pipe', () => {
    it('is written with a space after its name, and is offered what it starts with', async () => {
      const { labels, accept, reopens } = await editor.at('FROM logs | ▮');

      for (const name of labels) {
        const query = accept(name);

        expect(query).toBe(`FROM logs | ${name} ▮`);
        expect(reopens(name)).toBe(true);
        expect([name, (await editor.at(query)).labels.length > 0]).toEqual([name, true]);
      }
    });
  });

  describe.each(WRITTEN)('%s', (written) => {
    it('is offered the same with more of the query after it', async () => {
      expect((await editor.at(`FROM logs | ${written} | LIMIT 10`)).labels).toEqual(
        (await editor.at(`FROM logs | ${written}`)).labels
      );
    });

    it('is offered the same in a branch', async () => {
      expect((await editor.at(`FROM logs | FORK (${written}) (LIMIT 10)`)).labels).toEqual(
        (await editor.at(`FROM logs | ${written}`)).labels
      );
    });

    it('is offered the same on a line of its own', async () => {
      expect((await editor.at(`FROM logs\n  | ${written}`)).labels).toEqual(
        (await editor.at(`FROM logs | ${written}`)).labels
      );
    });
  });

  // Main offered something after such a comma in some commands, by accident rather than by
  // intent (WHERE offered AND, LIMIT its numbers): the owner decided on Dec 7 that none is valid.
  describe.each([
    'FROM logs | WHERE bytes > 1',
    'FROM logs | MV_EXPAND bytes',
    'FROM logs | DENSE_VECTOR vec = message',
    'PROMQL step=5m',
  ])('%s', (written) => {
    it('offers nothing after a comma, which the command does not take there', async () => {
      expect((await editor.at(`${written},▮`)).labels).toEqual([]);
      expect((await editor.at(`${written}, ▮`)).labels).toEqual([]);
    });
  });

  // A pipe ends a command: a word after one that is no command is not read by the one before.
  describe('after a word that is no command', () => {
    it.each([
      'FROM logs | FOO ▮',
      'FROM logs | KEEP status | FOO ▮',
      'FROM logs | WHERE status > 1 | FOO ▮',
      'FROM logs | WHERE status > 1 | FOO bar ▮',
      'FROM logs | SORT bytes | FOO ▮',
      'FROM logs | EVAL x = 1 | FOO bar, ▮',
      'FROM logs | STATS COUNT(*) BY status | FOO ▮',
      // Nor is it where a command starts: at the start of a query, or of a branch.
      'FOO ▮',
      'FOO bar ▮',
      'FROM logs | FORK (FOO ▮',
      'FROM logs | FORK (LIMIT 1 | FOO ▮',
    ])('offers nothing: %s', async (query) => {
      expect((await editor.at(query)).labels).toEqual([]);
    });

    it('offers the commands while the word is typed', async () => {
      expect((await editor.at('FROM logs | WHERE status > 1 | KE▮')).shown).toEqual(['KEEP']);
    });
  });

  // A name no column has may be one the query is given: what follows it is offered, as for any
  // other value. Where a name can be given, a lone word is that name.
  describe('after a name that no column has', () => {
    it('goes on as after a column, where a value is read', async () => {
      const known = (await editor.at('FROM logs | SORT bytes ▮')).labels;

      expect((await editor.at('FROM logs | SORT nope ▮')).labels.slice(0, 7)).toEqual(
        known.slice(0, 7)
      );
      expect((await editor.at('FROM logs | EVAL x = nope ▮')).labels).toEqual(
        expect.arrayContaining(['|', ','])
      );
      expect((await editor.at('FROM logs | SORT nope ASC ▮')).labels).toEqual(
        (await editor.at('FROM logs | SORT bytes ASC ▮')).labels
      );
    });

    it('goes on with the word right against it being typed', async () => {
      // What a value of an unknown type can be followed by, operators apart.
      expect((await editor.at('FROM logs | SORT nope ASC▮')).labels.slice(0, 7)).toEqual(
        (await editor.at('FROM logs | SORT bytes ASC▮')).labels.slice(0, 7)
      );
    });

    it('is the name of what follows, where one can be given', async () => {
      expect((await editor.at('FROM logs | COMPLETION nope ▮')).labels).toEqual(['=']);
    });
  });

  describe('what a command reads a value from', () => {
    const aggregating = [...aggFunctionDefinitions, ...timeSeriesAggFunctionDefinitions].map(
      ({ name }) => name.toUpperCase()
    );
    const grouping = groupingFunctionDefinitions.map(({ name }) => name.toUpperCase());

    it.each([
      'FROM logs | WHERE ▮',
      'FROM logs | EVAL x = ▮',
      'FROM logs | SORT ▮',
      'FROM logs | LIMIT 10 BY ▮',
      'FROM logs | LOOKUP JOIN hosts ON ▮',
      'ROW a = ▮',
    ])('offers no function that aggregates or groups at %s', async (query) => {
      const functions = (await editor.at(query)).ofKind('Function');

      expect(functions.length).toBeGreaterThan(20);
      expect(functions.filter((name) => [...aggregating, ...grouping].includes(name))).toEqual([]);
    });

    it('offers the functions that aggregate where rows are aggregated, and none inside one', async () => {
      const aggregates = (name: string) => aggregating.includes(name);
      const atStart = (await editor.at('FROM logs | STATS total = ▮')).ofKind('Function');
      const inside = (await editor.at('FROM logs | STATS total = SUM(▮')).ofKind('Function');

      expect(atStart.filter(aggregates)).toEqual(
        expect.arrayContaining(['AVG', 'COUNT', 'MAX', 'SUM'])
      );
      expect(inside.length).toBeGreaterThan(20);
      expect(inside.filter(aggregates)).toEqual([]);
    });

    it('offers the functions that group where rows are grouped, and none that aggregates', async () => {
      const functions = (await editor.at('FROM logs | STATS c = COUNT(*) BY ▮')).ofKind('Function');

      expect(functions).toEqual(expect.arrayContaining(['BUCKET', 'CATEGORIZE']));
      expect(functions.filter((name) => aggregating.includes(name))).toEqual([]);
    });

    it('leaves out the functions the license does not cover', async () => {
      const onBasic = createEditor({ license: 'basic' });
      const at = 'FROM logs | STATS c = COUNT(*) BY ▮';

      expect((await editor.at(at)).ofKind('Function')).toContain('CATEGORIZE');
      expect((await onBasic.at(at)).ofKind('Function')).not.toContain('CATEGORIZE');
    });
  });

  describe('in a dashboard, with its controls', () => {
    const inDashboard = createEditor({
      controls: [
        { key: 'st', value: 200, type: ESQLVariableType.VALUES },
        { key: 'fld', value: 'bytes', type: ESQLVariableType.FIELDS },
        { key: 'fn', value: 'AVG', type: ESQLVariableType.FUNCTIONS },
      ],
    });

    it('offers the controls of the kind a place takes, first', async () => {
      const value = (await inDashboard.at('FROM logs | WHERE status == ▮')).labels;
      const field = (await inDashboard.at('FROM logs | KEEP ▮')).labels;
      const aggregation = (await inDashboard.at('FROM logs | STATS ▮')).labels;

      expect(value.slice(0, 2)).toEqual(['Create control', '?st']);
      expect(field.slice(0, 2)).toEqual(['Create control', '??fld']);
      expect(aggregation.slice(0, 3)).toEqual(['Create control', 'BY', '??fn']);
    });

    it('offers them by name once the question mark is typed', async () => {
      expect((await inDashboard.at('FROM logs | WHERE status == ?▮')).labels).toEqual([
        'Create control',
        'st',
      ]);
      expect((await inDashboard.at('FROM logs | KEEP ??▮')).labels).toEqual([
        'Create control',
        'fld',
      ]);
    });

    it('offers, for two question marks, the kind of name the place takes', async () => {
      // A function where rows are aggregated, a field where they are grouped.
      expect((await inDashboard.at('FROM logs | STATS ??▮')).labels).toEqual([
        'Create control',
        'fn',
      ]);
      expect((await inDashboard.at('FROM logs | STATS COUNT(*) BY ??▮')).labels).toEqual([
        'Create control',
        'fld',
      ]);
      // A value can be compared with a field: the place takes none of its own, the marks say.
      expect((await inDashboard.at('FROM logs | WHERE status == ??▮')).labels).toEqual([
        'Create control',
        'fld',
      ]);
    });

    it('offers none for a question mark that is in a text', async () => {
      const inText = await inDashboard.at('FROM logs | WHERE message == "what?▮');

      expect(inText.labels).not.toContain('Create control');
      expect(inText.shown).toEqual([]);
      expect(
        (await inDashboard.at('FROM logs | WHERE message == "what?" AND status == ?▮')).labels
      ).toEqual(['Create control', 'st']);
    });

    it('offers none outside a dashboard', async () => {
      expect((await editor.at('FROM logs | KEEP ▮')).labels).not.toContain('Create control');
      expect((await editor.at('FROM logs | WHERE status == ▮')).labels).not.toContain(
        'Create control'
      );
    });
  });

  describe('where there are projects', () => {
    const serverless = createEditor({ isServerless: true });

    it('reads what is kept about the project of each document', async () => {
      const project = (name: string) => name.startsWith('_project.');

      expect((await serverless.at('FROM logs METADATA ▮')).labels.filter(project)).toEqual([
        '_project._alias',
        '_project._csp',
        '_project._id',
        '_project._organization',
        '_project._region',
        '_project._type',
      ]);
      expect((await editor.at('FROM logs METADATA ▮')).labels.filter(project)).toEqual([]);
    });
  });
});
