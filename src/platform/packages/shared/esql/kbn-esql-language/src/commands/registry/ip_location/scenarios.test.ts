/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { createEditor } from '../../../__tests__/editor/editor';

describe('IP_LOCATION in the editor', () => {
  const editor = createEditor();

  it('is written from its name to its end by choosing suggestions', async () => {
    expect(await editor.choose('FROM logs | ▮', 'IP_LOCATION', 'col0', 'client.ip', '|')).toBe(
      'FROM logs | IP_LOCATION col0 = client.ip | ▮'
    );
  });

  it('reads an address, or a text that holds one, the addresses first', async () => {
    const { labels } = await editor.at('FROM logs | IP_LOCATION geo = ▮');

    expect(labels.slice(0, 3)).toEqual(['client.ip', 'host.name', 'message']);
    expect(labels).not.toContain('bytes');
  });

  it('takes its options after the address, or ends: no operator comes after it', async () => {
    expect((await editor.at('FROM logs | IP_LOCATION geo = client.ip ▮')).labels).toEqual([
      'WITH',
      'New line ⏎',
      '|',
    ]);
    expect((await editor.at('FROM logs | IP_LOCATION geo = client.ip WITH { ▮')).labels).toEqual([
      'database_file',
      'first_only',
      'properties',
    ]);
  });

  it('lists the properties of the database that is written, wherever it is written', async () => {
    const city = (
      await editor.at('FROM logs | IP_LOCATION geo = client.ip WITH { "properties": [▮')
    ).labels;
    const asn = [
      'FROM logs | IP_LOCATION geo = client.ip WITH { "database_file": "GeoLite2-ASN.mmdb", "properties": [▮',
      'FROM logs | IP_LOCATION geo = client.ip WITH { "properties": [▮], "database_file": "GeoLite2-ASN.mmdb" }',
    ];

    expect(city).toEqual(expect.arrayContaining(['"city_name"', '"country_name"']));

    for (const query of asn) {
      expect((await editor.at(query)).labels).toEqual([
        '"asn"',
        '"ip"',
        '"network"',
        '"organization_name"',
      ]);
    }
  });

  it('gives the next command what it found, under the name', async () => {
    expect(
      (await editor.typing('FROM logs | IP_LOCATION geo = client.ip | KEEP geo▮')).shown
    ).toEqual(expect.arrayContaining(['geo.city_name', 'geo.country_name', 'geo.location']));
  });
});
