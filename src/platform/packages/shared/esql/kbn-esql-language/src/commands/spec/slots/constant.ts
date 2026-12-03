/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { ControlTriggerSource, type ESQLVariableType } from '@kbn/esql-types';
import { ReplacementRangeStrategyKind } from '../../../language/autocomplete/utils/prefix_range';
import { getControlSuggestionIfSupported } from '../../definitions/utils/autocomplete/helpers';
import { SuggestionCategory } from '../../../language/autocomplete/utils/sorting/types';
import { buildConstantsDefinitions } from '../../definitions/utils/literals';
import { buildAddValuePlaceholder } from '../../registry/complete_items';
import type { ISuggestionItem } from '../../registry/types';
import { format, withSymbol } from '../format';
import type { OfferContext, SlotOffer } from '../offer';
import type { ExpectedSlot } from '../reading';
import type { NamedValues } from '../slot_types';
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

// A number, or one of the words that are values: written whole, it can be all of a value.
const WHOLE_LITERAL = /^(-?\d+(\.\d+)?|true|false|null)$/i;

const QUOTE = '"';

/** A value the editor proposes, with what it says about it. */
const buildValue = (value: string, detail: string, isText: boolean): ISuggestionItem => ({
  label: value,
  text: value,
  kind: 'Value',
  detail,
  category: isText ? SuggestionCategory.CONSTANT_VALUE : SuggestionCategory.VALUE,
});

/** The values that depend on what is written for another slot: those of the name written. */
const namedValuesOf = (
  { valuesBy }: ConstantSlot,
  { references }: OfferContext
): NamedValues | undefined => {
  const name = valuesBy && references.valueOf(valuesBy.slot)?.toLowerCase();

  return name === undefined ? undefined : valuesBy?.values[name as Lowercase<string>];
};

/**
 * The values of a name, as the editor offers them. A text is written in quotes; inside a quote
 * that is open, it takes the place of what is typed there.
 */
const offerNamedValues = (
  { quoted, values }: NamedValues,
  { cursor: { word, position } }: OfferContext
): ISuggestionItem[] => {
  const items = Object.entries(values).map(([value, detail]) =>
    buildValue(value, detail, quoted === true)
  );

  if (!quoted) {
    return items.map((item) => format(item, 'value', position));
  }
  // A number or a word that is a value, typed in full, is not the start of a text.
  if (word && WHOLE_LITERAL.test(word.text)) {
    return [];
  }
  if (!word?.text.startsWith(QUOTE)) {
    return items.map((item) =>
      format({ ...item, text: `${QUOTE}${item.text}${QUOTE}` }, 'value', position)
    );
  }

  const typed = word.text.slice(QUOTE.length);

  return items.map((item) => ({
    ...item,
    replacementRangeStrategy: {
      kind: ReplacementRangeStrategyKind.WHOLE_SCOPE,
      scopeText: typed,
      startOffset: word.start + QUOTE.length,
    },
  }));
};

/**
 * What the editor proposes for a constant: values, ready-made values to fill in, and
 * controls. In a list, the values for an item after the first can differ. A value that is
 * always followed by a symbol comes with it; what is filled in does not.
 */
export const offerConstants = (
  slot: ConstantSlot,
  { listed, followedBy, afterWord = [] }: ExpectedSlot,
  context: OfferContext
): SlotOffer => {
  const { suggestedValues = [], detail = '', placeholders = [], control, textToFill } = slot;
  const { list, words = {} } = slot;
  const { word, position } = context.cursor;
  const values = (listed.length && list?.suggestedNextValues) || suggestedValues;
  const named = namedValuesOf(slot, context);
  // Inside a quote that is open, nothing is written after the value: the quote is not closed.
  const isInQuote = word?.text.startsWith(QUOTE) === true;

  if (isInQuote) {
    return { items: named?.quoted ? offerNamedValues(named, context) : [] };
  }

  return {
    items: [
      ...[
        ...Object.entries(words).map(([value, about]) =>
          format(buildValue(value, about, false), 'value', position)
        ),
        ...(named ? offerNamedValues(named, context) : []),
        ...buildConstantsDefinitions([...values], detail).map((item) =>
          format(item, 'value', position)
        ),
      ].map((item) => withSymbol(item, followedBy)),
      ...placeholders.map((placeholder) => buildAddValuePlaceholder(placeholder)),
      ...(control ? offerControls(control, context) : []),
      ...(textToFill ? [buildTextToFill(textToFill, position)] : []),
    ],
    // A literal typed in full comes with what follows it.
    ...(word && WHOLE_LITERAL.test(word.text) && { afterWord }),
  };
};
