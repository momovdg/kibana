/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { BehaviorSubject } from 'rxjs';
import type { DefaultEmbeddableApi } from '@kbn/embeddable-plugin/public';
import { initializeDataLoadingManager } from './data_loading_manager';

const createChild = ({
  isLoading,
  canCancel,
}: {
  isLoading: boolean;
  canCancel: boolean;
}): DefaultEmbeddableApi & { dataLoading$: BehaviorSubject<boolean | undefined> } =>
  ({
    dataLoading$: new BehaviorSubject<boolean | undefined>(isLoading),
    ...(canCancel ? { cancelRequests: jest.fn() } : {}),
  } as unknown as DefaultEmbeddableApi & { dataLoading$: BehaviorSubject<boolean | undefined> });

const setup = (children: { [key: string]: DefaultEmbeddableApi }) => {
  const children$ = new BehaviorSubject(children);
  const { api, internalApi, cleanup } = initializeDataLoadingManager(children$);
  return { api, internalApi, cleanup, children$ };
};

describe('initializeDataLoadingManager', () => {
  describe('cancellableDataLoading$', () => {
    test('is true while a panel that can cancel its requests is loading', () => {
      const { internalApi, cleanup } = setup({
        cancellable: createChild({ isLoading: true, canCancel: true }),
      });

      expect(internalApi.cancellableDataLoading$.getValue()).toBe(true);
      cleanup();
    });

    test('ignores loading panels that cannot cancel their requests', () => {
      const { api, internalApi, cleanup } = setup({
        cancellable: createChild({ isLoading: false, canCancel: true }),
        notCancellable: createChild({ isLoading: true, canCancel: false }),
      });

      // The panel still counts as loading for the dashboard as a whole
      expect(api.dataLoading$.getValue()).toBe(true);
      expect(internalApi.cancellableDataLoading$.getValue()).toBe(false);
      cleanup();
    });

    test('settles once the cancellable panels finish loading', () => {
      const cancellable = createChild({ isLoading: true, canCancel: true });
      const { internalApi, cleanup } = setup({
        cancellable,
        notCancellable: createChild({ isLoading: true, canCancel: false }),
      });

      cancellable.dataLoading$.next(false);

      expect(internalApi.cancellableDataLoading$.getValue()).toBe(false);
      cleanup();
    });

    test('follows panels added after initialization', () => {
      const { children$, internalApi, cleanup } = setup({});
      expect(internalApi.cancellableDataLoading$.getValue()).toBeFalsy();

      children$.next({ cancellable: createChild({ isLoading: true, canCancel: true }) });

      expect(internalApi.cancellableDataLoading$.getValue()).toBe(true);
      cleanup();
    });
  });
});
