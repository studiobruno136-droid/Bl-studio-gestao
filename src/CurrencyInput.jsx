import React, { useState } from 'react';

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

const toMinorUnitDigits = (value, decimals) => {
  const number = Number(String(value ?? '').replace(',', '.'));
  if (!Number.isFinite(number)) return '';
  return String(Math.round(Math.abs(number) * (10 ** decimals)));
};

/**
 * Campo monetário BRL.
 * Durante a edição, recebe os algarismos em sequência como um teclado financeiro:
 * 4, 9, 0 -> R$ 4,90. Ao sair do campo, volta a exibir o valor formatado em BRL.
 * O estado externo continua recebendo uma string decimal (ex.: "4.90").
 */
export default function CurrencyInput({ value, onChange, decimals = 2, max, inputMode = 'decimal', ...props }) {
  const [focused, setFocused] = useState(false);
  const [rawDigits, setRawDigits] = useState('');

  const handleFocus = event => {
    setFocused(true);
    setRawDigits(toMinorUnitDigits(value, decimals));
    // Facilita substituir um valor existente sem precisar apagar cada casa.
    event.currentTarget.select();
    props.onFocus?.(event);
  };

  const handleChange = event => {
    const digits = event.target.value.replace(/\D/g, '');
    setRawDigits(digits);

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

  const handleBlur = event => {
    setFocused(false);
    props.onBlur?.(event);
  };

  return (
    <input
      {...props}
      type="text"
      inputMode={inputMode}
      autoComplete="off"
      value={focused ? rawDigits : formatBRLInput(value, decimals)}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={handleBlur}
    />
  );
}
