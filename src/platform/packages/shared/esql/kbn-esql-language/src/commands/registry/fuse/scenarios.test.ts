/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { createEditor } from '../../../__tests__/editor/editor';

const BRANCHES =
  'FROM articles METADATA _id, _index, _score | FORK (WHERE title : "a") (WHERE body : "a")';

describe('FUSE in the editor', () => {
  const editor = createEditor();

  it('is written from its name to its end by choosing suggestions', async () => {
    expect(
      await editor.choose(
        `${BRANCHES} | ▮`,
        'FUSE',
        'linear',
        'SCORE BY',
        '_score',
        'KEY BY',
        '_id'
      )
    ).toBe(`${BRANCHES} | FUSE linear SCORE BY _score KEY BY _id▮`);
  });

  it('starts with a method or any of its parts, or ends: all of it can be left out', async () => {
    expect((await editor.at(`${BRANCHES} | FUSE ▮`)).labels).toEqual([
      'GROUP BY',
      'KEY BY',
      'SCORE BY',
      'WITH',
      'New line ⏎',
      '|',
      'linear',
      'rrf',
    ]);
  });

  it('takes its parts in any order, each once', async () => {
    expect((await editor.at(`${BRANCHES} | FUSE SCORE BY _score ▮`)).labels).toEqual([
      'GROUP BY',
      'KEY BY',
      'WITH',
      'New line ⏎',
      '|',
    ]);

    const afterTwo = (await editor.at(`${BRANCHES} | FUSE GROUP BY _fork KEY BY _id ▮`)).labels;

    expect(afterTwo).toEqual(['SCORE BY', 'WITH', 'New line ⏎', '|', ',']);
  });

  it('scores by a number, and keys and groups by what identifies a row', async () => {
    expect((await editor.at(`${BRANCHES} | FUSE SCORE BY ▮`)).labels).toEqual(['_score']);
    expect((await editor.at(`${BRANCHES} | FUSE GROUP BY ▮`)).labels).toEqual(
      expect.arrayContaining(['_fork', '_id', '_index'])
    );
  });

  it('lists the options of the method that is written, in either case', async () => {
    expect((await editor.at(`${BRANCHES} | FUSE linear WITH { ▮`)).labels).toEqual([
      'normalizer',
      'weights',
    ]);
    expect((await editor.at(`${BRANCHES} | FUSE RRF WITH { ▮`)).labels).toEqual([
      'rank_constant',
      'weights',
    ]);
    expect((await editor.at(`${BRANCHES} | FUSE WITH { ▮`)).labels).toEqual([
      'rank_constant',
      'weights',
    ]);
  });
  it('keys by several columns, each once', async () => {
    const first = (await editor.at(`${BRANCHES} | FUSE KEY BY ▮`)).labels;

    expect((await editor.at(`${BRANCHES} | FUSE KEY BY _id, ▮`)).labels).toEqual(
      first.filter((name) => name !== '_id')
    );
  });

  it('proposes the values of an option, and ends the command once the options are closed', async () => {
    const { labels, accept } = await editor.at(`${BRANCHES} | FUSE linear WITH { "normalizer": ▮`);

    expect(labels).toEqual(['minmax', 'none']);
    expect(accept('minmax')).toBe(`${BRANCHES} | FUSE linear WITH { "normalizer": "minmax"▮`);
    expect(
      (await editor.at(`${BRANCHES} | FUSE linear WITH { "normalizer": "minmax" } ▮`)).labels
    ).toEqual(['New line ⏎', '|']);
  });

  it('offers what follows a method once, right against it', async () => {
    const afterMethod = await editor.at('FROM logs | FUSE rrf▮');

    expect(afterMethod.labels).toEqual([
      'GROUP BY',
      'KEY BY',
      'SCORE BY',
      'WITH',
      'New line ⏎',
      '|',
    ]);
    expect(afterMethod.accept('GROUP BY')).toBe('FROM logs | FUSE rrf GROUP BY ▮');
  });

  it('still offers an option whose name is written as a key of the weights', async () => {
    const { labels } = await editor.at(
      `${BRANCHES} | FUSE linear WITH { "weights": { "normalizer": 1 }, ▮`
    );

    expect(labels).toEqual(['normalizer']);
  });
});
