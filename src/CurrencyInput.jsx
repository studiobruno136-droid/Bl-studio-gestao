import React, { useEffect, useRef, useState } from 'react';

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
 * O texto exibido é mantido localmente para que o navegador consiga concluir
 * operações de preenchimento/colagem mesmo quando o pai atualiza o estado
 * durante o evento de entrada. O valor numérico continua controlado pelo pai.
 */
export default function CurrencyInput({
  value, onChange, decimals = 2, max, inputMode = 'numeric', ...props
}) {
  const inputRef = useRef(null);
  const rawDigitsRef = useRef(toMinorDigits(value, decimals));
  const lastEmittedValueRef = useRef(value);
  const [displayValue, setDisplayValue] = useState(() => formatBRLInput(value, decimals));

  useEffect(() => {
    // Atualizações externas (reset, carregamento ou troca de registro) devem
    // atualizar o campo; atualizações emitidas pelo próprio campo já estão visíveis.
    if (value !== lastEmittedValueRef.current) {
      rawDigitsRef.current = toMinorDigits(value, decimals);
      setDisplayValue(formatBRLInput(value, decimals));
      lastEmittedValueRef.current = value;
    }
  }, [value, decimals]);

  const emitValue = nextValue => {
    const normalized = nextValue === '' ? '' : Number(nextValue).toFixed(decimals);
    lastEmittedValueRef.current = normalized;
    onChange?.(normalized);
  };

  const emitDigits = digits => {
    rawDigitsRef.current = digits;
    if (!digits) {
      setDisplayValue('');
      emitValue('');
      return;
    }

    const typed = Number(digits) / (10 ** decimals);
    const numeric = max !== undefined && max !== null && Number.isFinite(Number(max))
      ? Math.min(typed, Number(max))
      : typed;
    const nextValue = numeric.toFixed(decimals);
    if (numeric !== typed) rawDigitsRef.current = toMinorDigits(nextValue, decimals);
    setDisplayValue(formatBRLInput(nextValue, decimals));
    emitValue(nextValue);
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

  const handleInput = event => {
    const rawText = event.currentTarget.value;
    emitParsedText(rawText);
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
      value={displayValue}
      onInput={handleInput}
      onChange={handleInput}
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
