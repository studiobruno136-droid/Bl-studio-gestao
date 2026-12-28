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
 * Campo monetário BRL com teclado financeiro:
 * cada algarismo acrescentado representa a próxima casa dos centavos.
 * 1, 5, 0, 0 -> R$ 0,01; R$ 0,15; R$ 1,50; R$ 15,00.
 * Valores colados com vírgula/ponto preservam o separador decimal.
 */
export default function CurrencyInput({ value, onChange, decimals = 2, max, inputMode = 'numeric', ...props }) {
  const inputRef = useRef(null);
  const rawDigitsRef = useRef(toMinorDigits(value, decimals));
  const previousValueRef = useRef(value);
  const lastEmittedValueRef = useRef(undefined);
  const formattedValue = formatBRLInput(value, decimals);

  // Sincroniza alterações externas (limpar formulário, carregar outro registro etc.)
  // sem apagar a sequência que acabou de ser digitada pelo próprio componente.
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

  const handleChange = event => {
    const nativeEvent = event.nativeEvent || {};
    const inputType = nativeEvent.inputType || '';
    const data = nativeEvent.data;

    if (inputType === 'insertText' && /^\d$/.test(data || '')) {
      const input = event.currentTarget;
      const selectedAll = input.selectionStart === 0 && input.selectionEnd === input.value.length;
      const current = selectedAll ? '' : rawDigitsRef.current;
      emitDigits(current + data);
      return;
    }

    if (inputType === 'deleteContentBackward' || inputType === 'deleteContentForward') {
      emitDigits(rawDigitsRef.current.slice(0, -1));
      return;
    }

    // Preenchimento automático, colagem e leitores de código podem substituir
    // o conteúdo inteiro; nesses casos interpretamos o texto recebido.
    const pasted = parsePastedValue(event.target.value, decimals);
    if (pasted === '') {
      emitDigits('');
      return;
    }
    const nextDigits = toMinorDigits(pasted, decimals);
    emitDigits(nextDigits);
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
