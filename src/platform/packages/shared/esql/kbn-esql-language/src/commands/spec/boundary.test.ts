/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { readdirSync, readFileSync, statSync } from 'fs';
import { dirname, join, relative, resolve, sep } from 'path';
import { esqlCommandRegistry } from '../registry';

const REGISTRY_DIR = resolve(__dirname, '../registry');
const LANGUAGES_DIR = resolve(__dirname, '../languages');
// `from` is followed by a space in an import: a text that happens to hold the word is not one.
const IMPORT = /\bfrom\s+['"]([^'"]+)['"]/g;
const STRING_LITERAL = /(['"`])((?:\\.|(?!\1).)*)\1/g;

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);

    if (statSync(path).isDirectory()) {
      return sourceFiles(path);
    }

    return name.endsWith('.ts') && !name.endsWith('.test.ts') ? [path] : [];
  });

// Folders of the registry that are no command's: what several commands share.
const SHARED_FOLDERS = ['options'];

// The keywords of the language a spec can have: some are also the name of a command.
const KEYWORD_LIST = /export type Keyword =[^;]*;/;

// The languages a query can be written in inside a command: one is also the name of a command.
const LANGUAGE_LIST = /export type QueryLanguage =[^;]*;/;

/**
 * The code that reads specs serves every command and knows none: what is particular to a
 * command is in that command's spec.
 */
describe('the spec engine', () => {
  const files = sourceFiles(__dirname).map((path) => ({
    name: relative(__dirname, path),
    path,
    source: readFileSync(path, 'utf8'),
  }));
  const commandNames = esqlCommandRegistry.getAllCommandNames();

  it('has files to check', () => {
    expect(files.length).toBeGreaterThan(3);
    expect(commandNames.length).toBeGreaterThan(20);
  });

  it('imports nothing from the folder of a command', () => {
    const violations = files.flatMap(({ name, path, source }) =>
      [...source.matchAll(IMPORT)]
        .map(([, target]) => target)
        .filter((target) => target.startsWith('.'))
        .map((target) => relative(REGISTRY_DIR, resolve(dirname(path), target)))
        // Inside the registry, and in a folder of it: that is a command's own code. The
        // registry itself can be asked what commands there are: asking names none of them.
        .filter((target) => !target.startsWith('..') && target.includes(sep))
        .filter((target) => !SHARED_FOLDERS.includes(target.split(sep)[0]))
        .map((target) => `${name}: ${target}`)
    );

    expect(violations).toEqual([]);
  });

  it('runs the code of a command in one place: where a query in brackets is made of commands', () => {
    expect(
      files.filter(({ source }) => source.includes('getCommandMethods')).map(({ name }) => name)
    ).toEqual([join('slots', 'subquery_continuing.ts')]);
  });

  it('lists the keywords in one place, where a keyword can be spelt as a command is', () => {
    expect(files.filter(({ source }) => KEYWORD_LIST.test(source)).map(({ name }) => name)).toEqual(
      ['types.ts']
    );
  });

  it('finds the languages a query can be written in in one place, and holds the code of none', () => {
    const importing = files.filter(({ path, source }) =>
      [...source.matchAll(IMPORT)]
        .map(([, target]) => target)
        .filter((target) => target.startsWith('.'))
        .some((target) => !relative(LANGUAGES_DIR, resolve(dirname(path), target)).startsWith('..'))
    );

    expect(importing.map(({ name }) => name)).toEqual([join('slots', 'languages.ts')]);
    expect(sourceFiles(LANGUAGES_DIR).length).toBeGreaterThan(0);
  });

  it('lists the languages of a query in one place, where one can be spelt as a command is', () => {
    expect(
      files.filter(({ source }) => LANGUAGE_LIST.test(source)).map(({ name }) => name)
    ).toEqual(['slot_types.ts']);
  });

  it('names no command', () => {
    const violations = files.flatMap(({ name, source }) =>
      [...source.replace(KEYWORD_LIST, '').replace(LANGUAGE_LIST, '').matchAll(STRING_LITERAL)]
        .map(([, , text]) => text)
        .filter((text) => commandNames.includes(text.toLowerCase()))
        .map((text) => `${name}: '${text}'`)
    );

    expect(violations).toEqual([]);
  });
});
