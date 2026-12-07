/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { isColumn, isOptionNode, isSource, Parser } from '@elastic/esql';
import { SOURCES_TYPES, type ESQLCallbacks, type ESQLFieldWithMetadata } from '@kbn/esql-types';
import { LICENSE_TYPE } from '@kbn/licensing-types';
import { suggest } from '../../language';
import type { ISuggestionItem, ItemKind } from '../../commands/registry/types';
import { cluster as defaultCluster, type Cluster, type Mapping } from './cluster';

/** Where the cursor is, in the query of a scenario. */
export const CURSOR = '▮';

/** The key that moves the cursor to the next place a chosen suggestion left to fill in. */
export const TAB = Symbol('Tab');

// The characters that open the suggestions when typed, as the editor registers them.
const OPENING_CHARACTERS = ['(', ' ', '[', '?'];

const OPEN_SUGGESTIONS = 'editor.action.triggerSuggest';
const SEVERAL_COMMANDS = 'esql.multiCommands';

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
      if (isColumn(field) && !field.incomplete) {
        mapping[field.name] = METADATA_TYPES[field.name] ?? 'keyword';
      }
    }
  }

  const kept =
    next?.name === 'keep'
      ? next.args.flatMap((arg) => (isColumn(arg) ? [arg.parts.join('.')] : []))
      : [];

  return fieldsOf(mapping).filter(
    ({ name }) => !kept.length || kept.some((pattern) => matches(pattern, name))
  );
};

const SOURCE_TYPES = {
  time_series: SOURCES_TYPES.TIMESERIES,
  lookup: SOURCES_TYPES.LOOKUP,
} as const;

/** What Kibana hands the editor to ask about the world outside it, answered from a cluster. */
export const callbacksOf = (cluster: Cluster): ESQLCallbacks => {
  const indices = Object.entries(cluster.indices);
  const withMode = (mode: string) =>
    indices
      .filter(([, index]) => index.mode === mode)
      .map(([name, { aliases = [] }]) => ({ name, mode, aliases }));

  return {
    getColumnsFor: async ({ query } = { query: '' }) => columnsOf(cluster, query),
    // Every index is a source, of the type its mode gives it, and so is each of its aliases.
    getSources: async () => [
      ...indices.flatMap(([name, { mode, hidden = false, aliases = [] }]) => [
        { name, hidden, type: mode ? SOURCE_TYPES[mode] : SOURCES_TYPES.INDEX },
        ...aliases.map((alias) => ({ name: alias, hidden, type: SOURCES_TYPES.ALIAS })),
      ]),
      ...Object.entries(cluster.integrations ?? {}).map(([name, { title, dataStreams }]) => ({
        name,
        hidden: false,
        type: SOURCES_TYPES.INTEGRATION,
        ...(title && { title }),
        dataStreams: dataStreams.map((stream) => ({ name: stream })),
      })),
    ],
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
    ...(cluster.canCreateLookupIndex && { canCreateLookupIndex: async () => true }),
    ...(cluster.views && { getViews: async () => ({ views: cluster.views ?? [] }) }),
    ...(cluster.datasets && { getDatasets: async () => ({ datasets: cluster.datasets ?? [] }) }),
    ...(cluster.resourceBrowser && { canSuggestResourceBrowser: async () => true }),
    getActiveProduct: () => cluster.product,
    isServerless: cluster.isServerless ?? false,
    canSuggestVariables: () => cluster.controls !== undefined,
    getVariables: () => cluster.controls,
    getEditorExtensions: async (query) => ({
      recommendedQueries: Object.entries(cluster.recommendedQueries ?? {})
        .filter(([source]) => query.includes(source))
        .flatMap(([, queries]) => queries),
      recommendedFields: (cluster.recommendedFields ?? []).filter(({ pattern }) =>
        query.includes(pattern)
      ),
    }),
    ...(cluster.histogramBars !== undefined && {
      getPreferences: async () => ({ histogramBarTarget: cluster.histogramBars as number }),
    }),
  };
};

/**
 * The text an item writes, once for each place it leaves to fill in, with the cursor at that
 * place: the editor goes through them in their order, the last being where the item ends or
 * the place it marks as the last. What an item proposes for a place stays written after the
 * cursor: the editor selects it, to be typed over.
 */
const written = ({ text, asSnippet }: ISuggestionItem): string[] => {
  if (!asSnippet) {
    return [`${text}${CURSOR}`];
  }

  const places = new Map<number, number>();
  let filled = '';
  let read = 0;

  for (const stop of text.matchAll(/\$\{(\d+):([^}]*)\}|\$(\d+)/g)) {
    const [whole, numbered, proposed = '', bare] = stop;
    const place = Number(numbered ?? bare);

    filled += text.slice(read, stop.index);
    read = stop.index + whole.length;

    if (!places.has(place)) {
      places.set(place, filled.length);
    }

    filled += proposed;
  }

  filled += text.slice(read);

  const last = places.get(0) ?? filled.length;
  const inOrder = [...places]
    .filter(([place]) => place > 0)
    .sort(([a], [b]) => a - b)
    .map(([, at]) => at);

  return [...inOrder, last].map((at) => `${filled.slice(0, at)}${CURSOR}${filled.slice(at)}`);
};

/** Whether choosing an item opens the suggestions again, on its own or among what it runs. */
const opensSuggestions = ({ command }: ISuggestionItem): boolean => {
  if (command?.id !== SEVERAL_COMMANDS) {
    return command?.id === OPEN_SUGGESTIONS;
  }

  const [{ commands = '[]' } = {}] = (command.arguments ?? []) as Array<{ commands?: string }>;

  return (JSON.parse(commands) as Array<{ id?: string }>).some(({ id }) => id === OPEN_SUGGESTIONS);
};

/** What the editor shows at the cursor of a query. */
export interface Offered {
  /** The suggestions as the package returns them. */
  items: ISuggestionItem[];
  /** Their labels, in the order the editor lists them where no word narrows them down. */
  labels: string[];
  /**
   * The labels the popover is left with by the word at the cursor: the editor keeps the items
   * whose filter text, or label, the text they would replace is found in, and puts first the
   * ones that match best. Here those the text starts come first, the others in their order.
   */
  shown: string[];
  /** The labels of those of one kind, in the order of the whole list. */
  ofKind: (kind: ItemKind) => string[];
  /** The query after one of them is chosen, with the cursor where it is left first. */
  accept: (label: string) => string;
  /**
   * The same query once for each place the chosen one leaves to fill in, in the order Tab
   * goes through them.
   */
  places: (label: string) => string[];
  /** Whether choosing one of them opens the suggestions again. */
  reopens: (label: string) => boolean;
  /** One of them as the package returns it: its kind, detail, sort text, range and command. */
  item: (label: string) => ISuggestionItem;
  /**
   * All of them, one to a line, as the editor would list them: for a scenario that is being
   * written, to see what is offered. Print it with `console.log`; nothing is written to a file.
   */
  dump: () => string;
}

const dumpOf = (listed: ISuggestionItem[]): string =>
  listed
    .map(({ label, kind, text, sortText, detail, rangeToReplace, command }) =>
      [
        label,
        kind,
        `text=${JSON.stringify(text)}`,
        rangeToReplace && `range=${rangeToReplace.start}-${rangeToReplace.end}`,
        sortText && `sort=${sortText}`,
        command && `command=${command.id}`,
        detail && `detail=${JSON.stringify(detail)}`,
      ]
        .filter(Boolean)
        .join(' | ')
    )
    .join('\n');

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

const wordBefore = (text: string, offset: number): string =>
  /\w*$/.exec(text.slice(0, offset))?.[0] ?? '';

/**
 * What the editor shows at a cursor from the suggestions it was given at a place: that
 * cursor, or the place before it where the popover opened and has stayed since.
 */
const offered = (
  items: ISuggestionItem[],
  text: string,
  opened: number,
  cursor: number
): Offered => {
  // Where an item says nothing of it, the editor replaces the word the cursor was at the end
  // of. What is typed since is replaced with it.
  const word = wordBefore(text, opened);
  const startOf = ({ rangeToReplace }: ISuggestionItem) =>
    rangeToReplace?.start ?? opened - word.length;
  const endOf = ({ rangeToReplace }: ISuggestionItem) =>
    (rangeToReplace?.end ?? opened) + cursor - opened;
  // The editor lists by sort text, and by label where an item has none.
  const sortKey = ({ sortText, label }: ISuggestionItem) => (sortText ?? label).toLowerCase();
  const listed = [...items].sort((a, b) =>
    sortKey(a) < sortKey(b) ? -1 : sortKey(a) > sortKey(b) ? 1 : 0
  );
  const typedFor = (candidate: ISuggestionItem) => text.slice(startOf(candidate), cursor);
  const filterText = ({ filterText: given, label }: ISuggestionItem) => given ?? label;
  const kept = listed.filter((candidate) => isKeptFor(typedFor(candidate), filterText(candidate)));
  const isStarted = (candidate: ISuggestionItem) =>
    filterText(candidate).toLowerCase().startsWith(typedFor(candidate).trimStart().toLowerCase());
  const find = (label: string): ISuggestionItem => {
    const found = listed.find((candidate) => candidate.label === label);

    if (!found) {
      throw new Error(
        `"${label}" is not offered. Offered: ${listed.map(({ label: l }) => l).join(', ')}`
      );
    }

    return found;
  };
  const places = (label: string): string[] => {
    const chosen = find(label);

    return written(chosen).map(
      (inserted) => `${text.slice(0, startOf(chosen))}${inserted}${text.slice(endOf(chosen))}`
    );
  };

  return {
    items,
    labels: listed.map(({ label }) => label),
    shown: [...kept.filter(isStarted), ...kept.filter((candidate) => !isStarted(candidate))].map(
      ({ label }) => label
    ),
    ofKind: (kind) =>
      listed.filter((candidate) => candidate.kind === kind).map(({ label }) => label),
    places,
    accept: (label) => places(label)[0],
    reopens: (label) => opensSuggestions(find(label)),
    item: find,
    dump: () => dumpOf(listed),
  };
};

/**
 * What can go wrong with what Kibana hands the editor: it hands none at all, or some of what
 * it is asked for fails, as a service does that is down.
 */
export type Outage = 'no callbacks' | { failing: Array<keyof ESQLCallbacks> };

const withOutage = (callbacks: ESQLCallbacks, outage?: Outage): ESQLCallbacks | undefined => {
  if (outage === undefined) {
    return callbacks;
  }

  if (outage === 'no callbacks') {
    return undefined;
  }

  const failing = Object.fromEntries(
    outage.failing.map((name) => [
      name,
      async () => {
        throw new Error(`${name} is down`);
      },
    ])
  );

  return { ...callbacks, ...failing };
};

/**
 * The editor, as a scenario uses it: the package is entered where the editor enters it, with
 * the query, where the cursor is, and what Kibana hands it. Nothing inside the package is
 * replaced; only the cluster is made up.
 *
 * The package remembers the columns of a query by its text, as it does in the editor. A
 * scenario that needs other fields gives them to an index of another name.
 *
 * To see what is offered at a place while a scenario is being written, `console.log(await
 * editor.dump('FROM logs | KEEP ▮'))` lists each item with its kind, text, range, sort text,
 * command and detail. An `outage` makes Kibana hand nothing, or some of what is asked fail.
 */
export const createEditor = (changes: Partial<Cluster> = {}, outage?: Outage) => {
  for (const [name, index] of Object.entries(changes.indices ?? {})) {
    if (name in defaultCluster.indices && index !== defaultCluster.indices[name]) {
      throw new Error(`The columns of "${name}" are remembered: give the index another name.`);
    }
  }

  const callbacks = withOutage(callbacksOf({ ...defaultCluster, ...changes }), outage);
  const read = (query: string) => {
    const cursor = query.indexOf(CURSOR);

    if (cursor < 0 || query.indexOf(CURSOR, cursor + 1) >= 0) {
      throw new Error(`The query marks the cursor once, with ${CURSOR}: ${query}`);
    }

    return { text: query.replace(CURSOR, ''), cursor };
  };
  const at = async (query: string): Promise<Offered> => {
    const { text, cursor } = read(query);

    return offered(await suggest(text, cursor, callbacks), text, cursor, cursor);
  };

  return {
    /** What is offered where the cursor is marked, to one who asks for the suggestions there. */
    at,
    /** What is offered where the cursor is marked, one to a line: see `Offered.dump`. */
    dump: async (query: string): Promise<string> => (await at(query)).dump(),
    /**
     * What is offered while the word the cursor ends is typed, letter by letter. The editor
     * asks once, where the popover opens: before the word where what is typed there opens it,
     * else at the first letter. The letters typed since narrow that list down and ask for no
     * other; where they leave nothing of it the popover closes, and the next letter opens one.
     */
    typing: async (query: string): Promise<Offered> => {
      const { text, cursor } = read(query);
      const start = cursor - wordBefore(text, cursor).length;
      // The editor hands the package the text as it is when it asks: no later letter is in it.
      const openAt = async (opened: number, typedTo: number) =>
        offered(
          await suggest(`${text.slice(0, opened)}${text.slice(cursor)}`, opened, callbacks),
          `${text.slice(0, typedTo)}${text.slice(cursor)}`,
          opened,
          typedTo
        );
      const opensBefore = start > 0 && OPENING_CHARACTERS.includes(text[start - 1]);
      let opened = opensBefore || start === cursor ? start : undefined;
      let popover = await openAt(opened ?? start, opened ?? start);

      for (let typedTo = start + 1; typedTo <= cursor; typedTo++) {
        opened ??= typedTo;
        popover = await openAt(opened, typedTo);
        opened = popover.shown.length ? opened : undefined;
      }

      return popover;
    },
    /**
     * The query a user ends with by choosing one suggestion after another, from where the
     * cursor is marked: each is chosen in the popover the one before it opened, so one that
     * opens none cannot be followed by another. `TAB` moves to the next place the last one
     * chosen left to fill in, where the suggestions are then asked for.
     */
    choose: async (query: string, ...steps: Array<string | typeof TAB>): Promise<string> => {
      let current = query;
      let left: string[] = [];

      for (const [index, step] of steps.entries()) {
        if (step === TAB) {
          if (!left.length) {
            throw new Error(`Nothing is left to fill in: ${current}`);
          }

          [current, ...left] = left;
          continue;
        }

        const popover = await at(current);

        if (typeof steps[index + 1] === 'string' && !popover.reopens(step)) {
          throw new Error(`"${step}" does not open the suggestions again: ${current}`);
        }

        [current, ...left] = popover.places(step);
      }

      return current;
    },
  };
};
