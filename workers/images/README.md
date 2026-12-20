# B&L Studio Images Worker

Worker isolado para uploads autenticados e entrega pública de imagens pelo bucket R2 `blstudio-images`.

## Segurança

- R2 é acessado somente pelo binding do Worker; nenhuma chave S3/R2 é enviada ao navegador.
- Upload e exclusão exigem token de sessão Supabase válido.
- O Worker valida a sessão no Supabase Auth e confirma que a variação pertence ao usuário via Data API/RLS.
- Cada objeto fica sob `user_id/variant_id/`; exclusão verifica prefixo e metadados.
- Apenas JPG, PNG e WebP, até 50 MB.
- GET público é somente leitura e destinado às imagens do catálogo.

## Preparação manual no Cloudflare

1. Criar um bucket R2 separado chamado `blstudio-images`. Não reutilizar `blstudio-backups`.
2. No GitHub do repositório Gestão, cadastrar os secrets `CLOUDFLARE_WORKERS_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID`.
3. O token deve ter permissões mínimas para editar Workers Scripts e acessar o bucket R2 de imagens.
4. Em Actions, executar manualmente **Deploy B&L Studio Images Worker**.
5. Confirmar a URL `https://bl-studio-images.<subdominio-workers>.workers.dev`.
6. No painel do Worker, cadastrar `SUPABASE_ANON_KEY` como secret, usando a chave publishable/anon do projeto Supabase. Não colocar essa chave no código-fonte nem no frontend.
7. Para domínio próprio, configurar um Custom Domain no Worker depois de validar a URL workers.dev.

## Configuração do Worker

- `SUPABASE_URL`: já está no arquivo de configuração e não é segredo.
- `SUPABASE_ANON_KEY`: secret obrigatório do Worker; também pode ser definido com `wrangler secret put SUPABASE_ANON_KEY --config workers/images/wrangler.toml`.
- `ALLOWED_ORIGINS`: origens oficiais da Gestão e Vendas.
- R2 binding: `BLSTUDIO_IMAGES` -> bucket `blstudio-images`.

## Rotas

- `POST /api/upload`: multipart com `file` e `variantId`; retorna `key` e `url`.
- `DELETE /api/images`: JSON com `key` e `variantId`.
- `GET /public/<key>`: entrega a imagem pública.
- `HEAD /public/<key>`: metadados da imagem.

Não trocar os sites para esse Worker até que o deploy, os testes de autenticação e a cópia de imagens estejam validados.
