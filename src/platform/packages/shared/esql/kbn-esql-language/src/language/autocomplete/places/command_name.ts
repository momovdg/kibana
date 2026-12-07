/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ESQLAstAllCommands } from '@elastic/esql/types';
import { withAutoSuggest } from '../../../commands/definitions/utils/autocomplete/helpers';
import { esqlCommandRegistry } from '../../../commands/registry';
import type { ISuggestionItem } from '../../../commands/registry/types';
import { write } from '../../../commands/spec/offer/format';

/*
 * The name of a command that is written in several words, as a type and a name. While its
 * first word is typed it is a command that starts, as any other. Once that word is written,
 * what is left of the name is what comes next, before anything of the command itself.
 */

/** A name a command can be written under, in capitals, with what the editor says of it. */
interface Name {
  words: string[];
  detail: string;
}

/** The names a command is written under: one for each of its types, where it has types. */
const namesOf = (command: ESQLAstAllCommands): Name[] => {
  const definition = esqlCommandRegistry.getCommandByName(command.name);

  if (!definition) {
    return [];
  }

  const { name, metadata } = definition;
  const wordsOf = (text: string) => text.toUpperCase().split(' ');

  return metadata.types?.length
    ? metadata.types.map((type) => ({
        words: [...wordsOf(type.name), ...wordsOf(name)],
        detail: type.description ?? metadata.description,
      }))
    : [{ words: wordsOf(name), detail: metadata.description }];
};

const startsWith = (words: string[], start: string[]): boolean =>
  start.length <= words.length && start.every((word, position) => word === words[position]);

/** A name of several words that is not all written yet. */
export interface NameBeingWritten {
  /** How many of its words are written whole: none while the first is typed. */
  wholeWords: number;
  /** What is left of it, with the space that ends the name: each name it can still become. */
  rest: ISuggestionItem[];
}

/**
 * The name of a command, where it has several words and they are not all written yet.
 * Undefined where the name is written or is one word: the command itself goes on.
 */
export const nameBeingWritten = (
  query: string,
  command: ESQLAstAllCommands,
  cursorPosition: number
): NameBeingWritten | undefined => {
  const names = namesOf(command);

  if (!names.some(({ words }) => words.length > 1)) {
    return undefined;
  }

  const written = query.slice(command.location.min, cursorPosition).toUpperCase().split(/\s+/);
  // The last word is still being typed: there is none after a space.
  const whole = written.slice(0, -1);
  const typed = written[written.length - 1];

  // Once as many words are written as the name has, the name is written, whatever they are:
  // the grammar took them for it.
  if (names.every(({ words }) => whole.length >= words.length)) {
    return undefined;
  }

  return {
    wholeWords: whole.length,
    rest: names
      .filter(({ words }) => startsWith(words, whole) && words[whole.length]?.startsWith(typed))
      .map(({ words, detail }) => {
        const rest = words.slice(whole.length).join(' ');

        return withAutoSuggest({
          label: rest,
          text: write(rest, 'keyword'),
          kind: 'Keyword',
          detail,
        });
      }),
  };
};
