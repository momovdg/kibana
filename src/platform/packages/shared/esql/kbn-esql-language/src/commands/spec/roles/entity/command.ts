/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { computePrefixRange } from '../../../../language/autocomplete/utils/prefix_range';
import { ESQL_APPLY_TEXT_REPLACEMENT_COMMAND } from '../../../registry/constants';
import type { ISuggestionItem } from '../../../registry/types';
import type { OfferContext } from '../../offer/offer';
import { restOfWord } from '../../read/written_next';

// esql-js: `mutate.commands` changes what a command reads in a tree and prints it again. The
// change here is of a text that is not finished, which the editor applies as an edit.

/**
 * An entity that another command reads, as the editor offers it where it is all its command
 * has: choosing it writes that other command in the place of this one. Where something else
 * is written in the command, the entity is offered as any other.
 */
export const changingCommand = (
  item: ISuggestionItem,
  otherCommand: string,
  context: OfferContext
): ISuggestionItem => {
  const { query, cursorPosition, command, references } = context;

  if (!references.isEmptyBesidesCursor()) {
    return item;
  }

  const text = item.text.trim();
  const { start } = computePrefixRange(query.substring(0, cursorPosition)).range;

  return {
    ...item,
    command: {
      title: 'Apply text replacement',
      id: ESQL_APPLY_TEXT_REPLACEMENT_COMMAND,
      arguments: [
        {
          replacementText: `${otherCommand} ${text}`,
          // From the start of the command to the end of the name, once it is inserted. The
          // name is inserted up to the cursor: what is left of the word it was typed in goes too.
          replaceStart: String(command.location.min),
          replaceEnd: String(start + text.length + restOfWord(context).length),
        },
      ],
    },
  };
};
