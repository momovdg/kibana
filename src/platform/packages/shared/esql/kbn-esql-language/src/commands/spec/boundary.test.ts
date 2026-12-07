/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { readdirSync, readFileSync, statSync } from 'fs';
import { basename, dirname, join, relative, resolve, sep } from 'path';
import { esqlCommandRegistry } from '../registry';

const REGISTRY_DIR = resolve(__dirname, '../registry');
const LANGUAGES_DIR = resolve(__dirname, '../languages');
// Every way a file is brought in: `from`, an import for its effect, one made when asked for,
// and `require`. `from` is followed by a space in an import: a text that happens to hold the
// word is not one.
const IMPORT = /(?:\bfrom\s+|\bimport\s+|\bimport\s*\(\s*|\brequire\s*\(\s*)['"]([^'"]+)['"]/g;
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

// The files of the registry that are no command's, and that the code that reads specs uses:
// the registry itself, asked what commands there are, and what every command shares.
const SHARED_FILES = ['index', 'registry', 'types', 'constants', 'complete_items', 'command_names'];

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
        // Inside the registry: a folder of it is a command's own code, but for the ones that
        // are shared; and of its files, the ones listed are no command's.
        .filter((target) => !target.startsWith('..'))
        .filter((target) =>
          target.includes(sep)
            ? !SHARED_FOLDERS.includes(target.split(sep)[0])
            : !SHARED_FILES.includes(target || 'index')
        )
        .map((target) => `${name}: ${target}`)
    );

    expect(violations).toEqual([]);
  });

  it('runs the code of a command in one place: where a query in brackets is made of commands', () => {
    // However the code of a command is reached: by asking for its methods, or through them.
    const RUNS_A_COMMAND = /getCommandMethods|methodsOf|\.methods\b|\.autocomplete\s*\(/;

    // The file that asks the registry for the methods, and the one that runs them.
    expect(
      files
        .filter(({ source }) => RUNS_A_COMMAND.test(source))
        .map(({ name }) => name)
        .sort()
    ).toEqual(['known_commands.ts', join('slots', 'subquery_continuing.ts')]);
  });

  it('asks the registry what commands there are in one place, and nowhere else', () => {
    expect(
      files.filter(({ source }) => source.includes('esqlCommandRegistry')).map(({ name }) => name)
    ).toEqual(['known_commands.ts']);
  });

  it('brings in the registry of commands in one file only, and loads it before neither', () => {
    // The registry holds the specs and the code that reads them asks the registry for the
    // other commands: where each is loaded first is left open by asking only when called.
    const VALUE_IMPORT = /^import \{[^}]*\} from '(?:\.\.\/)+registry';$/m;

    expect(files.filter(({ source }) => VALUE_IMPORT.test(source)).map(({ name }) => name)).toEqual(
      ['known_commands.ts']
    );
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

  it('imports the code of no language from anywhere else either', () => {
    // The code of a language is not all in its folder: what it is built on is named after it.
    const languages = sourceFiles(LANGUAGES_DIR).map((path) => basename(path, '.ts'));
    const violations = files
      .filter(({ name }) => name !== join('slots', 'languages.ts'))
      .flatMap(({ name, source }) =>
        [...source.matchAll(IMPORT)]
          .map(([, target]) => target)
          .filter((target) => languages.some((language) => target.toLowerCase().includes(language)))
          .map((target) => `${name}: ${target}`)
      );

    expect(languages.length).toBeGreaterThan(0);
    expect(violations).toEqual([]);
  });

  it('sees every way a file is brought in', () => {
    const found = (source: string) => [...source.matchAll(IMPORT)].map(([, target]) => target);

    expect(found(`import { a } from './a';`)).toEqual(['./a']);
    expect(found(`import './b';`)).toEqual(['./b']);
    expect(found(`const c = await import('./c');`)).toEqual(['./c']);
    expect(found(`const d = require('./d');`)).toEqual(['./d']);
  });

  it('lists the languages of a query in one place, where one can be spelt as a command is', () => {
    expect(
      files.filter(({ source }) => LANGUAGE_LIST.test(source)).map(({ name }) => name)
    ).toEqual([join('slot_types', 'embedded.ts')]);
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
