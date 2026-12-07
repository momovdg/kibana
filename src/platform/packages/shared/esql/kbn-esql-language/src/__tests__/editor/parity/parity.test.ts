/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { createEditor } from '../editor';

/**
 * The comparison with the autocomplete that was written by hand for each command.
 *
 * - `corpus.txt`: queries with a cursor (`▮`; `␤` is a new line), one to a line.
 * - `before_specs.json`: what the editor showed at each of them before the specs, at the commit
 *   it names. It is written by a run, never by hand.
 * - `differences.json`: the queries at which it shows something else now, with what only one
 *   of the two shows. Each is a decision: the rules are in `commands/spec/README.md`, "Where
 *   this differs from main".
 *
 * A change in what is shown at a query of the corpus fails here until it is recorded:
 *
 *   PARITY_UPDATE=differences node scripts/jest <this file>
 *
 * and the change in `differences.json` is reviewed with the code. To record the other side
 * again, put the sources of that commit in place of `src` (this folder and the kit stay, as
 * they are not in it), run with `PARITY_UPDATE=before`, and put the sources back.
 */
const BEFORE_SPECS = join(__dirname, 'before_specs.json');
const DIFFERENCES = join(__dirname, 'differences.json');
const UPDATE = process.env.PARITY_UPDATE;

/** What was shown at each query: the lists are kept once, as many queries show the same. */
interface Recorded {
  commit: string;
  lists: string[][];
  shownAt: Record<string, number>;
}

interface Difference {
  onlyBefore: string[];
  onlyNow: string[];
}

const corpus = readFileSync(join(__dirname, 'corpus.txt'), 'utf8').split('\n').filter(Boolean);
const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8'));
const writeJson = (path: string, content: unknown): void =>
  writeFileSync(path, `${JSON.stringify(content, null, 1)}\n`);

const showAll = async (): Promise<Map<string, string[]>> => {
  const editor = createEditor();
  const shown = new Map<string, string[]>();

  for (const query of corpus) {
    const offered = await editor.at(query.replace(/␤/g, '\n'));

    shown.set(query, [...new Set(offered.shown)].sort());
  }

  return shown;
};

const record = (shown: Map<string, string[]>, commit: string): Recorded => {
  const lists: string[][] = [];
  const positions = new Map<string, number>();
  const shownAt: Record<string, number> = {};

  for (const [query, labels] of shown) {
    const key = JSON.stringify(labels);

    if (!positions.has(key)) {
      positions.set(key, lists.push(labels) - 1);
    }

    shownAt[query] = positions.get(key) ?? 0;
  }

  return { commit, lists, shownAt };
};

const differencesFrom = (
  { lists, shownAt }: Recorded,
  now: Map<string, string[]>
): Record<string, Difference> => {
  const differences: Record<string, Difference> = {};

  for (const [query, labels] of now) {
    const before = lists[shownAt[query]] ?? [];
    const onlyBefore = before.filter((label) => !labels.includes(label));
    const onlyNow = labels.filter((label) => !before.includes(label));

    if (onlyBefore.length || onlyNow.length) {
      differences[query] = { onlyBefore, onlyNow };
    }
  }

  return differences;
};

describe('what the editor shows, next to what it showed before the specs', () => {
  it('differs only at the queries that are recorded, and as recorded', async () => {
    const now = await showAll();

    if (UPDATE === 'before') {
      writeJson(BEFORE_SPECS, record(now, process.env.PARITY_COMMIT ?? 'unknown'));

      return;
    }

    const before = readJson<Recorded>(BEFORE_SPECS);
    const differences = differencesFrom(before, now);

    if (UPDATE === 'differences') {
      writeJson(DIFFERENCES, differences);

      return;
    }

    expect(Object.keys(before.shownAt).sort()).toEqual([...corpus].sort());
    expect(differences).toEqual(readJson<Record<string, Difference>>(DIFFERENCES));
  });
});
