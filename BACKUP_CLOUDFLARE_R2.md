# Backup automático do Supabase no Cloudflare R2

Este backup é executado pelo GitHub Actions diariamente às 03:00 (horário de Brasília) e também pode ser iniciado manualmente. Ele grava os dumps do Postgres e mantém um espelho dos buckets do Supabase Storage no Cloudflare R2.

> O repositório é público. Nunca coloque senhas, chaves, connection strings ou arquivos de backup neste repositório. Todos os dados sensíveis devem ficar exclusivamente nos GitHub Actions Secrets.

## 1. Criar o bucket no Cloudflare R2

1. Abra o painel Cloudflare e entre em **R2 Object Storage**.
2. Crie um bucket privado chamado `blstudio-backups` (ou outro nome, desde que o secret `R2_BUCKET` use exatamente o mesmo).
3. Em **Manage R2 API Tokens**, crie um token com permissão **Object Read & Write**, limitado somente a esse bucket.
4. Guarde o Access Key ID e o Secret Access Key. O segredo é exibido uma única vez.
5. Copie o Account ID da Cloudflare. O endpoint S3 será `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`.

Não habilite acesso público para esse bucket.

## 2. Habilitar o endpoint S3 no Supabase Storage

1. Abra o projeto Supabase `akkllaluuosnilsrguhf`.
2. Entre em **Storage > Configuration > S3** (ou S3 Configuration).
3. Habilite o protocolo S3 e gere um par de Access Key ID e Secret Access Key.
4. Copie também o endpoint S3 e a região informados pelo Supabase.
5. Guarde essas credenciais somente nos GitHub Actions Secrets. Elas dão acesso amplo aos arquivos do Storage e não devem ser usadas no navegador.

O backup percorre todos os buckets visíveis para essas credenciais, não apenas o bucket atual de imagens.

## 3. Criar os GitHub Actions Secrets

No repositório `studiobruno136-droid/Bl-studio-gestao`, abra **Settings > Secrets and variables > Actions > New repository secret** e cadastre:

| Nome do secret | Valor |
|---|---|
| `SUPABASE_DB_URL` | Connection string Postgres do Supabase usando o **Session pooler** (porta 5432), obtida em Connect no painel do Supabase. Não use a senha isolada. |
| `SUPABASE_S3_ENDPOINT` | Endpoint S3 copiado do Supabase Storage. |
| `SUPABASE_S3_REGION` | Região S3 copiada do Supabase. |
| `SUPABASE_S3_ACCESS_KEY_ID` | Access Key ID gerado no Supabase Storage. |
| `SUPABASE_S3_SECRET_ACCESS_KEY` | Secret Access Key gerado no Supabase Storage. |
| `R2_ACCOUNT_ID` | Account ID da Cloudflare. |
| `R2_ACCESS_KEY_ID` | Access Key ID do token R2 limitado ao bucket de backup. |
| `R2_SECRET_ACCESS_KEY` | Secret Access Key do token R2. |
| `R2_BUCKET` | Nome do bucket R2, por exemplo `blstudio-backups`. |

Não envie esses valores em mensagens, issues, commits ou arquivos do projeto.

## 4. Executar o primeiro backup

Depois de cadastrar os nove secrets:

1. Abra a aba **Actions** do GitHub.
2. Selecione **Backup Supabase para Cloudflare R2**.
3. Clique em **Run workflow** e execute na branch `main`.
4. Aguarde todas as etapas ficarem verdes. A última etapa baixa novamente o arquivo e o checksum do R2 e valida o SHA-256 do conteúdo recebido.
5. No painel R2, confira os objetos em:
   - `database/AAAA/MM/DD/<ID-DA-EXECUCAO>/` — dumps comprimidos do banco e checksum SHA-256. Cada execução usa um identificador exclusivo do GitHub Actions, evitando sobrescrever backups do mesmo dia.
   - `storage/<nome-do-bucket>/current/` — espelho atual dos arquivos.
   - `storage/<nome-do-bucket>/history/` — versões anteriores de arquivos alterados ou removidos pelo espelhamento.

## 5. Retenção e restauração

O espelho usa `rclone sync --backup-dir`: a pasta `current` representa o estado mais recente; arquivos substituídos ou removidos são preservados em `history`. Configure uma regra de ciclo de vida no R2 para remover objetos de `storage/*/history/` após 90 dias, se essa retenção atender à necessidade do negócio. Não configure expiração para `current/` nem para `database/` sem uma política de retenção definida.

O workflow não executa restaurações automaticamente. Antes de confiar no backup para recuperação, faça um teste de restauração em um projeto Supabase separado e valide tabelas, funções, permissões, usuários e arquivos. O dump lógico do CLI não substitui um backup físico completo do Supabase; confira também as exclusões de schemas gerenciados na documentação oficial.

### Teste de restauração automatizado

O workflow **Testar restauração do backup R2** (`.github/workflows/test-restore-r2.yml`) baixa o backup mais recente, valida o SHA-256 e restaura roles, schema e dados em um PostgreSQL temporário. Em seguida, inventaria schemas, funções, views, triggers, políticas RLS e roles; recupera os arquivos de cada bucket listado em `storage.buckets`; compara os nomes dos objetos recuperados com os metadados restaurados; e verifica a integridade das imagens de `product-images`. O container temporário e os arquivos locais são removidos ao final, inclusive em caso de falha.

Esse teste não substitui uma restauração completa de um projeto Supabase gerenciado: serviços externos ao PostgreSQL, configurações do projeto, segredos, provedores de autenticação e endpoints precisam de validação própria.

## 6. O que o workflow salva

- Roles PostgreSQL (`roles.sql`).
- Schema SQL (`schema.sql`).
- Dados SQL (`data.sql`).
- Arquivos de todos os buckets acessíveis no Supabase Storage.
- Checksum SHA-256 do arquivo compactado do banco, validado novamente após baixar o arquivo do R2.
- Identificador exclusivo por execução para impedir que execuções no mesmo dia sobrescrevam o backup do banco.

O backup do banco e o backup de arquivos são independentes. O banco contém metadados do Storage, mas não os bytes dos arquivos.

## Documentação oficial

- [Backups do Supabase](https://supabase.com/docs/guides/platform/backups)
- [Backup automatizado com GitHub Actions](https://supabase.com/docs/guides/deployment/ci/backups)
- [Autenticação S3 do Supabase Storage](https://supabase.com/docs/guides/storage/s3/authentication)
- [Cloudflare R2 com API S3](https://developers.cloudflare.com/r2/get-started/s3/)
