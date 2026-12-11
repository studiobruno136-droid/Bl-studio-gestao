-- Complemento de integridade do Financeiro B&L Studio
-- Execute uma única vez no Supabase SQL Editor.

-- Impede contas duplicadas para o mesmo usuário e tipo.
CREATE UNIQUE INDEX IF NOT EXISTS financial_accounts_user_type_unique
ON public.financial_accounts (user_id, account_type);

-- Impede categorias padrão duplicadas para o mesmo usuário.
CREATE UNIQUE INDEX IF NOT EXISTS financial_categories_user_name_type_unique
ON public.financial_categories (user_id, name, entry_type);

-- Chaves compostas permitem validar que uma conta/categoria pertence ao mesmo usuário do lançamento.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'financial_accounts_id_user_unique'
  ) THEN
    ALTER TABLE public.financial_accounts
      ADD CONSTRAINT financial_accounts_id_user_unique UNIQUE (id, user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'financial_categories_id_user_unique'
  ) THEN
    ALTER TABLE public.financial_categories
      ADD CONSTRAINT financial_categories_id_user_unique UNIQUE (id, user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'financial_entries_account_user_fk'
  ) THEN
    ALTER TABLE public.financial_entries
      ADD CONSTRAINT financial_entries_account_user_fk
      FOREIGN KEY (account_id, user_id)
      REFERENCES public.financial_accounts (id, user_id)
      ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'financial_entries_category_user_fk'
  ) THEN
    ALTER TABLE public.financial_entries
      ADD CONSTRAINT financial_entries_category_user_fk
      FOREIGN KEY (category_id, user_id)
      REFERENCES public.financial_categories (id, user_id)
      ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'financial_transfers_from_user_fk'
  ) THEN
    ALTER TABLE public.financial_transfers
      ADD CONSTRAINT financial_transfers_from_user_fk
      FOREIGN KEY (from_account_id, user_id)
      REFERENCES public.financial_accounts (id, user_id)
      ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'financial_transfers_to_user_fk'
  ) THEN
    ALTER TABLE public.financial_transfers
      ADD CONSTRAINT financial_transfers_to_user_fk
      FOREIGN KEY (to_account_id, user_id)
      REFERENCES public.financial_accounts (id, user_id)
      ON DELETE RESTRICT;
  END IF;
END $$;
