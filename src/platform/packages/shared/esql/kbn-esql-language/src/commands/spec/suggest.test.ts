/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { setup } from '../../language/autocomplete/__tests__/helpers';

const CURSOR = '^';

/** The texts the editor inserts at the cursor of a query, through the whole of autocomplete. */
const textsAt = async (query: string): Promise<string[]> => {
  const { suggest } = await setup(CURSOR);

  return (await suggest(query)).map(({ text }) => text);
};

/*
 * Rules that hold for every command read from a spec, checked on the commands that show them.
 */
describe('what every command read from a spec offers', () => {
  describe('around a name typed in full', () => {
    it('is what follows it, next to the longer names it can still go on to be', async () => {
      const texts = await textsAt(`FROM index METADATA _index${CURSOR}`);

      expect(texts).toEqual(expect.arrayContaining(['_index, ', '_index | ', '_index_mode']));
      expect(texts).not.toContain('_index');
      expect(texts).not.toContain('_id');
    });

    it('holds for a column that is no item of a list', async () => {
      const texts = await textsAt(`FROM a | MV_EXPAND keywordField${CURSOR}`);

      expect(texts).toEqual(expect.arrayContaining(['keywordField | ', 'keywordField\n']));
    });
    it('is offered once: an item that comes with a symbol is still that name', async () => {
      const texts = await textsAt(`SET approximation${CURSOR}`);

      expect(texts.filter((text) => text.startsWith('approximation'))).toEqual([
        'approximation = ',
      ]);
    });
  });

  describe('in a list', () => {
    it('is the comma whether or not a space follows the last item', async () => {
      expect(await textsAt(`FROM a | KEEP doubleField, keywordField${CURSOR}`)).toContain(
        'keywordField, '
      );
      expect(await textsAt(`FROM a | KEEP doubleField, keywordField ${CURSOR}`)).toContain(', ');
    });

    it('leaves out what is listed after the cursor too', async () => {
      const texts = await textsAt(`FROM a | KEEP ${CURSOR}, keywordField`);

      expect(texts).toContain('doubleField');
      expect(texts).not.toContain('keywordField');
    });

    it('writes an item without a space after it, whichever way the spec says it is a list', async () => {
      // A list of a slot, and a part that is repeated.
      expect(await textsAt(`FROM a | KEEP ${CURSOR}`)).toContain('doubleField');
      expect(await textsAt(`FROM a | RENAME x = ${CURSOR}`)).toContain('doubleField');
      // A column that a keyword has to follow is no item of the list.
      expect(await textsAt(`FROM a | RENAME ${CURSOR}`)).toContain('doubleField ');
    });
    it('holds for a value that is listed, as it does for a column', async () => {
      const texts = await textsAt(`FROM a | GROK keywordField ${CURSOR}`);

      expect(texts.filter((text) => text.startsWith('"'))).not.toEqual([]);
      expect(texts.filter((text) => text.startsWith('"') && text.endsWith(' '))).toEqual([]);
    });

    it('leaves out an expression that is a column listed after the cursor', async () => {
      const texts = await textsAt(`FROM a | SORT ${CURSOR}, keywordField`);

      expect(texts).toContain('doubleField ');
      expect(texts).not.toContain('keywordField ');
    });

    it('does not write again the comma that follows the word the cursor is in', async () => {
      const texts = await textsAt(`FROM a | KEEP doubleField${CURSOR}, keywordField`);

      expect(texts.filter((text) => text.includes(','))).toEqual([]);
    });
  });

  describe('a query in brackets that goes on from the query it is in', () => {
    it('is opened where one can come: at the start, after another, and right before one', async () => {
      expect(await textsAt(`FROM a | FORK ${CURSOR}`)).toEqual(['($0)']);
      expect(await textsAt(`FROM a | FORK (LIMIT 1) ${CURSOR}`)).toContain('($0)');
      expect(await textsAt(`FROM a | FORK (LIMIT 1)${CURSOR}`)).toContain(' ($0)');
      expect(await textsAt(`FROM a | FORK (LIMIT 1) ${CURSOR} (LIMIT 2)`)).toContain('($0)');
    });

    it('does not end the command right before one that is written', async () => {
      expect(await textsAt(`FROM a | FORK (LIMIT 1) ${CURSOR} (LIMIT 2)`)).toEqual(['($0)']);
    });

    it('offers no command after a pipe that is in a text still open', async () => {
      const texts = await textsAt(`FROM a | FORK (WHERE keywordField == "x | ${CURSOR}`);

      expect(texts).not.toContain('WHERE ');
    });

    it('gives the command the cursor is in what is written after it, closed or not', async () => {
      const aggregation = `STATS x = AVG(doubleField) WHERE ABS(${CURSOR}) > 1 BY b = doubleField`;

      expect(await textsAt(`FROM a | FORK (${aggregation}`)).toContain('b');
      expect(await textsAt(`FROM a | FORK (${aggregation})`)).toContain('b');
    });

    it('offers inside it the commands that work on rows, but not its own', async () => {
      const texts = await textsAt(`FROM a | FORK (${CURSOR}`);

      expect(texts).toEqual(expect.arrayContaining(['WHERE ', 'LIMIT ']));
      expect(texts).not.toContain('FORK ');
      expect(texts).not.toContain('FROM ');
      expect(await textsAt(`FROM a | FORK (LIMIT 1 | ${CURSOR}`)).toContain('WHERE ');
    });

    it('offers inside it what the command the cursor is in offers, with what is after the cursor', async () => {
      const texts = await textsAt(`FROM a | FORK (KEEP ${CURSOR}, keywordField)`);

      expect(texts).toContain('doubleField');
      expect(texts).not.toContain('keywordField');
    });
  });

  describe('the `=` after a name', () => {
    const detailAt = async (query: string) => {
      const { suggest } = await setup(CURSOR);

      return (await suggest(query)).find(({ label }) => label === '=')?.detail;
    };

    it('says that it defines a column only where it does', async () => {
      expect(await detailAt(`FROM a | EVAL col0 ${CURSOR}`)).not.toBe('');
      expect(await detailAt(`SET approximation ${CURSOR}`)).toBe('');
      expect(await detailAt(`LET sub ${CURSOR}`)).toBe('');
    });

    it('is offered once where the text reads two ways', async () => {
      const { suggest } = await setup(CURSOR);
      const items = await suggest(`FROM a | DENSE_VECTOR suffix ${CURSOR}`);

      expect(items.filter(({ label }) => label === '=')).toHaveLength(1);
    });
  });

  describe('where something is written after the cursor', () => {
    it('does not write again the symbol that follows the word the cursor is in', async () => {
      const texts = await textsAt(`SET approx${CURSOR}imation = true; FROM a`);

      expect(texts).toContain('approximation ');
      expect(texts.filter((text) => text.includes('='))).toEqual([]);
    });

    it('offers no query in brackets right before one that is written', async () => {
      const texts = await textsAt(`FROM index, ${CURSOR}(FROM other)`);

      expect(texts.filter((text) => text.startsWith('('))).toEqual([]);
    });
  });
});
