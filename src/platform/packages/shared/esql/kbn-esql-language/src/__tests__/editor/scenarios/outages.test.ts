/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import type { ESQLCallbacks } from '@kbn/esql-types';
import { createEditor } from '../editor';

/** A place in a query for each thing the editor asks Kibana about. */
const PLACES: Array<[asks: keyof ESQLCallbacks, query: string]> = [
  ['getColumnsFor', 'FROM logs | KEEP ▮'],
  ['getColumnsFor', 'FROM logs | WHERE ▮'],
  ['getColumnsFor', 'FROM logs | STATS COUNT(*) BY ▮'],
  ['getSources', 'FROM ▮'],
  ['getTimeseriesIndices', 'TS ▮'],
  ['getJoinIndices', 'FROM logs | LOOKUP JOIN ▮'],
  ['getPolicies', 'FROM logs | ENRICH ▮'],
  ['getInferenceEndpoints', 'FROM articles | RERANK "q" ON title WITH { "inference_id": ▮'],
  ['getInferenceEndpoints', 'FROM articles | COMPLETION "p" WITH { "inference_id": ▮'],
  ['getLicense', 'FROM logs | ▮'],
  ['getEditorExtensions', '▮'],
];

describe('when what Kibana is asked for is not there', () => {
  // Kibana hands the editor its callbacks as they are, and the package passes a failure on, as
  // main does: the request fails and the editor shows nothing for it. Offering what the
  // language says without what is asked of Kibana would be a change of behaviour to put to
  // the owner; this records what is.
  describe.each(PLACES)('%s fails', (asks, query) => {
    it(`fails the request at ${query}`, async () => {
      const editor = createEditor({}, { failing: [asks] });

      await expect(editor.at(query)).rejects.toThrow(`${asks} is down`);
    });
  });

  describe('Kibana hands the editor nothing', () => {
    const editor = createEditor({}, 'no callbacks');

    it.each(PLACES.map(([, query]) => query))('still answers at %s', async (query) => {
      await expect(editor.at(query)).resolves.toBeDefined();
    });

    it('offers what the language itself says: the commands and their keywords', async () => {
      expect((await editor.at('▮')).labels).toEqual(expect.arrayContaining(['FROM', 'ROW']));
      expect((await editor.at('FROM logs | ▮')).labels).toEqual(
        expect.arrayContaining(['KEEP', 'STATS', 'WHERE'])
      );
      expect((await editor.at('FROM logs | SORT bytes ▮')).labels).toEqual(
        expect.arrayContaining(['ASC', 'DESC', 'NULLS FIRST', '|'])
      );
    });
  });
});
