/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { LicenseType } from '@kbn/licensing-types';
import type { PricingProduct } from '@kbn/core-pricing-common/src/types';
import type { ICommand } from './registry';

/** What a query and where it runs say of the commands that can come next in it. */
export interface CommandGates {
  /** Whether the license there is covers the one a command asks for: none does, by default. */
  hasMinimumLicenseRequired?: (license: LicenseType) => boolean;
  /** The product the editor is in, with its tier. */
  activeProduct?: PricingProduct;
  /** Whether the query reads time series. */
  readsTimeSeries?: boolean;
  /** The commands written before the one that comes next: in its query, and in the header. */
  precedingCommandNames?: Iterable<string>;
}

/**
 * Whether a command can come next in a query: its license and its tier are there, the query
 * reads time series where it needs them, and no command it does not come after is written.
 * It is one rule wherever a command starts: after a pipe, and in the brackets of a branch.
 */
export const isCommandAllowed = (
  { metadata }: Pick<ICommand, 'metadata'>,
  { hasMinimumLicenseRequired, activeProduct, readsTimeSeries, precedingCommandNames }: CommandGates
): boolean => {
  const { license, observabilityTier, requiresTimeseriesSource, hiddenAfterCommands } = metadata;
  const hasLicense =
    !license || Boolean(hasMinimumLicenseRequired?.(license.toLocaleLowerCase() as LicenseType));
  const hasTier =
    !observabilityTier ||
    activeProduct?.type !== 'observability' ||
    activeProduct.tier === observabilityTier.toLocaleLowerCase();
  const hasItsSource = !requiresTimeseriesSource || readsTimeSeries === true;
  const preceding = new Set(precedingCommandNames);
  const comesAfterThem = !hiddenAfterCommands?.some((name) => preceding.has(name));

  return hasLicense && hasTier && hasItsSource && comesAfterThem;
};
