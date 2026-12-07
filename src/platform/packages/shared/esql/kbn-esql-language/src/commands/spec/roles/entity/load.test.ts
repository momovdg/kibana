/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { mockContext } from '../../../../__tests__/commands/context_fixtures';
import type { EditorResources } from '../../../registry/types';
import { choice, keyword, optional, repeat, slot, type CommandSpec } from '../../types';
import { kindsIn, loadEntities } from './load';

const policy = slot('entity', { entity: 'policy' });
const endpoints = (task: string) =>
  slot('map', {
    parameters: { id: { type: 'string', valuesOf: 'inferenceEndpoint', valuesFor: task } },
  });

const spec: CommandSpec = [
  choice([policy], [slot('subquery', { standsFor: 'source' })]),
  optional(keyword('ON'), repeat(slot('entity', { entity: 'policy' }))),
  optional(keyword('WITH'), endpoints('rerank')),
];

const resources = (): jest.Mocked<Required<EditorResources>> =>
  ({
    getPolicies: jest.fn(async () => [
      { name: 'found', sourceIndices: [], matchField: 'a', enrichFields: ['b'] },
    ]),
    getSources: jest.fn(async () => [{ name: 'index', hidden: false }]),
    getViews: jest.fn(async () => ({ views: [] })),
    getDatasets: jest.fn(async () => ({ datasets: [] })),
    getJoinIndices: jest.fn(async () => ({ indices: [] })),
    getTimeseriesIndices: jest.fn(async () => ({ indices: [] })),
    getInferenceEndpoints: jest.fn(async (task: string) => ({
      inferenceEndpoints: [{ inference_id: `for_${task}`, task_type: task }],
    })),
    getEditorExtensions: jest.fn(),
    getPreferences: jest.fn(),
    canSuggestVariables: jest.fn(),
    getVariables: jest.fn(),
  }) as unknown as jest.Mocked<Required<EditorResources>>;

describe('the kinds of entity a spec names', () => {
  it('are found wherever they are in it, each once for what it is asked for', () => {
    expect(kindsIn(spec)).toEqual([
      { kind: 'policy' },
      { kind: 'source' },
      { kind: 'inferenceEndpoint', purpose: 'rerank' },
    ]);
  });

  it('are asked once for each purpose a spec has for them', () => {
    expect(kindsIn([endpoints('a'), endpoints('b'), endpoints('a')])).toHaveLength(2);
  });

  it('ask the editor for what they know, and no other kind does', async () => {
    const editor = resources();
    const known = await loadEntities(spec, { resources: editor }, mockContext);

    expect(known?.entities?.policy?.get('found')?.enrichFields).toEqual(['b']);
    expect(known?.entities?.source?.sources).toEqual([{ name: 'index', hidden: false }]);
    expect(known?.entities?.inferenceEndpoint?.map(({ inference_id: id }) => id)).toContain(
      'for_rerank'
    );
    // Each kind keeps what it is given under its own name: the rest of the context is as it was.
    expect(known?.policies).toBe(mockContext.policies);
    expect(known?.entities?.lookupIndex).toBe(mockContext.entities?.lookupIndex);
    expect(known?.columns).toBe(mockContext.columns);
    expect(editor.getInferenceEndpoints).toHaveBeenCalledWith('rerank');
    expect(editor.getJoinIndices).not.toHaveBeenCalled();
    expect(editor.getTimeseriesIndices).not.toHaveBeenCalled();
    // What the editor recommends is asked for where it is offered, not before.
    expect(editor.getEditorExtensions).not.toHaveBeenCalled();
  });

  it('keep the endpoints a function of the command asked for next to their own', async () => {
    const asked = { inference_id: 'for_a_function', task_type: 'text_embedding' };
    const known = await loadEntities(
      [endpoints('rerank')],
      { resources: resources() },
      { ...mockContext, inferenceEndpoints: [asked] }
    );

    expect(known?.entities?.inferenceEndpoint?.map(({ inference_id: id }) => id)).toEqual([
      'for_a_function',
      'for_rerank',
    ]);
  });

  it('leave what is known as it is where the editor cannot be asked', async () => {
    expect(await loadEntities(spec, {}, mockContext)).toBe(mockContext);
    expect(await loadEntities(spec, undefined, undefined)).toBeUndefined();
  });

  it('ask nothing for a spec that names none', async () => {
    const editor = resources();

    expect(await loadEntities([slot('newName')], { resources: editor }, mockContext)).toBe(
      mockContext
    );
    expect(editor.getPolicies).not.toHaveBeenCalled();
  });
});
