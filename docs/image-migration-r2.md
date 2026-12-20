# Migração controlada de imagens para Cloudflare R2

Este fluxo foi criado para a migração do bucket `product-images` do Supabase para o bucket `blstudio-images` do R2.

## Garantias de segurança

- O modo padrão é `dry-run`: inventaria Storage e `public.product_images`, mas não grava nada.
- O modo `copy` copia cada objeto mantendo exatamente o caminho original.
- A cópia é retomável: se o objeto já existir no R2, o script compara tamanho e SHA-256; se for idêntico, ignora; se divergir, interrompe sem sobrescrever.
- Cada novo upload é relido pelo Worker público e validado por tamanho e SHA-256.
- Os 5 objetos sem linha em `product_images` também são copiados e preservados.
- O script não atualiza `product_images.image_url`, não apaga registros e não remove arquivos do Supabase.
- O inventário tem uma trava de segurança para a referência aprovada: 186 objetos, 181 linhas vinculadas, 5 objetos extras e 1.847.190.159 bytes. Se a origem mudar, a execução para antes de copiar.

## Secrets necessários no GitHub

No repositório **Settings → Secrets and variables → Actions → New repository secret**, configurar:

1. `SUPABASE_SERVICE_ROLE_KEY`: chave de serviço do projeto Supabase `akkllaluuosnilsrguhf`. Mantenha-a apenas como secret do GitHub; nunca em arquivos, commits ou mensagens.
2. `CLOUDFLARE_ACCOUNT_ID`: ID da conta Cloudflare.
3. `CLOUDFLARE_R2_API_TOKEN`: token Cloudflare com permissão de escrita de objetos R2 no bucket de destino. Não reutilize uma chave S3 nem o token de deploy do Worker, a menos que tenha explicitamente essa permissão.

O modo `dry-run` só precisa do primeiro secret. O modo `copy` precisa dos três.

## Como executar

1. Abra **Actions → Migrate product images to Cloudflare R2 → Run workflow**.
2. Selecione `dry-run` primeiro e confira o relatório.
3. Só depois de revisar o inventário, execute `copy` manualmente.
4. Se a execução for interrompida, execute `copy` novamente: os objetos já copiados e idênticos serão validados e ignorados.

## Etapa posterior (não incluída neste fluxo)

Depois de validar todos os 186 objetos no R2 e testar Gestão e Vendas, será preparada uma etapa separada para trocar os 181 endereços em `product_images`. A remoção dos originais do Supabase exige uma aprovação separada e não faz parte desta automação.
