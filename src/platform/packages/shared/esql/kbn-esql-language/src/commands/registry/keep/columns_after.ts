/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import type { ESQLCommand } from '@elastic/esql/types';
import { walk } from '@elastic/esql';
import { matchesWildcardPattern } from '../../definitions/utils/regex';
import type { ESQLColumnData } from '../types';

const WILDCARD = '*';

// How exact a name is, as it is written: one written in full comes before a pattern, and a
// pattern before the wildcard alone.
const exactnessOf = (written: string): number => {
  if (!written.includes(WILDCARD)) {
    return 2;
  }

  return written === WILDCARD ? 0 : 1;
};

const matches = (written: string, name: string): boolean =>
  written.includes(WILDCARD) ? matchesWildcardPattern(written, name) : written === name;

/**
 * Where a column is placed among the ones kept: at the most exact of the names written that
 * match it, and at the last of those that are as exact. None, where no name matches it.
 */
const placeOf = (name: string, written: string[]): number | undefined =>
  written.reduce<number | undefined>((place, candidate, index) => {
    if (!matches(candidate, name)) {
      return place;
    }

    return place === undefined || exactnessOf(candidate) >= exactnessOf(written[place])
      ? index
      : place;
  }, undefined);

export const columnsAfter = (
  command: ESQLCommand,
  previousColumns: ESQLColumnData[],
  query: string
) => {
  const columnsToKeep: string[] = [];

  walk(command, {
    visitColumn: (node) => {
      columnsToKeep.push(node.parts.join('.'));
    },
  });

  // KEEP follows the written order and keeps the last occurrence of repeated columns.
  // For example, `KEEP a, b, a` returns `[b, a]`. The columns a pattern matches come where
  // it is written, in the order they had.
  // Multi-column IN uses this order to compare the fields on each side.
  return previousColumns
    .flatMap((column) => {
      const place = placeOf(column.name, columnsToKeep);

      return place === undefined ? [] : [{ column, place }];
    })
    .sort((first, second) => first.place - second.place)
    .map(({ column }) => column);
};
