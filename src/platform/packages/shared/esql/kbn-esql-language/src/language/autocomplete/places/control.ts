/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { ControlTriggerSource, ESQLVariableType } from '@kbn/esql-types';
import { getControlSuggestionIfSupported } from '../../../commands/definitions/utils';
import {
  controlTypeCreatedBy,
  getVariablePrefix,
} from '../../../commands/definitions/utils/autocomplete/helpers';
import type { ISuggestionItem } from '../../../commands/registry/types';
import type { KibanaResources } from '../kibana_resources';
import type { CursorPlace } from '../cursor_place';

// What the marks ask for where the place says nothing: one for a value, two for a field.
const ASKED_BY_MARKS = { 1: ESQLVariableType.VALUES, 2: ESQLVariableType.FIELDS } as const;

/**
 * The kind of control the marks ask for. The marks say whether a value or a name is meant;
 * which kind of value or of name, the place says, where it takes one: a function where rows
 * are aggregated, a field where a column is read.
 */
const kindAsked = (marks: 1 | 2, offeredBeforeMarks: ISuggestionItem[]): ESQLVariableType => {
  const typed = getVariablePrefix(ASKED_BY_MARKS[marks]);
  const taken = offeredBeforeMarks
    .map(controlTypeCreatedBy)
    .find((type) => type !== undefined && getVariablePrefix(type) === typed);

  return taken ?? ASKED_BY_MARKS[marks];
};

/**
 * After the question marks of a control: the controls of the kind they ask for, by name, and
 * the one that creates a control, where the editor has controls.
 */
export const suggestControls = async (
  { marks }: Extract<CursorPlace, { kind: 'control' }>,
  { supportsControls, getVariables }: KibanaResources,
  suggestBeforeMarks: () => Promise<ISuggestionItem[]>
): Promise<ISuggestionItem[]> =>
  getControlSuggestionIfSupported(
    supportsControls(),
    // The place is only asked where there are controls: it offers none of them otherwise.
    kindAsked(marks, supportsControls() ? await suggestBeforeMarks() : []),
    ControlTriggerSource.QUESTION_MARK,
    getVariables(),
    false
  );
