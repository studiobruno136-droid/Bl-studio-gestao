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

/**
 * Campo monetário BRL com comportamento de teclado financeiro:
 * cada dígito digitado é acrescentado à sequência de centavos.
 * Ex.: 1 -> R$ 0,01; 15 -> R$ 0,15; 100 -> R$ 1,00.
 *
 * O cursor permanece no fim para que a máscara formatada não faça
 * os próximos dígitos entrarem em posições inesperadas.
 */
export default function CurrencyInput({ value, onChange, decimals = 2, max, inputMode = 'numeric', ...props }) {
  const inputRef = useRef(null);
  const formattedValue = formatBRLInput(value, decimals);

  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input || document.activeElement !== input) return;
    const end = input.value.length;
    input.setSelectionRange(end, end);
  }, [formattedValue]);

  const handleChange = event => {
    // Ignora símbolos e separadores da máscara: somente os dígitos contam.
    const digits = event.target.value.replace(/\D/g, '');
    if (!digits) {
      onChange?.('');
      return;
    }

    const typed = Number(digits) / (10 ** decimals);
    const numeric = max !== undefined && max !== null && Number.isFinite(Number(max))
      ? Math.min(typed, Number(max))
      : typed;
    onChange?.(numeric.toFixed(decimals));
  };

  const handleKeyDown = event => {
    // Evita que setas e cliques posicionem o cursor no meio da máscara.
    if (['ArrowLeft', 'ArrowRight', 'Home'].includes(event.key)) {
      event.preventDefault();
      const input = inputRef.current;
      if (input) input.setSelectionRange(input.value.length, input.value.length);
    }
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
      onFocus={event => {
        props.onFocus?.(event);
        const input = event.currentTarget;
        requestAnimationFrame(() => input.setSelectionRange(input.value.length, input.value.length));
      }}
    />
  );
}
