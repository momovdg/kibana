/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { cluster } from '../../../__tests__/editor/cluster';
import { createEditor } from '../../../__tests__/editor/editor';

const OPERATORS = ['-', '*', '/', '%', '^', '+'];
const OPTIONS = ['buckets', 'end', 'index', 'scrape_interval', 'start', 'step', 'time'];

describe('PROMQL in the editor', () => {
  const editor = createEditor();

  it('is written from nothing by choosing suggestions, the step typed', async () => {
    const indexed = await editor.choose('▮', 'PROMQL', 'index', 'metrics');

    expect(indexed).toBe('PROMQL index = metrics▮');
    expect(await editor.choose(`${indexed.replace('▮', '')} step = 5m ▮`, 'rate', 'requests')).toBe(
      'PROMQL index = metrics step = 5m rate(requests ▮) '
    );
  });

  it('starts with its options, a name for the result, or the query itself', async () => {
    const { labels } = await editor.at('PROMQL ▮');

    expect(labels.slice(0, OPTIONS.length + 1)).toEqual([...OPTIONS, 'col0']);
    expect(labels).toEqual(expect.arrayContaining(['rate', 'sum']));
  });

  it('shows the option that is being typed, and writes it with its symbol', async () => {
    const { shown, accept } = await editor.typing('PROMQL ind▮');

    expect(shown).toEqual(['index']);
    expect(accept('index')).toBe('PROMQL index = ▮');
    expect((await editor.at('PROMQL index ▮')).labels).toEqual(['=']);
  });

  it('reads the indices that hold time series', async () => {
    expect((await editor.at('PROMQL index=▮')).labels).toEqual(['metrics']);
  });

  it('takes an option once, and leaves out the ones that do not go with one written', async () => {
    const afterStep = (await editor.at('PROMQL index=metrics step=5m ▮')).labels;

    expect(afterStep.slice(0, 4)).toEqual(['end', 'scrape_interval', 'start', 'col0']);
    expect((await editor.typing('PROMQL index=metrics step=5m bu▮')).shown).toEqual([]);
  });

  it('proposes a value to type over for a step, and the time picker for a time', async () => {
    expect((await editor.at('PROMQL index=metrics step=▮')).labels).toEqual(['Insert duration']);
    expect((await editor.at('PROMQL index=metrics time=▮')).labels).toEqual([
      'Choose from the time picker',
      '?_tend',
      '?_tstart',
    ]);
  });

  it('offers the metrics of the index it reads, in the query', async () => {
    const { labels } = await editor.at('PROMQL index=metrics step=5m ▮');

    expect(labels).toEqual(expect.arrayContaining(['cpu', 'requests']));
    expect((await editor.at('PROMQL index=metrics step=5m rate(▮')).labels).toEqual([
      'cpu',
      'requests',
    ]);
  });

  it('takes a label alone in a selector the query starts with: no option, no name', async () => {
    for (const query of ['PROMQL {h▮', 'PROMQL index=metrics {h▮']) {
      const { labels, accept } = await editor.at(query);

      expect(labels).toEqual(['host.name', '!=', '!~', '=', '=~']);
      expect(accept('host.name')).toBe(query.replace('{h▮', '{host.name ▮'));
    }
  });

  it('groups by the labels of the index', async () => {
    expect((await editor.at('PROMQL index=metrics step=5m sum by (▮')).labels).toEqual([
      'host.name',
    ]);
  });

  it('writes a function in the brackets of a named query with no space before the closing one', async () => {
    const named = await editor.at('PROMQL index=metrics col0 = ▮');

    expect(named.accept('rate')).toBe('PROMQL index=metrics col0 = (rate(▮))');
    expect(named.accept('cpu')).toBe('PROMQL index=metrics col0 = (cpu)▮');
    // What takes no metric leaves the cursor after it, for what the query goes on with.
    expect(named.accept('sum')).toBe('PROMQL index=metrics col0 = (sum ▮) ');
  });

  it('writes no space between two closing brackets', async () => {
    const choose = async (query: string, label: string) => (await editor.at(query)).accept(label);

    expect(await choose('PROMQL index=metrics (▮)', 'rate')).toBe('PROMQL index=metrics (rate(▮))');
    expect(await choose('PROMQL index=metrics col0 = (▮)', 'rate')).toBe(
      'PROMQL index=metrics col0 = (rate(▮))'
    );
    expect(await choose('PROMQL index=metrics col0 = (sum ▮)', 'by')).toBe(
      'PROMQL index=metrics col0 = (sum by (▮))'
    );
    // A metric keeps its space: a selector, a range or an operator can follow it.
    expect(await choose('PROMQL index=metrics rate(▮)', 'cpu')).toBe(
      'PROMQL index=metrics rate(cpu ▮)'
    );
  });

  it('takes a duration in the brackets of a range, and nothing else', async () => {
    const opened = await editor.at('PROMQL index=metrics rate(requests[▮');

    expect(opened.labels).toEqual(['Insert duration']);
    expect(opened.accept('Insert duration')).toBe('PROMQL index=metrics rate(requests[▮5m]');
    // The editor closes a bracket as it is typed: the one that is there is kept.
    expect(
      (await editor.at('PROMQL index=metrics rate(requests[▮])')).accept('Insert duration')
    ).toBe('PROMQL index=metrics rate(requests[▮5m])');
    expect((await editor.at('PROMQL index=metrics requests[▮')).labels).toEqual([
      'Insert duration',
    ]);
    // A duration is typed: there is no list of them to choose from.
    expect((await editor.at('PROMQL index=metrics rate(requests[5▮')).labels).toEqual([]);
    expect((await editor.at('PROMQL index=metrics rate(requests[5m▮')).labels).toEqual([]);
    // The step of a range over a query is a duration too.
    expect((await editor.at('PROMQL index=metrics rate(cpu[5m])[10m:▮')).labels).toEqual([
      'Insert duration',
    ]);
  });

  it('goes on after a query that is whole: an operator, or the next command', async () => {
    const after = ['New line ⏎', '|', '-', '*', '/', '%', '^', '+'];

    expect((await editor.at('PROMQL index=metrics step=5m rate(requests[5m]) ▮')).labels).toEqual(
      after
    );
    expect((await editor.at('PROMQL index=metrics step=5m (rate(requests[5m])) ▮')).labels).toEqual(
      after
    );
  });

  it('takes the query alone after the name of the result', async () => {
    const { labels } = await editor.at('PROMQL index=metrics step=5m col0 = ▮');

    expect(labels.slice(0, 2)).toEqual(['cpu', 'requests']);
    expect(labels).not.toContain('end');
  });
  it('proposes a value for each option', async () => {
    const range = ['Choose from the time picker', '?_tend', '?_tstart'];
    const buckets = await editor.at('PROMQL index=metrics buckets=▮');
    const interval = await editor.at('PROMQL index=metrics scrape_interval=▮');

    expect((await editor.at('PROMQL index=metrics start=▮')).labels).toEqual(range);
    expect((await editor.at('PROMQL index=metrics time=▮')).labels).toEqual(range);
    expect(buckets.labels).toEqual(['Insert number of buckets']);
    expect(buckets.accept('Insert number of buckets')).toBe('PROMQL index=metrics buckets=▮100');
    expect(interval.labels).toEqual(['Insert duration']);
    expect(interval.accept('Insert duration')).toBe('PROMQL index=metrics scrape_interval="▮1m"');
  });

  it('leaves out the options that cannot be written with one that is', async () => {
    const options = async (query: string) =>
      (await editor.at(query)).ofKind('Reference').filter((label) => OPTIONS.includes(label));

    expect(await options('PROMQL index=metrics ▮')).toEqual(
      OPTIONS.filter((name) => name !== 'index')
    );
    expect(await options('PROMQL index=metrics time=?_tstart ▮')).toEqual(['scrape_interval']);
    expect(await options('PROMQL index=metrics buckets=10 ▮')).toEqual([
      'end',
      'scrape_interval',
      'start',
    ]);
  });

  it('writes a selector or a range after the metric they are of, and a label inside its braces', async () => {
    const { accept } = await editor.at('PROMQL index=metrics rate(requests▮');

    expect(accept('Add selector')).toBe('PROMQL index=metrics rate(requests{▮}');
    expect(accept('Add time range')).toBe('PROMQL index=metrics rate(requests[▮5m]');
    expect((await editor.at('PROMQL index=metrics cpu{▮')).accept('host.name')).toBe(
      'PROMQL index=metrics cpu{host.name ▮'
    );
    expect((await editor.at('PROMQL index=metrics cpu{host.name▮')).accept('=')).toBe(
      'PROMQL index=metrics cpu{host.name= ▮'
    );
  });

  it('goes on after a metric that is all of the query: its selector, an operator, or the next command', async () => {
    expect((await editor.at('PROMQL index=metrics step=5m requests ▮')).labels).toEqual([
      'New line ⏎',
      '|',
      'Add selector',
      ...OPERATORS,
    ]);
  });

  it('takes the next label after a comma in a selector, also before the closing brace', async () => {
    for (const query of [
      'PROMQL index=metrics step=5m requests{host="a", ▮',
      'PROMQL index=metrics step=5m requests{host="a", ▮}',
    ]) {
      expect((await editor.at(query)).labels).toEqual(['host.name']);
    }
  });

  it('takes a label before an operator that is written already', async () => {
    for (const query of [
      'PROMQL index=metrics step=5m requests{▮="a"}',
      'PROMQL index=metrics step=5m requests{▮!="a"}',
    ]) {
      expect((await editor.at(query)).labels).toEqual(['host.name']);
    }
  });

  it('goes on after a metric that is an argument after another: its selector or its range', async () => {
    expect(
      (await editor.at('PROMQL index=metrics step=5m quantile_over_time(0.9, requests ▮)')).labels
    ).toEqual(['Add selector', 'Add time range']);
    expect(
      (
        await editor.at(
          'PROMQL index=metrics step=5m quantile_over_time(0.9, requests{host="a"} ▮)'
        )
      ).labels
    ).toEqual(['Add time range']);
  });

  it('still takes a range after a selector whose label has no operator', async () => {
    expect(
      (await editor.at('PROMQL index=metrics step=5m rate(requests{host.name "a"} ▮)')).labels
    ).toEqual(['Add time range']);
  });

  it('reads a metric the cursor is inside of, or right before, as the argument being written', async () => {
    const inside = await editor.at('PROMQL index=metrics step=5m rate(request▮s)');
    const before = await editor.at('PROMQL index=metrics step=5m sum(▮requests{host.name="a"})');

    expect(inside.labels).toEqual(['Add selector', 'Add time range', 'cpu', 'requests']);
    expect(before.labels.slice(0, 3)).toEqual(['cpu', 'requests', 'abs']);
  });

  it('goes on after the second metric of an operation inside a function', async () => {
    expect(
      (await editor.at('PROMQL index=metrics step=5m sum(requests + requests{host="a"} ▮')).labels
    ).toEqual(OPERATORS);
    expect(
      (
        await editor.at(
          'PROMQL index=metrics step=5m sum(quantile(0.9, requests{host!~"a"} * requests ▮'
        )
      ).labels
    ).toEqual(['Add selector', ...OPERATORS]);
  });

  it('has a name take the place of what is typed of it, and keeps the longer names', async () => {
    expect((await editor.at('PROMQL index=metrics cpu{ho▮')).accept('host.name')).toBe(
      'PROMQL index=metrics cpu{host.name ▮'
    );
    expect((await editor.at('PROMQL index=metrics rate(req▮')).accept('requests')).toBe(
      'PROMQL index=metrics rate(requests ▮'
    );
    expect((await editor.at('PROMQL index=metrics sum by (ho▮')).accept('host.name')).toBe(
      'PROMQL index=metrics sum by (host.name ▮'
    );
    // Once a space is written after a name, it is whole.
    expect((await editor.at('PROMQL index=metrics cpu{host.name ▮')).labels).toEqual([
      '!=',
      '!~',
      '=',
      '=~',
    ]);
  });

  it('does not take an operator for the name of the query', async () => {
    for (const operator of ['+', '-', '*', '/', '^', '%']) {
      expect((await editor.at(`PROMQL index=metrics cpu ${operator}▮`)).labels).not.toContain('=');
    }
    expect((await editor.at('PROMQL index=metrics cpu +▮')).labels).toContain('cpu');
    expect((await editor.at('PROMQL index=metrics -cpu ▮')).labels).not.toContain('=');
    expect((await editor.at('PROMQL index=metrics +cpu ▮')).labels).not.toContain('=');
  });

  it('does not start the parameters again inside the braces of a selector', async () => {
    const { labels } = await editor.at('PROMQL index=metrics {▮');

    expect(labels).toContain('host.name');
    expect(labels).not.toEqual(expect.arrayContaining(['step', 'start', 'end']));
  });

  describe('indices written as one text in quotes', () => {
    const several = createEditor({
      indices: {
        ...cluster.indices,
        metrics2: { mode: 'time_series', mapping: { cpu: 'double' } },
      },
    });

    it('go on inside the quotes, with the ones that are left', async () => {
      expect((await several.at('PROMQL index="▮')).labels).toEqual(['metrics', 'metrics2']);
      expect((await several.at('PROMQL index="metrics, ▮')).labels).toEqual(['metrics2']);
      expect((await several.at('PROMQL index="metrics,▮')).labels).toEqual(['metrics2']);
    });

    it('go on with a comma while there is another to list', async () => {
      expect((await several.at('PROMQL index=metrics ▮')).labels).toContain(',');
      expect((await several.at('PROMQL index=metrics,metrics2 ▮')).labels).not.toContain(',');
      expect((await editor.at('PROMQL index=metrics ▮')).labels).not.toContain(',');
    });

    it('end with the quote, after which the parameters go on', async () => {
      expect((await several.at('PROMQL index="metrics, metrics2" ▮')).labels).toEqual(
        expect.arrayContaining(['step', 'start', 'end'])
      );
    });
  });
});
