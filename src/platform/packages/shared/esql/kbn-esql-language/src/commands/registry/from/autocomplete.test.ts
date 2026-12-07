/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { createSpecAutocomplete } from '../../spec/spec_autocomplete';
import { isSubQuery, Parser } from '@elastic/esql';
import {
  expectSuggestions,
  getFieldNamesByType,
  suggest as suggestWithRanges,
} from '../../../__tests__/commands/autocomplete';
import { indexes, integrations, mockContext } from '../../../__tests__/commands/context_fixtures';
import { CPS_METADATA_FIELDS, METADATA_FIELDS } from '../options/metadata';
import {
  getRecommendedQueriesTemplates,
  getRecommendedQueriesTemplatesFromExtensions,
} from '../options/recommended_queries';
import type { ICommandCallbacks } from '../types';
import { fromCommand } from '.';
import { findAutocompleteAstPosition } from '../../../language/shared/parse_for_autocomplete_query';

const autocomplete = createSpecAutocomplete(fromCommand.spec);

const metadataFields = [...METADATA_FIELDS].sort();

const fromExpectSuggestions = (
  query: string,
  expectedSuggestions: string[],
  mockCallbacks?: ICommandCallbacks,
  context = mockContext,
  offset?: number
) => {
  return expectSuggestions(
    query,
    expectedSuggestions,
    context,
    'from',
    mockCallbacks,
    autocomplete,
    offset
  );
};

const subquerySuggestions = ['(FROM $0)', '(ROW $0)', '(TS $0)'];

const visibleIndices =
  mockContext.sources?.filter((source) => !source.hidden).map((source) => source.name) || [];

const visibleIntegrations = integrations.map((name) => ({
  name,
  hidden: name.startsWith('.'),
  type: 'Integration',
}));
const visibleDataSources = [...(mockContext.sources ?? []), ...visibleIntegrations].filter(
  (source) => !source.hidden
);

describe('FROM Autocomplete', () => {
  let mockCallbacks: ICommandCallbacks;
  beforeEach(() => {
    jest.clearAllMocks();

    // Reset mockContext.sources to original indexes
    mockContext.sources = indexes.map((name) => ({
      name,
      hidden: name.startsWith('.'),
      type: 'Index',
    }));

    // Reset mocks before each test to ensure isolation
    mockCallbacks = {
      getByType: jest.fn(),
    };

    const expectedFields = getFieldNamesByType('any', true);
    (mockCallbacks.getByType as jest.Mock).mockResolvedValue(
      expectedFields.map((name) => ({ label: name, text: name }))
    );
  });
  describe('... <sources> ...', () => {
    test('suggests Browse data sources in empty source slots when enabled', async () => {
      mockCallbacks = {
        ...mockCallbacks,
        canSuggestResourceBrowser: jest.fn().mockResolvedValue(true),
      };

      const suggest = async (query: string) => {
        const cursorPosition = query.length;
        const { command } = findAutocompleteAstPosition(query, cursorPosition);
        return autocomplete(query, command!, mockCallbacks, mockContext, cursorPosition);
      };

      const initialSlotLabels = (await suggest('FROM ')).map((s) => s.label);
      expect(initialSlotLabels).toContain('Browse data sources');

      const afterCommaLabels = (await suggest('FROM index, ')).map((s) => s.label);
      expect(afterCommaLabels).toContain('Browse data sources');
    });

    test('suggests visible indices on space', async () => {
      await fromExpectSuggestions(
        'from ',
        [...visibleIndices, ...subquerySuggestions],
        mockCallbacks
      );
      await fromExpectSuggestions(
        'FROM ',
        [...visibleIndices, ...subquerySuggestions],
        mockCallbacks
      );
      // A name that is no source yet: the sources, and no new line with it.
      await fromExpectSuggestions('from /index', visibleIndices, mockCallbacks);
    });

    test("doesn't create suggestions after an open quote", async () => {
      await fromExpectSuggestions('FROM " "', [], mockCallbacks, mockContext, 6);
    });

    test('does create suggestions after a closed quote', async () => {
      await fromExpectSuggestions(
        'FROM "lolz", ',
        [...visibleIndices, ...subquerySuggestions],
        mockCallbacks
      );
    });

    test('doesnt suggest indices twice', async () => {
      await fromExpectSuggestions(
        'from index, ',
        [...visibleIndices.filter((i) => i !== 'index'), ...subquerySuggestions],
        mockCallbacks
      );
    });

    test('suggests comma or pipe after complete index name', async () => {
      // As the editor inserts them: what follows the name comes with the name.
      const suggest = async (query: string) =>
        suggestWithRanges(query, mockContext, 'from', mockCallbacks, autocomplete);
      const suggestions = (await suggest('from index')).map((s) => s.text);

      expect(suggestions).toContain('index, ');
      expect(suggestions).toContain('index | ');
      expect(suggestions).toContain('index METADATA ');
      expect(suggestions).toContain('index\n');

      // A name in quotes is written whole once its quote is closed: what follows is offered.
      const suggestions2 = (await suggest('from index, "my-index"')).map((s) => s.text);

      expect(suggestions2).toContain(', ');
      expect(suggestions2).toContain(' | ');
    });

    test('can suggest integration data sources', async () => {
      const expectedSuggestions = visibleDataSources.map((source) => source.name);
      mockContext.sources = visibleDataSources;

      await fromExpectSuggestions(
        'from ',
        [...expectedSuggestions, ...subquerySuggestions],
        mockCallbacks
      );
      await fromExpectSuggestions(
        'FROM ',
        [...expectedSuggestions, ...subquerySuggestions],
        mockCallbacks
      );
      // Right against the comma, what comes next starts with a space.
      await fromExpectSuggestions(
        'FROM a,',
        [...expectedSuggestions.filter((i) => i !== 'a'), ...subquerySuggestions].map(
          (text) => ` ${text}`
        ),
        mockCallbacks
      );
      await fromExpectSuggestions(
        'from a, ',
        [...expectedSuggestions.filter((i) => i !== 'a'), ...subquerySuggestions],
        mockCallbacks
      );
      await fromExpectSuggestions(
        'from *,',
        [...expectedSuggestions, ...subquerySuggestions].map((text) => ` ${text}`),
        mockCallbacks
      );
    });

    test('suggests views from context.views alongside sources', async () => {
      const contextWithViews = {
        ...mockContext,
        views: [
          { name: 'my_saved_view', query: 'FROM logs | LIMIT 10' },
          { name: 'my-view', query: 'FROM metrics' },
        ],
      };
      const expectedFromSources = visibleIndices;
      const expectedFromViews = ['my_saved_view', 'my-view'];
      await fromExpectSuggestions(
        'from ',
        [...expectedFromSources, ...expectedFromViews, ...subquerySuggestions],
        mockCallbacks,
        contextWithViews
      );
      // View names appear when typing (fragment "my_")
      const getSuggestions = async (query: string) => {
        const cursorPosition = query.length;
        const { command } = findAutocompleteAstPosition(query, cursorPosition);
        return autocomplete(query, command!, mockCallbacks, contextWithViews, cursorPosition);
      };
      const suggestions = (await getSuggestions('FROM my_')).map((s) => s.text);
      expect(suggestions).toContain('my_saved_view');
      expect(suggestions).toContain('my-view');
    });

    test('suggests datasets from context.datasets alongside sources and views', async () => {
      const contextWithDatasets = {
        ...mockContext,
        views: [{ name: 'my_saved_view', query: 'FROM logs | LIMIT 10' }],
        datasets: [
          {
            name: 'my_dataset',
            data_source: 'prod_s3_logs',
            resource: 's3://logs-bucket/access/**/*.parquet',
          },
        ],
      };
      const expectedFromSources = visibleIndices;

      await fromExpectSuggestions(
        'from ',
        [...expectedFromSources, 'my_saved_view', 'my_dataset', ...subquerySuggestions],
        mockCallbacks,
        contextWithDatasets
      );

      const getSuggestions = async (query: string) => {
        const cursorPosition = query.length;
        const { command } = findAutocompleteAstPosition(query, cursorPosition);
        return autocomplete(query, command!, mockCallbacks, contextWithDatasets, cursorPosition);
      };
      const suggestions = await getSuggestions('FROM my_d');
      const datasetSuggestion = suggestions.find((suggestion) => suggestion.text === 'my_dataset');

      expect(datasetSuggestion).toBeDefined();
      expect(datasetSuggestion?.detail).toBe('Dataset');
    });
  });

  describe('... METADATA <fields>', () => {
    const metadataFieldsAndIndex = metadataFields.filter((field) => field !== '_index');

    test('on <// FROM something METADATA field1, /kbd>SPACE</kbd> without comma ",", suggests adding metadata', async () => {
      const recommendedQueries = getRecommendedQueriesTemplates({
        fromCommand: '',
        timeField: '@timestamp',
        categorizationField: 'keywordField',
      });
      const expected = [
        '\n',
        'METADATA ',
        ', ',
        '| ',
        ...recommendedQueries.map((query) => query.queryString),
      ].sort();

      await fromExpectSuggestions('from a, b ', expected, mockCallbacks);
    });

    test('partially-typed METADATA keyword', async () => {
      // While a word is typed, what can come there is offered: the editor filters by the word.
      const texts = (
        await suggestWithRanges('FROM index1 MET', mockContext, 'from', mockCallbacks, autocomplete)
      ).map(({ text }) => text);

      expect(texts).toContain('METADATA ');
      expect(texts).not.toContain('index1');
    });

    test('not before first index', async () => {
      mockContext.sources = visibleDataSources;
      await fromExpectSuggestions(
        'FROM MET',
        visibleDataSources.map((source) => source.name),
        mockCallbacks
      );
    });

    test('on <kbd>SPACE</kbd> after "METADATA" keyword suggests all metadata fields', async () => {
      await fromExpectSuggestions('from a, b METADATA ', metadataFields, mockCallbacks);
    });

    test('metadata field prefixes', async () => {
      await fromExpectSuggestions('from a, b METADATA _', metadataFields, mockCallbacks);
      await fromExpectSuggestions('from a, b METADATA _sour', metadataFields, mockCallbacks);
    });

    test('suggests CPS metadata fields only when serverless', async () => {
      await fromExpectSuggestions('from a, b METADATA _proj', metadataFields, mockCallbacks);
      await fromExpectSuggestions(
        'from a, b METADATA _proj',
        [...metadataFields, ...CPS_METADATA_FIELDS].sort(),
        { ...mockCallbacks, isServerless: true }
      );
    });

    test('on <kbd>SPACE</kbd> after "METADATA" column suggests command and pipe operators', async () => {
      await fromExpectSuggestions('from a, b metadata _index ', ['\n', ', ', '| '], mockCallbacks);
      await fromExpectSuggestions(
        'from a, b metadata _index, _source ',
        ['\n', ', ', '| '],
        mockCallbacks
      );
      await fromExpectSuggestions(
        `from a, b metadata ${METADATA_FIELDS.join(', ')} `,
        ['\n', '| '],
        mockCallbacks
      );
    });

    test('filters out already used metadata fields', async () => {
      await fromExpectSuggestions(
        'from a, b metadata _index, ',
        metadataFieldsAndIndex,
        mockCallbacks
      );
    });
  });

  describe('... (FROM <subquery>)', () => {
    const contextWithSubquery = {
      ...mockContext,
      isCursorInSubquery: true,
    };

    const recommendedQueries = getRecommendedQueriesTemplates({
      fromCommand: '',
      timeField: '@timestamp',
      categorizationField: 'keywordField',
    });

    const nextActionsWithMetadata = [
      '\n',
      'METADATA ',
      ', ',
      '| ',
      ...recommendedQueries.map((query) => query.queryString),
    ].sort();

    test('suggests subquery on space after FROM', async () => {
      await fromExpectSuggestions(
        'from ',
        [...visibleIndices, ...subquerySuggestions],
        mockCallbacks
      );
    });

    test('suggests subquery after comma', async () => {
      await fromExpectSuggestions(
        'from index, ',
        [...visibleIndices.filter((i) => i !== 'index'), ...subquerySuggestions],
        mockCallbacks
      );
    });

    // The command the cursor is in is the one of the query in brackets.
    const inSubquery = async (query: string) => {
      const offset = query.lastIndexOf(')');
      const [outer] = Parser.parse(query).root.commands;
      const [inner] = outer.args.flatMap((arg) => (isSubQuery(arg) ? arg.child.commands : []));
      const items = await autocomplete(query, inner, mockCallbacks, contextWithSubquery, offset);

      return items.map(({ text }) => text).sort();
    };

    test('does not suggest nested subqueries', async () => {
      expect(await inSubquery('FROM a, (FROM )')).toEqual([...visibleIndices].sort());
    });

    test('suggests pipe and comma after index in subquery', async () => {
      expect(await inSubquery('FROM a, (FROM index )')).toEqual(nextActionsWithMetadata);
    });

    test('suggests METADATA keyword in subquery', async () => {
      expect(await inSubquery('FROM a, (FROM index MET)')).toContain('METADATA ');
    });

    test('suggests pipe and comma after metadata field in subquery', async () => {
      expect(await inSubquery('FROM a, (FROM index METADATA _id )')).toEqual(['\n', ', ', '| ']);
    });
  });

  describe('standalone (isStandalone) queries', () => {
    const standaloneExtensions = {
      recommendedQueries: [
        {
          name: 'Search all metrics',
          query: 'TS metrics-*',
          description: 'Searches all available metrics',
          isStandalone: true,
        },
        {
          name: 'Logs Count by Host',
          query: 'from logs* | STATS count(*) by host',
        },
      ],
      recommendedFields: [],
    };

    const contextWithStandalone = {
      ...mockContext,
      editorExtensions: standaloneExtensions,
    };

    const extensionSuggestions = getRecommendedQueriesTemplatesFromExtensions(
      standaloneExtensions.recommendedQueries
    );

    test('standalone suggestion appears after space alongside other suggestions', async () => {
      const recommendedQueries = getRecommendedQueriesTemplates({
        fromCommand: '',
        timeField: '@timestamp',
        categorizationField: 'keywordField',
      });
      const expected = [
        '\n',
        'METADATA ',
        ', ',
        '| ',
        ...recommendedQueries.map((query) => query.queryString),
        ...extensionSuggestions.map((s) => s.text),
      ].sort();

      await fromExpectSuggestions('from index ', expected, mockCallbacks, contextWithStandalone);
    });

    test('standalone suggestion has empty text, no rangeToReplace, and a command with queryText', async () => {
      const standaloneSuggestion = extensionSuggestions.find(
        (s) => s.label === 'Search all metrics'
      );

      expect(standaloneSuggestion).toBeDefined();
      expect(standaloneSuggestion!.text).toBe('');
      expect(standaloneSuggestion!.rangeToReplace).toBeUndefined();
      expect(standaloneSuggestion!.command).toEqual({
        id: 'esql.recommendedQuery.accept',
        title: 'Accept recommended query',
        arguments: [
          {
            queryLabel: 'Search all metrics',
            queryText: 'TS metrics-*',
          },
        ],
      });
    });

    test('non-standalone extension suggestions have non-empty text', async () => {
      const regularSuggestion = extensionSuggestions.find((s) => s.label === 'Logs Count by Host');

      expect(regularSuggestion).toBeDefined();
      expect(regularSuggestion!.text).not.toBe('');
    });
  });
});
