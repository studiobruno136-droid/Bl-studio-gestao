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

const parseCurrencyInput = (rawValue, decimals) => {
  const raw = String(rawValue ?? '').trim();
  if (!raw) return null;

  // Quando o usuário informa vírgula ou ponto, respeita o separador decimal.
  // Também aceita o valor já formatado como "R$ 1.234,56".
  if (/[,.]/.test(raw)) {
    let normalized = raw.replace(/[^0-9,.-]/g, '');
    if (normalized.includes(',')) {
      normalized = normalized.replace(/\./g, '').replace(',', '.');
    }
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : null;
  }

  // Sem separador, a digitação funciona como teclado financeiro: dígitos = centavos.
  const digits = raw.replace(/\D/g, '');
  return digits ? Number(digits) / (10 ** decimals) : null;
};

/**
 * Campo monetário BRL.
 * Aceita digitação em centavos (123456 -> R$ 1.234,56) e valores com
 * separador decimal (0,50 ou 0.50 -> R$ 0,50), mantendo número decimal no estado.
 */
export default function CurrencyInput({ value, onChange, decimals = 2, max, inputMode = 'decimal', ...props }) {
  const handleChange = event => {
    const typed = parseCurrencyInput(event.target.value, decimals);
    if (typed === null) {
      onChange?.('');
      return;
    }
    const numeric = max !== undefined && max !== null && Number.isFinite(Number(max))
      ? Math.min(typed, Number(max))
      : typed;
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
