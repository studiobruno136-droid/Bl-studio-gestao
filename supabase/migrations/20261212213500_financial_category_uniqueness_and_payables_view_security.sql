-- Garante a chave de conflito usada pela inicialização das categorias financeiras.
-- A consulta anterior confirmou que não existem duplicidades para esta combinação.
CREATE UNIQUE INDEX IF NOT EXISTS financial_categories_user_name_entry_type_uidx
  ON public.financial_categories (user_id, name, entry_type);

-- Faz a view respeitar as políticas RLS das tabelas subjacentes.
ALTER VIEW public.accounts_payable SET (security_invoker = true);
