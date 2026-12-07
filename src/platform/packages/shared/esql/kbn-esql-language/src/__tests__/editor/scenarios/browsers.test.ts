/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { cluster, type Index } from '../cluster';
import { createEditor } from '../editor';

interface Command {
  id: string;
  arguments?: Array<Record<string, string>>;
}

/** The command that opens a browser: the first of those an item runs, the last reopens the list. */
const commandOf = ({ command }: { command?: { arguments?: unknown[] } }): Command => {
  const [{ commands }] = command?.arguments as [{ commands: string }];

  return JSON.parse(commands)[0];
};

const argumentsOf = (item: { command?: { arguments?: unknown[] } }): Record<string, string> =>
  commandOf(item).arguments?.[0] ?? {};

describe('the browsers of data sources and of fields', () => {
  const editor = createEditor({ resourceBrowser: true });
  const without = createEditor();

  it('are offered first, where the editor opens them', async () => {
    expect((await editor.at('FROM ▮')).labels[0]).toBe('Browse data sources');
    expect((await editor.at('FROM logs, ▮')).labels[0]).toBe('Browse data sources');
    expect((await editor.at('TS ▮')).labels[0]).toBe('Browse data sources');
    expect((await editor.at('FROM logs | KEEP ▮')).labels[0]).toBe('Browse fields');
    expect((await editor.at('FROM logs | WHERE ▮')).labels[0]).toBe('Browse fields');
  });

  it('are not offered where the editor does not open them', async () => {
    expect((await without.at('FROM ▮')).labels).not.toContain('Browse data sources');
    expect((await without.at('FROM logs | KEEP ▮')).labels).not.toContain('Browse fields');
  });

  it('are not offered inside a subquery', async () => {
    expect((await editor.at('FROM logs | WHERE status IN (FROM ▮')).labels).not.toContain(
      'Browse data sources'
    );
    expect(
      (await editor.at('FROM logs | WHERE status IN (FROM logs | KEEP ▮')).labels
    ).not.toContain('Browse fields');
  });

  it('open with the data sources that are visible, and those that hold time series', async () => {
    const hidden: Index = { mapping: { '@timestamp': 'date' }, hidden: true };
    const withHidden = createEditor({
      resourceBrowser: true,
      indices: { ...cluster.indices, secret: hidden },
    });
    const names = (json: string): string[] =>
      JSON.parse(json).map(({ name }: { name: string }) => name);
    const fromItem = (await withHidden.at('FROM ▮')).item('Browse data sources');
    const tsItem = (await withHidden.at('TS ▮')).item('Browse data sources');

    expect(commandOf(fromItem).id).toBe('esql.indicesBrowser.open');
    expect(names(argumentsOf(fromItem).sources)).toContain('logs');
    expect(names(argumentsOf(fromItem).sources)).not.toContain('secret');
    // Where a query reads time series, those come with the sources.
    expect(names(argumentsOf(tsItem).timeSeriesSources)).toContain('metrics');
  });

  it('open with the columns, each with its type', async () => {
    const item = (await editor.at('FROM logs | KEEP ▮')).item('Browse fields');

    expect(commandOf(item).id).toBe('esql.fieldsBrowser.open');
    expect(JSON.parse(argumentsOf(item).fields)).toEqual(
      expect.arrayContaining([
        { name: 'bytes', type: 'long' },
        { name: 'host.name', type: 'keyword' },
      ])
    );
  });

  it('open with nothing to list where there are too many, or they are too long', async () => {
    const mapping = { '@timestamp': 'date' } as const;
    const many = createEditor({
      resourceBrowser: true,
      indices: Object.fromEntries(
        Array.from({ length: 201 }, (_, index) => [`index-${index}`, { mapping }])
      ),
    });
    const long = createEditor({
      resourceBrowser: true,
      indices: Object.fromEntries(
        ['a', 'b', 'c', 'd', 'e'].map((letter) => [letter.repeat(5000), { mapping }])
      ),
    });

    for (const crowded of [many, long]) {
      const item = (await crowded.at('FROM ▮')).item('Browse data sources');

      expect(commandOf(item).id).toBe('esql.indicesBrowser.open');
      expect(commandOf(item).arguments).toBeUndefined();
    }
  });
});
