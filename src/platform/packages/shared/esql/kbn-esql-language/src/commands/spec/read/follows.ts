/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { Reading } from './reading';
import { isWrittenInBraces, textToFillOf } from '../roles';
import type { SpecNode, SymbolNode } from '../types';

const symbolOf = (node: SpecNode | undefined): SymbolNode['text'] | undefined =>
  node?.kind === 'symbol' ? node.text : undefined;

const opensBraces = (node: SpecNode | undefined): boolean =>
  node?.kind === 'slot' && isWrittenInBraces(node);

const opensClause = (node: SpecNode): boolean => node.kind === 'word' && node.opensClause === true;

/** What always comes right after a part of a spec: the editor writes it with that part. */
export type Follows = Pick<Reading, 'followedBy' | 'opensMap' | 'filledWith'>;

/** The text to fill in that comes after a symbol, with the keyword that closes the clause. */
const filledWith = ([value, closing]: readonly SpecNode[]): Follows['filledWith'] => {
  const text = value?.kind === 'slot' ? textToFillOf(value) : undefined;

  return text === undefined
    ? undefined
    : { text, ...(closing?.kind === 'keyword' && { closedBy: closing.text }) };
};

/** What comes right after the part at a position, among the parts it is written with. */
export const followsOf = (nodes: readonly SpecNode[], position: number): Follows => {
  const followedBy = symbolOf(nodes[position + 1]);

  return {
    followedBy,
    opensMap: opensBraces(nodes[position + 1]),
    filledWith: opensClause(nodes[position]) ? filledWith(nodes.slice(position + 2)) : undefined,
  };
};
