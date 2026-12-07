/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { uniqBy } from 'lodash';
import type { ICommandCallbacks } from '../../../registry/types';
import type { KindAsked, SlotNode } from '../types';
import { partsOf, type CommandSpec, type SpecNode } from '../../types';
import { entityOf } from './entity';
import type { KnownOfQuery } from './type';
import { kindsOf } from '..';

const slotsOf = (nodes: readonly SpecNode[]): SlotNode[] =>
  partsOf(nodes).flatMap((node) => (node.kind === 'slot' ? [node] : []));

// The kinds of a spec do not change: they are found once.
const kindsBySpec = new WeakMap<CommandSpec, KindAsked[]>();

/** The kinds of entity a spec names, each once for what it is asked for. */
export const kindsIn = (spec: CommandSpec): KindAsked[] => {
  const found =
    kindsBySpec.get(spec) ??
    uniqBy(slotsOf(spec).flatMap(kindsOf), ({ kind, purpose = '' }) => `${kind} ${purpose}`);

  kindsBySpec.set(spec, found);

  return found;
};

/** The context of a command, with what the kinds of entity its spec names ask the editor for. */
export const loadEntities = async (
  spec: CommandSpec,
  callbacks: ICommandCallbacks | undefined,
  context: KnownOfQuery | undefined
): Promise<KnownOfQuery | undefined> => {
  const { resources } = callbacks ?? {};
  const kinds = resources ? kindsIn(spec) : [];

  if (!resources || !kinds.length) {
    return context;
  }

  const known = await Promise.all(
    kinds.map(({ kind, purpose }) => entityOf(kind).load?.(resources, context, purpose))
  );

  return {
    columns: new Map(),
    ...context,
    entities: Object.assign({}, context?.entities, ...known),
  };
};
