/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { isCommandAllowed } from './gates';
import type { ICommandMetadata } from './registry';

const command = (metadata: Partial<ICommandMetadata> = {}) => ({
  metadata: { description: '', declaration: '', examples: [], ...metadata },
});

describe('whether a command can come next in a query', () => {
  it('can, where it asks for nothing', () => {
    expect(isCommandAllowed(command(), {})).toBe(true);
  });

  it('needs the license it asks for, and has none where the license is not known', () => {
    const licensed = command({ license: 'PLATINUM' as ICommandMetadata['license'] });
    const asked: string[] = [];
    const covers = (covered: boolean) => (license: string) => {
      asked.push(license);

      return covered;
    };

    expect(isCommandAllowed(licensed, {})).toBe(false);
    expect(isCommandAllowed(licensed, { hasMinimumLicenseRequired: covers(false) })).toBe(false);
    expect(isCommandAllowed(licensed, { hasMinimumLicenseRequired: covers(true) })).toBe(true);
    expect(asked).toEqual(['platinum', 'platinum']);
  });

  it('needs its tier only in the product that has tiers', () => {
    const tiered = command({ observabilityTier: 'COMPLETE' });

    expect(isCommandAllowed(tiered, {})).toBe(true);
    expect(
      isCommandAllowed(tiered, {
        activeProduct: { type: 'security', tier: 'essentials', product_lines: [] },
      })
    ).toBe(true);
    expect(
      isCommandAllowed(tiered, {
        activeProduct: { type: 'observability', tier: 'logs_essentials' },
      })
    ).toBe(false);
    expect(
      isCommandAllowed(tiered, { activeProduct: { type: 'observability', tier: 'complete' } })
    ).toBe(true);
  });

  it('needs a query that reads time series, where it works on them', () => {
    const overTimeSeries = command({ requiresTimeseriesSource: true });

    expect(isCommandAllowed(overTimeSeries, {})).toBe(false);
    expect(isCommandAllowed(overTimeSeries, { readsTimeSeries: true })).toBe(true);
  });

  it('does not come after the commands it says it does not come after', () => {
    const hidden = command({ hiddenAfterCommands: ['stats'] });

    expect(isCommandAllowed(hidden, { precedingCommandNames: ['from', 'where'] })).toBe(true);
    expect(isCommandAllowed(hidden, { precedingCommandNames: new Set(['from', 'stats']) })).toBe(
      false
    );
  });
});
