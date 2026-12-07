/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { ControlTriggerSource } from '@kbn/esql-types';
import { getControlSuggestionIfSupported } from '../../../commands/definitions/utils';
import type { ISuggestionItem } from '../../../commands/registry/types';
import type { KibanaResources } from '../kibana_resources';
import type { CursorPlace } from '../cursor_place';

/**
 * After the question marks of a control: the controls of the kind they ask for, by name, and
 * the one that creates a control, where the editor has controls.
 */
export const suggestControls = (
  { variableType }: Extract<CursorPlace, { kind: 'control' }>,
  { supportsControls, getVariables }: KibanaResources
): ISuggestionItem[] =>
  getControlSuggestionIfSupported(
    supportsControls(),
    variableType,
    ControlTriggerSource.QUESTION_MARK,
    getVariables(),
    false
  );
