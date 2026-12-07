/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { SlotNode, SpecNode } from '../types';

/*
 * A part of a spec that is given a name, as `name = value`: a new name, its `=`, and the part.
 */

/** Whether a part is given a name: a new name and its `=` come right before it. */
export const isGivenName = (nodes: readonly SpecNode[], position: number): boolean => {
  const [name, symbol] = [nodes[position - 2], nodes[position - 1]];

  return (
    name?.kind === 'slot' &&
    name.role === 'newName' &&
    symbol?.kind === 'symbol' &&
    symbol.text === '='
  );
};

/**
 * Whether a part is the `=` that gives a column its name: a new name comes right before it,
 * and what is named is a value. A query in brackets that is given a name is no column.
 */
export const namesColumn = (nodes: readonly SpecNode[], position: number): boolean => {
  const named = nodes[position + 1];

  return isGivenName(nodes, position + 1) && !(named?.kind === 'slot' && named.role === 'subquery');
};

/** For a new name: the slot it is the name of, which comes right after its `=`. */
export const slotNamedBy = (nodes: readonly SpecNode[], position: number): SlotNode | undefined => {
  const named = nodes[position + 2];

  return named?.kind === 'slot' && isGivenName(nodes, position + 2) ? named : undefined;
};
