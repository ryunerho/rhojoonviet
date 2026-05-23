type CaretTokenMatcher = (character: string) => boolean;

export function preserveFormattedNumberCaret(
  input: HTMLInputElement,
  isCaretToken: CaretTokenMatcher = isDigitCaretToken,
) {
  const selectionStart = input.selectionStart;

  if (selectionStart === null) {
    return;
  }

  const tokenCountBeforeCaret = countCaretTokens(input.value.slice(0, selectionStart), isCaretToken);

  requestAnimationFrame(() => {
    if (document.activeElement !== input) {
      return;
    }

    const nextPosition = getCaretPositionForTokenCount(input.value, tokenCountBeforeCaret, isCaretToken);

    try {
      input.setSelectionRange(nextPosition, nextPosition);
    } catch {
      // Some mobile browsers can reject selection updates for transient input states.
    }
  });
}

export function isDecimalCaretToken(character: string) {
  return character === "." || isDigitCaretToken(character);
}

function isDigitCaretToken(character: string) {
  return /\d/.test(character);
}

function countCaretTokens(value: string, isCaretToken: CaretTokenMatcher) {
  let count = 0;

  for (const character of value) {
    if (isCaretToken(character)) {
      count += 1;
    }
  }

  return count;
}

function getCaretPositionForTokenCount(
  value: string,
  tokenCount: number,
  isCaretToken: CaretTokenMatcher,
) {
  if (tokenCount <= 0) {
    return 0;
  }

  let count = 0;

  for (let index = 0; index < value.length; index += 1) {
    if (isCaretToken(value[index])) {
      count += 1;
    }

    if (count >= tokenCount) {
      return index + 1;
    }
  }

  return value.length;
}
