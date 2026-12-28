import React, { useLayoutEffect, useRef } from 'react';

const formatBRLInput = (value, decimals = 2) => {
  if (value === '' || value === null || value === undefined) return '';
  const number = Number(String(value).replace(',', '.'));
  if (!Number.isFinite(number)) return '';
  return number.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
};

const toMinorDigits = (value, decimals) => {
  if (value === '' || value === null || value === undefined) return '';
  const number = Number(String(value).replace(',', '.'));
  if (!Number.isFinite(number)) return '';
  return Math.round(Math.abs(number) * (10 ** decimals)).toString();
};

const parsePastedValue = (rawValue, decimals) => {
  const raw = String(rawValue ?? '').trim();
  if (!raw) return '';
  if (/[,.]/.test(raw)) {
    let normalized = raw.replace(/[^0-9,.-]/g, '');
    if (normalized.includes(',')) normalized = normalized.replace(/\./g, '').replace(',', '.');
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : '';
  }
  const digits = raw.replace(/\D/g, '');
  return digits ? (Number(digits) / (10 ** decimals)).toFixed(decimals) : '';
};

/**
 * Campo monetário BRL com teclado financeiro.
 * A digitação de teclas é tratada no keydown para não depender do
 * inputType/data do navegador, que varia entre teclado físico e móvel.
 * Colagem e preenchimento programático continuam aceitando valores decimais.
 */
export default function CurrencyInput({ value, onChange, decimals = 2, max, inputMode = 'numeric', ...props }) {
  const inputRef = useRef(null);
  const rawDigitsRef = useRef(toMinorDigits(value, decimals));
  const previousValueRef = useRef(value);
  const lastEmittedValueRef = useRef(undefined);
  const formattedValue = formatBRLInput(value, decimals);

  // Sincroniza resets e carregamento de outro registro sem apagar a digitação local.
  if (value !== previousValueRef.current) {
    if (value !== lastEmittedValueRef.current) {
      rawDigitsRef.current = toMinorDigits(value, decimals);
    }
    previousValueRef.current = value;
  }

  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input || document.activeElement !== input) return;
    const end = input.value.length;
    input.setSelectionRange(end, end);
  }, [formattedValue]);

  const emitDigits = digits => {
    rawDigitsRef.current = digits;
    if (!digits) {
      lastEmittedValueRef.current = '';
      onChange?.('');
      return;
    }

    const typed = Number(digits) / (10 ** decimals);
    const numeric = max !== undefined && max !== null && Number.isFinite(Number(max))
      ? Math.min(typed, Number(max))
      : typed;
    const nextValue = numeric.toFixed(decimals);
    if (numeric !== typed) rawDigitsRef.current = toMinorDigits(nextValue, decimals);
    lastEmittedValueRef.current = nextValue;
    onChange?.(nextValue);
  };

  const emitParsedText = rawText => {
    const parsed = parsePastedValue(rawText, decimals);
    if (parsed === '') {
      emitDigits('');
      return;
    }
    emitDigits(toMinorDigits(parsed, decimals));
  };

  const handleKeyDown = event => {
    props.onKeyDown?.(event);
    if (event.defaultPrevented) return;

    if (/^\d$/.test(event.key)) {
      event.preventDefault();
      const input = event.currentTarget;
      const selectedAll = input.selectionStart === 0 && input.selectionEnd === input.value.length;
      emitDigits((selectedAll ? '' : rawDigitsRef.current) + event.key);
      return;
    }

    if (event.key === 'Backspace' || event.key === 'Delete') {
      event.preventDefault();
      const input = event.currentTarget;
      const selectedAll = input.selectionStart === 0 && input.selectionEnd === input.value.length;
      emitDigits(selectedAll ? '' : rawDigitsRef.current.slice(0, -1));
    }
  };

  const handleChange = event => {
    // Teclados virtuais podem não emitir keydown; mantém a digitação financeira
    // como fallback quando o navegador informa claramente um único algarismo.
    const nativeEvent = event.nativeEvent || {};
    if (nativeEvent.inputType === 'insertText' && /^\d$/.test(nativeEvent.data || '') && event.currentTarget.value.includes('R$')) {
      // Digitação normal em um campo já formatado: acrescenta o algarismo
      // ao fluxo financeiro. Em fill/autofill, o navegador entrega o texto
      // cru (sem "R$"); nesse caso interpretamos o conteúdo inteiro, sem
      // anexá-lo ao valor anterior.
      emitDigits(rawDigitsRef.current + nativeEvent.data);
      return;
    }
    if (nativeEvent.inputType === 'deleteContentBackward' || nativeEvent.inputType === 'deleteContentForward') {
      emitDigits(rawDigitsRef.current.slice(0, -1));
      return;
    }
    emitParsedText(event.currentTarget.value);
  };

  const handlePaste = event => {
    props.onPaste?.(event);
    if (event.defaultPrevented) return;
    event.preventDefault();
    emitParsedText(event.clipboardData?.getData('text') || '');
  };

  return (
    <input
      {...props}
      ref={inputRef}
      type="text"
      inputMode={inputMode}
      autoComplete="off"
      value={formattedValue}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      onPaste={handlePaste}
      onFocus={event => {
        props.onFocus?.(event);
        const input = event.currentTarget;
        requestAnimationFrame(() => input.setSelectionRange(input.value.length, input.value.length));
      }}
      onClick={event => {
        props.onClick?.(event);
        const input = event.currentTarget;
        input.setSelectionRange(input.value.length, input.value.length);
      }}
    />
  );
}
