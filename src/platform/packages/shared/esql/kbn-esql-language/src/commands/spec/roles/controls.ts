/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ICommandContext } from '../../registry/types';
import type { OfferContext } from '../offer/offer';

type Asked = Pick<OfferContext, 'callbacks' | 'context'>;

/**
 * The controls of the editor: whether it can make one, and the ones that exist. The editor
 * is asked where it can be; without it, what is known already is all there is.
 */
export const controlsOf = ({
  callbacks,
  context,
}: Asked): Pick<ICommandContext, 'supportsControls' | 'variables'> => {
  const { resources } = callbacks ?? {};

  return resources
    ? {
        supportsControls: resources.canSuggestVariables?.() ?? false,
        variables: resources.getVariables?.(),
      }
    : { supportsControls: context?.supportsControls, variables: context?.variables };
};

/** What the editor knows, with its controls: for what proposes them where a value is written. */
export const withControls = <Context extends Asked>(asked: Context): Context =>
  asked.context ? { ...asked, context: { ...asked.context, ...controlsOf(asked) } } : asked;

/** What the editor knows, without its controls: for where no value can be one. */
export const withoutControls = <Context extends Asked>(asked: Context): Context =>
  asked.context
    ? { ...asked, context: { ...asked.context, supportsControls: false, variables: undefined } }
    : asked;
