/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { mockContext } from '../../../__tests__/commands/context_fixtures';
import { fitsSlot } from '.';
import type { WrittenValue } from '../read/reading';
import type { References } from '../read/references';
import { slot } from '../types';

const [policyName] = [...(mockContext.policies?.keys() ?? [])];
const [policyField] = mockContext.policies?.get(policyName)?.enrichFields ?? [];
const [queryColumn] = [...mockContext.columns.keys()];

const policy = slot('entity', { entity: 'policy' });
const field = slot('column', { of: policy });
const column = slot('column');
const name = slot('newName');

const written = (node: WrittenValue['slot'], text: string, rest: Partial<WrittenValue> = {}) =>
  ({ slot: node, text, index: 0, end: 1, ...rest }) as WrittenValue;

/** A command in which a policy is written, or none. */
const referencesWith = (policyWritten?: string): References => ({
  writtenFor: () => [],
  isEmptyBesidesCursor: () => true,
  after: () => [],
  valueOf: (asked) => (asked === policy ? policyWritten : undefined),
});

const fits = fitsSlot({ context: mockContext, references: referencesWith(`_any:${policyName}`) });
const fitsWithNoPolicy = fitsSlot({ context: mockContext, references: referencesWith() });

describe('whether a written value can be what its slot takes', () => {
  it('is so for a column the query has', () => {
    expect(fits(written(column, queryColumn))).toBe(true);
    expect(fits(written(column, 'no_such_column'))).toBe(false);
  });

  it('is so for a field of the entity the slot points at, not for a column of the query', () => {
    expect(fits(written(field, policyField))).toBe(true);
    expect(fits(written(field, queryColumn))).toBe(false);
    expect(fitsWithNoPolicy(written(field, policyField))).toBe(false);
  });

  it('is so for a new name that the query does not have', () => {
    expect(fits(written(name, 'no_such_column'))).toBe(true);
    expect(fits(written(name, queryColumn))).toBe(false);
  });

  it('is so for a new name that is not one of what it names could read', () => {
    expect(fits(written(name, queryColumn, { naming: field }))).toBe(true);
    expect(fits(written(name, policyField, { naming: field }))).toBe(false);
  });
});
