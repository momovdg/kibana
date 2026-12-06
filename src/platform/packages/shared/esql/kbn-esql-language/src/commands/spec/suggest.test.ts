/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { createCustomCallbackMocks, setup } from '../../language/autocomplete/__tests__/helpers';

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
    it('holds inside an expression: a column comes with what follows it, and its longer names', async () => {
      const { suggest } = await setup(CURSOR);
      const callbacks = createCustomCallbackMocks([
        { name: 'bytes', type: 'double', userDefined: false },
        { name: 'bytesTotal', type: 'double', userDefined: false },
        { name: 'bytesLabel', type: 'keyword', userDefined: false },
      ]);
      // The columns of a source are kept by its query: this one is no other test's.
      const textsWith = async (query: string) =>
        (await suggest(query, { callbacks })).map(({ text }) => text);

      const afterName = await textsWith(`FROM with_bytes | EVAL x = bytes${CURSOR}`);

      expect(afterName).toEqual(expect.arrayContaining(['bytes, ', 'bytes | ', 'bytesTotal ']));
      // Nothing that would take the place of the word: no other column, nor a function.
      expect(afterName.filter((text) => !text.startsWith('bytes'))).toEqual([]);

      const afterOperator = await textsWith(`FROM with_bytes | WHERE 1 < bytes${CURSOR}`);

      expect(afterOperator).toEqual(expect.arrayContaining(['bytes | ', 'bytesTotal ']));
      expect(afterOperator.filter((text) => !text.startsWith('bytes'))).toEqual([]);
      // Of the longer names, the ones of a type that can come there.
      expect(afterOperator).not.toContain('bytesLabel ');
      expect(afterName).toContain('bytesLabel ');
      // A word that is no column yet is a part of one: everything can still come.
      expect(await textsWith(`FROM with_bytes | EVAL x = byt${CURSOR}`)).toContain('ABS($0)');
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

    it('does not write again the keyword that is written next', async () => {
      expect(await textsAt(`FROM a | LIMIT 10 ${CURSOR}BY keywordField`)).not.toContain('BY ');
      expect(await textsAt(`FROM a | RENAME keywordField ${CURSOR} as x`)).not.toContain('AS ');
      expect(await textsAt(`FROM index ${CURSOR} METADATA _id`)).not.toContain('METADATA ');
      // The others that can come there still do.
      expect(await textsAt(`FROM a | SORT keywordField ${CURSOR} DESC`)).toContain('ASC ');
      expect(await textsAt(`FROM a | SORT keywordField ${CURSOR} DESC`)).not.toContain('DESC ');
      // A name that starts as the keyword does is not the keyword.
      expect(await textsAt(`FROM a | LIMIT 10 ${CURSOR}BYTES`)).toContain('BY ');
    });

    it('offers no query in brackets right before one that is written', async () => {
      const texts = await textsAt(`FROM index, ${CURSOR}(FROM other)`);

      expect(texts.filter((text) => text.startsWith('('))).toEqual([]);
    });
  });

  describe('with more of the command written after the cursor', () => {
    it('leaves out a part written after a word typed in full, and what it excludes', async () => {
      const afterIndex = await textsAt(`PROMQL index=timeseries_index${CURSOR} step=5m`);
      const afterStep = await textsAt(`PROMQL step=5m${CURSOR} time=?_tstart`);

      expect(afterIndex).toContain('timeseries_index, ');
      expect(afterIndex).not.toContain('timeseries_index step = ');
      expect(afterStep).toContain('5m index = ');
      expect(afterStep).not.toContain('5m start = ');
      expect(afterStep).not.toContain('5m time = ');
    });

    it('writes the symbol of a part where the one written next belongs to another part', async () => {
      expect(await textsAt(`PROMQL ${CURSOR}step=5m`)).toContain('index = ');
      expect(await textsAt(`PROMQL step=5m ${CURSOR}start=?_tstart`)).toContain('index = ');
      // The symbol of the word the cursor is in is not written again.
      expect(await textsAt(`SET approx${CURSOR}imation = true`)).toContain('approximation ');
    });

    it('offers the value of a part in front of what is written after the cursor, as anywhere', async () => {
      expect(await textsAt(`PROMQL step=${CURSOR} 5m`)).toContain(' "${0:5m}"');
      expect(await textsAt(`FROM a | FUSE SCORE BY ${CURSOR} doubleField`)).toContain(
        'doubleField '
      );
      expect(await textsAt(`PROMQL index=${CURSOR} step=5m`)).toContain(' timeseries_index');
      expect(await textsAt(`PROMQL step=5m index=${CURSOR} avg(doubleField)`)).toContain(
        ' timeseries_index'
      );
    });

    it('goes on with a list in front of the comma written after the cursor', async () => {
      expect(await textsAt(`FROM a | FUSE KEY BY ${CURSOR}, keywordField`)).toEqual(['textField']);
      expect(await textsAt(`FROM a | FUSE KEY BY key${CURSOR}, textField`)).toEqual([
        'keywordField',
      ]);
      expect(await textsAt(`PROMQL index=${CURSOR}, other`)).toContain(' timeseries_index');
    });

    it('takes a word for a part only where its symbol is written after it', async () => {
      const texts = await textsAt(`PROMQL ${CURSOR} rate(counterDoubleField[5m]) - end`);

      expect(texts).toEqual(expect.arrayContaining(['end = ', 'time = ']));
    });
  });

  describe('where a part can be given a name', () => {
    it('reads a name in quotes as a name: what it names is offered once', async () => {
      const plain = await textsAt(`PROMQL col0 = ${CURSOR}`);

      expect(await textsAt(`PROMQL \`my col\` = ${CURSOR}`)).toEqual(plain);
    });

    it('takes no number for a name', async () => {
      expect(await textsAt(`PROMQL 1 ${CURSOR}`)).not.toContain('= ');
    });
  });

  describe('around a number typed in full', () => {
    it('is what follows it, where the letters after it are no unit the value takes', async () => {
      expect(await textsAt(`FROM a | LIMIT 10${CURSOR}`)).toContain('10 | ');
      expect(await textsAt(`FROM a | LIMIT 10k${CURSOR}`)).not.toContain('10k | ');
      expect(await textsAt(`PROMQL step=5m${CURSOR}`)).toContain('5m index = ');
      expect(await textsAt(`PROMQL buckets=10k${CURSOR}`)).not.toContain('10k index = ');
    });
  });

  describe('a number with a sign', () => {
    it('is a value like any number: what follows it comes after it', async () => {
      expect(await textsAt(`FROM a | FILLNULL -1 ${CURSOR}`)).toContain('ON ');
      expect(await textsAt(`PROMQL buckets=-1 ${CURSOR}`)).toContain('index = ');
    });

    it('is no value while only its sign is written', async () => {
      expect(await textsAt(`FROM a | LIMIT -${CURSOR}`)).toEqual([]);
      expect(await textsAt(`FROM a | LIMIT - ${CURSOR}`)).toEqual([]);
    });
  });

  describe('a list written as one text in quotes', () => {
    it('goes on inside its quotes and nowhere else: no comma after it, no name after one', async () => {
      const inside = await textsAt(`PROMQL index="timeseries_index, ${CURSOR}`);
      const afterComma = await textsAt(`PROMQL index="timeseries_index", ${CURSOR}`);

      expect(inside).toContain('time_series_index');
      expect(inside).not.toContain('timeseries_index');
      expect(await textsAt(`PROMQL index="timeseries_index" ${CURSOR}`)).not.toContain(', ');
      expect(afterComma.filter((text) => text.includes('time_series_index'))).toEqual([]);
      // A list that is not in quotes goes on after a comma.
      expect(await textsAt(`PROMQL index=timeseries_index, ${CURSOR}`)).toContain(
        'time_series_index'
      );
    });
  });

  describe('where a query in another language starts', () => {
    it('is spaced from what is written right before it, as any value of the command', async () => {
      const afterValue = await textsAt(`PROMQL step=5m${CURSOR}`);

      expect(afterValue).toContain('5m doubleField ');
      expect(afterValue.filter((text) => /^5m\S/.test(text))).toEqual([]);
      expect(await textsAt(`PROMQL index="timeseries_index"${CURSOR}`)).toContain(' doubleField ');
      expect(await textsAt(`PROMQL step=5m ${CURSOR}`)).toContain('doubleField ');
    });
  });

  describe('a control of the editor', () => {
    /** The commands that make a control, of those offered: one for each kind of control. */
    const controlsAt = async (query: string): Promise<Array<string | undefined>> => {
      const { suggest } = await setup(CURSOR);
      const callbacks = { canSuggestVariables: () => true, getVariables: () => [] };

      return (await suggest(query, { callbacks }))
        .filter(({ label }) => label === 'Create control')
        .map(({ command }) => command?.id);
    };
    const FOR_VALUES = 'esql.control.values.create';
    const FOR_FUNCTIONS = 'esql.control.functions.create';

    it('is proposed for a value where the spec says the value can be one', async () => {
      expect(await controlsAt(`FROM a | FILLNULL ${CURSOR}`)).toContain(FOR_VALUES);
      expect(await controlsAt(`FROM a | STATS ${CURSOR}`)).toContain(FOR_FUNCTIONS);
    });

    it('is proposed for no value elsewhere, though the editor can make one', async () => {
      expect(await controlsAt(`FROM a | COMPLETION ${CURSOR}`)).not.toContain(FOR_VALUES);
      expect(await controlsAt(`FROM a | WHERE textField : ${CURSOR}`)).not.toContain(FOR_VALUES);
      expect(await controlsAt(`FROM a | EVAL ${CURSOR}`)).not.toContain(FOR_FUNCTIONS);
    });
  });

  describe('a long command', () => {
    it('is read in a time that the user does not notice', async () => {
      const items = Array.from({ length: 80 }, (_, index) => `a${index} = AVG(doubleField)`);
      const query = `FROM a | STATS ${items.join(', ')} ${CURSOR}`;

      // Read once before it is timed: the first reading loads what every later one has.
      await textsAt(query);

      const start = performance.now();
      const texts = await textsAt(query);

      expect(texts).toContain('BY ');
      // It takes a few milliseconds: the bound is there for a reading that grows with the
      // square of the list, not for the speed of the machine.
      expect(performance.now() - start).toBeLessThan(500);
    });
  });
});
