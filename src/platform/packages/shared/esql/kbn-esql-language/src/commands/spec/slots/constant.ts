/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { ControlTriggerSource, type ESQLVariableType } from '@kbn/esql-types';
import { getControlSuggestionIfSupported } from '../../definitions/utils/autocomplete/helpers';
import { SuggestionCategory } from '../../../language/autocomplete/utils/sorting/types';
import { buildConstantsDefinitions } from '../../definitions/utils/literals';
import { buildAddValuePlaceholder } from '../../registry/complete_items';
import type { ISuggestionItem } from '../../registry/types';
import { format } from '../format';
import type { OfferContext } from '../offer';
import type { ConstantSlot } from '../types';
import { buildTextToFill } from './text_to_fill';

/** A control for the value, where the editor can make one, and the controls that exist. */
const offerControls = (type: ESQLVariableType, { context }: OfferContext): ISuggestionItem[] =>
  getControlSuggestionIfSupported(
    Boolean(context?.supportsControls),
    type,
    ControlTriggerSource.SMART_SUGGESTION,
    context?.variables
  );

/**
 * What the editor proposes for a constant: values, ready-made values to fill in, and
 * controls. In a list, the values for an item after the first can differ.
 */
export const offerConstants = (
  {
    suggestedValues = [],
    detail = '',
    placeholders = [],
    control,
    textToFill,
    list,
    words = {},
  }: ConstantSlot,
  listed: string[],
  context: OfferContext
): ISuggestionItem[] => {
  const values = (listed.length && list?.suggestedNextValues) || suggestedValues;

  return [
    ...Object.entries(words).map(([word, about]) =>
      format(
        {
          label: word,
          text: word,
          kind: 'Value',
          detail: about,
          category: SuggestionCategory.VALUE,
        },
        'value',
        context.cursor.position
      )
    ),
    ...buildConstantsDefinitions([...values], detail).map((item) =>
      format(item, 'value', context.cursor.position)
    ),
    ...placeholders.map((placeholder) => buildAddValuePlaceholder(placeholder)),
    ...(control ? offerControls(control, context) : []),
    ...(textToFill ? [buildTextToFill(textToFill, context.cursor.position)] : []),
  ];
};
