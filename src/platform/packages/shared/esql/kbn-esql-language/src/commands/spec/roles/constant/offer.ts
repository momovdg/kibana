/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { ControlTriggerSource, type ESQLVariableType } from '@kbn/esql-types';
import { ReplacementRangeStrategyKind } from '../../../../language/autocomplete/utils/prefix_range';
import { getControlSuggestionIfSupported } from '../../../definitions/utils/autocomplete/helpers';
import { SuggestionCategory } from '../../../../language/autocomplete/utils/sorting/types';
import { buildConstantsDefinitions, getDateLiterals } from '../../../definitions/utils/literals';
import { buildAddValuePlaceholder } from '../../../registry/complete_items';
import type { ISuggestionItem } from '../../../registry/types';
import type { CursorPosition } from '../../read/cursor';
import { format, isText, QUOTE, quoted, withSymbol } from '../../offer/format';
import type { OfferContext, SlotOffer } from '../../offer/offer';
import type { ExpectedSlot } from '../../read/reading';
import type { NamedValues } from '../types';
import type { ConstantSlot } from '../../types';
import { controlsOf } from '../controls';
import { writtenKey } from '../entity/entity';
import { buildValueToFill } from '../fill';
import { offerAround } from '../typed_word';

/** A control for the value, where the editor can make one, and the controls that exist. */
const offerControls = (type: ESQLVariableType, context: OfferContext): ISuggestionItem[] => {
  const { supportsControls, variables } = controlsOf(context);

  return getControlSuggestionIfSupported(
    Boolean(supportsControls),
    type,
    ControlTriggerSource.SMART_SUGGESTION,
    variables
  );
};

// A number, or one of the words that are values: written whole, it can be all of a value.
const WHOLE_LITERAL = /^(-?\d+(\.\d+)?|true|false|null)$/i;

// A number with its unit.
const WITH_UNIT = /^\d+(\.\d+)?[a-z]+$/i;

/** A value the editor proposes, with what it says about it. */
const buildValue = (value: string, detail: string, isQuoted: boolean): ISuggestionItem => ({
  label: value,
  text: value,
  kind: 'Value',
  detail,
  category: isQuoted ? SuggestionCategory.CONSTANT_VALUE : SuggestionCategory.VALUE,
});

/** The ways the editor has to give a point in time: one that inserts nothing opens a picker. */
const offerPointsInTime = (position: CursorPosition): ISuggestionItem[] =>
  getDateLiterals().map((item) => (item.text ? format(item, 'value', position) : item));

/** The values that depend on what is written for another slot: those of the name written. */
const namedValuesOf = (
  { valuesBy }: ConstantSlot,
  { references }: OfferContext
): NamedValues | undefined => {
  const name = valuesBy && writtenKey(valuesBy.slot, { references });

  return name === undefined ? undefined : valuesBy?.values[name];
};

/**
 * The values of a name, as the editor offers them. A text is written in quotes; inside a quote
 * that is open, it takes the place of what is typed there.
 */
const offerNamedValues = (
  { quoted: isQuoted, values }: NamedValues,
  { cursor: { word, position } }: OfferContext
): ISuggestionItem[] => {
  const items = Object.entries(values).map(([value, detail]) =>
    buildValue(value, detail, isQuoted === true)
  );

  if (!isQuoted) {
    return items.map((item) => format(item, 'value', position));
  }
  if (!word || !isText(word.text)) {
    return items.map((item) => format({ ...item, text: quoted(item.text) }, 'value', position));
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
 * Whether a word is all of a value: a number or a word that is one, with its unit where the
 * slot takes one, or a value proposed.
 */
const isWholeValue = (
  word: string,
  proposed: ISuggestionItem[],
  { withUnit }: ConstantSlot
): boolean =>
  WHOLE_LITERAL.test(word) ||
  (withUnit === true && WITH_UNIT.test(word)) ||
  proposed.some(({ text }) => text.trim().toLowerCase() === word.toLowerCase());

/**
 * What the editor proposes for a constant: values, ready-made values to fill in, and
 * controls. In a list, the values for an item after the first can differ. A value that is
 * always followed by a symbol comes with it; what is filled in does not. A value typed in
 * full comes with what follows it, next to the values it can still go on to be.
 */
export const offerConstants = (
  slot: ConstantSlot,
  { listed, followedBy, afterWord, endsItem }: ExpectedSlot,
  context: OfferContext
): SlotOffer => {
  const { suggestedValues = [], detail = '', placeholders = [], control } = slot;
  const { list, words = {}, valueToFill, pointInTime } = slot;
  const { word, position } = context.cursor;
  const values = (listed.length && list?.suggestedNextValues) || suggestedValues;
  const named = namedValuesOf(slot, context);

  // Inside a quote that is open, a text is chosen: nothing is written after it there.
  if (isText(word?.text)) {
    return { items: named?.quoted ? offerNamedValues(named, context) : [] };
  }

  const proposed = [
    ...Object.entries(words).map(([value, about]) =>
      format(buildValue(value, about, false), 'value', position)
    ),
    ...(named ? offerNamedValues(named, context) : []),
    // What ends an item of a list is written as one: the comma that can follow sticks to it.
    ...buildConstantsDefinitions([...values], detail).map((item) =>
      format(item, endsItem ? 'listed' : 'value', position)
    ),
    ...(pointInTime ? offerPointsInTime(position) : []),
  ];
  const isWhole = word !== undefined && isWholeValue(word.text, proposed, slot);
  const {
    items,
    afterWord: following,
    isWordWhole,
  } = offerAround(
    proposed.map((item) => withSymbol(item, followedBy)),
    word?.text,
    isWhole,
    afterWord
  );

  // A value that is written whole is not proposed to be filled in again.
  const toFill = isWhole
    ? []
    : [
        ...placeholders.map((placeholder) => buildAddValuePlaceholder(placeholder)),
        ...(control ? offerControls(control, context) : []),
        ...(valueToFill ? [buildValueToFill(valueToFill, position)] : []),
      ];

  return { items: [...items, ...toFill], afterWord: following, isWordWhole };
};
