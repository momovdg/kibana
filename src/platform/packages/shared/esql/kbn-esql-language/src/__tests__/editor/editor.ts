/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { isColumn, isOptionNode, isSource, Parser } from '@elastic/esql';
import type { ESQLCallbacks, ESQLFieldWithMetadata } from '@kbn/esql-types';
import { LICENSE_TYPE } from '@kbn/licensing-types';
import { suggest } from '../../language';
import type { ISuggestionItem, ItemKind } from '../../commands/registry/types';
import { cluster as defaultCluster, type Cluster, type Mapping } from './cluster';

/** Where the cursor is, in the query of a scenario. */
export const CURSOR = '▮';

const METADATA_TYPES: Mapping = { _version: 'long', _score: 'double' };

const fieldsOf = (mapping: Mapping): ESQLFieldWithMetadata[] =>
  Object.entries(mapping).map(([name, type]) => ({ name, type, userDefined: false }));

const matches = (pattern: string, name: string): boolean =>
  new RegExp(`^${pattern.split('*').map(escapeRegExp).join('.*')}$`).test(name);

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The columns Elasticsearch answers a query with. The editor only asks for those of a
 * command that reads indices, at times narrowed down by a KEEP: what the other commands do
 * to the columns it works out itself.
 */
const columnsOf = ({ indices }: Cluster, query: string): ESQLFieldWithMetadata[] => {
  const [reading, next] = Parser.parse(query).root.commands;
  const read = (reading?.args ?? []).flatMap((arg) => (isSource(arg) ? [arg.name] : []));
  const mapping: Mapping = {};

  for (const [name, index] of Object.entries(indices)) {
    const names = [name, ...(index.aliases ?? [])];

    if (read.some((pattern) => names.some((known) => matches(pattern, known)))) {
      Object.assign(mapping, index.mapping);
    }
  }

  // The fields Elasticsearch keeps about each document come only where the query asks for them.
  for (const arg of reading?.args ?? []) {
    for (const field of isOptionNode(arg) && arg.name === 'metadata' ? arg.args : []) {
      if (isColumn(field)) {
        mapping[field.name] = METADATA_TYPES[field.name] ?? 'keyword';
      }
    }
  }

  const kept =
    next?.name === 'keep'
      ? next.args.flatMap((arg) => (isColumn(arg) ? [arg.parts.join('.')] : []))
      : [];

  return fieldsOf(mapping).filter(({ name }) => !kept.length || kept.includes(name));
};

/** What Kibana hands the editor to ask about the world outside it, answered from a cluster. */
export const callbacksOf = (cluster: Cluster): ESQLCallbacks => {
  const indices = Object.entries(cluster.indices);
  const withMode = (mode: string) =>
    indices
      .filter(([, index]) => index.mode === mode)
      .map(([name, { aliases = [] }]) => ({ name, mode, aliases }));

  return {
    getColumnsFor: async ({ query } = { query: '' }) => columnsOf(cluster, query),
    getSources: async () =>
      indices
        .filter(([, { mode }]) => mode !== 'lookup')
        .flatMap(([name, { hidden = false, aliases = [] }]) => [
          { name, hidden, type: 'Index' },
          ...aliases.map((alias) => ({ name: alias, hidden, type: 'Alias' })),
        ]),
    getTimeseriesIndices: async () => ({ indices: withMode('time_series') }),
    getJoinIndices: async () => ({ indices: withMode('lookup') }),
    getPolicies: async () =>
      Object.entries(cluster.policies).map(([name, { indices: sourceIndices, match, adds }]) => ({
        name,
        sourceIndices,
        matchField: match,
        enrichFields: adds,
      })),
    getInferenceEndpoints: async (task) => ({
      inferenceEndpoints: (cluster.inferenceEndpoints[task] ?? []).map((id) => ({
        inference_id: id,
        task_type: task,
      })),
    }),
    getLicense: async () => ({
      hasAtLeast: (required) => LICENSE_TYPE[required] <= LICENSE_TYPE[cluster.license],
    }),
    getActiveProduct: () => cluster.product,
    isServerless: cluster.isServerless ?? false,
    canSuggestVariables: () => cluster.controls !== undefined,
    getVariables: () => cluster.controls,
    getEditorExtensions: async (query) => ({
      recommendedQueries: Object.entries(cluster.recommendedQueries ?? {})
        .filter(([source]) => query.includes(source))
        .flatMap(([, queries]) => queries),
      recommendedFields: [],
    }),
    ...(cluster.histogramBars !== undefined && {
      getPreferences: async () => ({ histogramBarTarget: cluster.histogramBars as number }),
    }),
  };
};

/** The text an item writes, with the cursor where it is left: tab stops other than the last go. */
const written = ({ text, asSnippet }: ISuggestionItem): string => {
  if (!asSnippet) {
    return `${text}${CURSOR}`;
  }

  const filled = text.replace(/\$\{[1-9]\d*:([^}]*)\}/g, '$1').replace(/\$[1-9]\d*/g, '');
  const withCursor = filled.replace(/\$\{0:([^}]*)\}|\$0/, (_, selected = '') => CURSOR + selected);

  return withCursor.includes(CURSOR) ? withCursor : `${withCursor}${CURSOR}`;
};

/** What the editor shows at the cursor of a query. */
export interface Offered {
  /** The suggestions as the package returns them. */
  items: ISuggestionItem[];
  /** Their labels, in the order the editor lists them. */
  labels: string[];
  /**
   * The labels the popover is left with while a word is typed: the editor keeps the items
   * whose filter text, or label, the text they would replace is found in. They are in the
   * order of the whole list: the editor then puts first the ones that match best.
   */
  shown: string[];
  /** The labels of those of one kind, and of all but those of one kind, in the same order. */
  ofKind: (kind: ItemKind) => string[];
  except: (kind: ItemKind) => string[];
  /** One of them, by its label. */
  item: (label: string) => ISuggestionItem;
  /** The query after one of them is chosen, with the cursor where it is left. */
  accept: (label: string) => string;
  /** Whether choosing one of them opens the suggestions again. */
  reopens: (label: string) => boolean;
}

/**
 * Whether the editor keeps a text for what is typed, as its filter does in short: the first
 * letter typed starts a word of the text, and the others follow it in their order. Spaces
 * typed before the letters do not count.
 */
const isKeptFor = (typed: string, text: string): boolean => {
  const [first, ...others] = typed.trimStart().toLowerCase();
  const letters = text.toLowerCase();

  if (first === undefined) {
    return true;
  }

  const startsWord = (at: number) =>
    at === 0 ||
    !/[a-z0-9]/i.test(text[at - 1]) ||
    (/[A-Z]/.test(text[at]) && /[a-z]/.test(text[at - 1]));

  return [...letters].some((letter, at) => {
    if (letter !== first || !startsWord(at)) {
      return false;
    }

    let from = at + 1;

    return others.every((other) => {
      from = letters.indexOf(other, from) + 1;

      return from > 0;
    });
  });
};

const offered = (items: ISuggestionItem[], text: string, offset: number): Offered => {
  // Where an item says nothing of it, the editor replaces the word the cursor is at the end of.
  const word = /\w*$/.exec(text.slice(0, offset))?.[0] ?? '';
  const rangeOf = ({ rangeToReplace }: ISuggestionItem) =>
    rangeToReplace ?? { start: offset - word.length, end: offset };
  // The editor lists by sort text, and by label where an item has none.
  const sortKey = ({ sortText, label }: ISuggestionItem) => (sortText ?? label).toLowerCase();
  const listed = [...items].sort((a, b) =>
    sortKey(a) < sortKey(b) ? -1 : sortKey(a) > sortKey(b) ? 1 : 0
  );
  const item = (label: string): ISuggestionItem => {
    const found = listed.find((candidate) => candidate.label === label);

    if (!found) {
      throw new Error(
        `"${label}" is not offered. Offered: ${listed.map(({ label: l }) => l).join(', ')}`
      );
    }

    return found;
  };

  return {
    items,
    labels: listed.map(({ label }) => label),
    shown: listed
      .filter((candidate) =>
        isKeptFor(
          text.slice(rangeOf(candidate).start, offset),
          candidate.filterText ?? candidate.label
        )
      )
      .map(({ label }) => label),
    ofKind: (kind) =>
      listed.filter((candidate) => candidate.kind === kind).map(({ label }) => label),
    except: (kind) =>
      listed.filter((candidate) => candidate.kind !== kind).map(({ label }) => label),
    item,
    accept: (label) => {
      const chosen = item(label);
      const { start, end } = rangeOf(chosen);

      return `${text.slice(0, start)}${written(chosen)}${text.slice(end)}`;
    },
    reopens: (label) => item(label).command?.id === 'editor.action.triggerSuggest',
  };
};

/**
 * The editor, as a scenario uses it: the package is entered where the editor enters it, with
 * the query, where the cursor is, and what Kibana hands it. Nothing inside the package is
 * replaced; only the cluster is made up.
 */
export const createEditor = (changes: Partial<Cluster> = {}) => {
  const callbacks = callbacksOf({ ...defaultCluster, ...changes });
  const at = async (query: string): Promise<Offered> => {
    const offset = query.indexOf(CURSOR);

    if (offset < 0 || query.indexOf(CURSOR, offset + 1) >= 0) {
      throw new Error(`The query marks the cursor once, with ${CURSOR}: ${query}`);
    }

    const text = query.replace(CURSOR, '');

    return offered(await suggest(text, offset, callbacks), text, offset);
  };

  return {
    callbacks,
    /** What is offered where the cursor is marked in the query. */
    at,
    /**
     * The query a user ends with by choosing one suggestion after another, from where the
     * cursor is marked: each is chosen among what is offered after the one before it.
     */
    choose: async (query: string, ...labels: string[]): Promise<string> => {
      let current = query;

      for (const label of labels) {
        current = (await at(current)).accept(label);
      }

      return current;
    },
  };
};
