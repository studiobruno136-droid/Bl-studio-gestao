import React from 'react';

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
 * Campo monetário: recebe e devolve valor numérico decimal em string
 * (ex.: "12.34"), mas exibe sempre a máscara brasileira (R$ 12,34).
 * Os dígitos digitados representam centavos, como em teclados de caixa.
 */
export default function CurrencyInput({ value, onChange, decimals = 2, max, inputMode = 'decimal', ...props }) {
  const handleChange = event => {
    const digits = event.target.value.replace(/\D/g, '');
    if (!digits) {
      onChange?.('');
      return;
    }
    const divisor = 10 ** decimals;
    const typed = Number(digits) / divisor;
    const numeric = max !== undefined && max !== null && Number.isFinite(Number(max)) ? Math.min(typed, Number(max)) : typed;
    onChange?.(numeric.toFixed(decimals));
  };

  return (
    <input
      {...props}
      type="text"
      inputMode={inputMode}
      autoComplete="off"
      value={formatBRLInput(value, decimals)}
      onChange={handleChange}
    />
  );
}
