# Preparação do backup das URLs do R2

Este fluxo é uma etapa separada da cópia dos arquivos.

## O que faz
- Lê as 181 linhas de `public.product_images`.
- Exige que todas ainda usem URLs públicas do bucket legado `product-images`.
- Constrói o destino R2 preservando exatamente o caminho do objeto.
- Verifica por GET que cada um dos 181 destinos públicos responde com sucesso.
- Grava um snapshot com `migration_run_id`, `image_id`, URL antiga e URL nova na tabela `public.product_images_r2_migration_backup`.
- Confere que o snapshot contém exatamente 181 linhas.

## O que NÃO faz
- Não atualiza `product_images.image_url`.
- Não altera outras colunas.
- Não apaga registros nem objetos do Supabase.
- Não sobrescreve arquivos no R2.

## Execução
No GitHub: Actions → **Prepare R2 image URL backup** → Run workflow.
O secret `SUPABASE_SERVICE_ROLE_KEY` é lido exclusivamente do GitHub Actions.

O log deve terminar com `BACKUP_READY`, `rowsBackedUp: 181`, `publicR2UrlsValidated: 181`, `productImagesUpdated: 0` e `supabaseObjectsDeleted: 0`.

A atualização das URLs será implementada em uma etapa separada e não faz parte deste workflow.
