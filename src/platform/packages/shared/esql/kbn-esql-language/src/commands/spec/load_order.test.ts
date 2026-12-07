/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

/**
 * The registry holds the specs, and the code that reads them asks the registry about the other
 * commands: neither can need to be loaded first.
 */
describe('loading the registry and the code that reads specs', () => {
  it('works with the code that reads specs loaded first', async () => {
    await jest.isolateModulesAsync(async () => {
      await import('./spec_autocomplete');
      const { esqlCommandRegistry } = await import('../registry');

      expect(esqlCommandRegistry.getAllCommandNames()).toContain('stats');
    });
  });

  it('works with a spec of a command loaded first', async () => {
    await jest.isolateModulesAsync(async () => {
      await import('../registry/stats/spec');
      await import('./spec_autocomplete');
      const { esqlCommandRegistry } = await import('../registry');

      expect(esqlCommandRegistry.getAllCommandNames()).toContain('stats');
    });
  });

  it('works with the registry loaded first', async () => {
    await jest.isolateModulesAsync(async () => {
      const { esqlCommandRegistry } = await import('../registry');
      await import('./spec_autocomplete');

      expect(esqlCommandRegistry.getAllCommandNames()).toContain('stats');
    });
  });
});
