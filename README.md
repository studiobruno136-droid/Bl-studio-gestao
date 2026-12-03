# B&L Studio Gestão — nova versão

Aplicativo web responsivo (PWA) em React + Vite, preparado para autenticação e acesso ao projeto Supabase existente.

## Requisitos
- Node.js 20 ou superior
- Projeto Supabase já configurado

## Configuração
1. Descompacte o ZIP.
2. Na pasta do projeto, copie `.env.example` para `.env`.
3. Confira `VITE_SUPABASE_URL` e preencha `VITE_SUPABASE_ANON_KEY` com a chave **publishable/anon** do projeto. Nunca use `service_role` ou chave secreta no navegador.
4. Abra um terminal na pasta e execute:

```bash
npm install
npm run dev
```

5. Abra o endereço local mostrado pelo Vite.

## Gerar versão para publicar
```bash
npm run build
```
A pasta `dist` será criada. Publique o conteúdo dela na Netlify. Configure as mesmas variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` nas variáveis de ambiente do site e faça novo deploy.

## O que já está implementado
- Login e criação de conta via Supabase Auth.
- Sessão persistente e logout.
- Dashboard com contagens consultadas no banco.
- Módulo funcional de matérias-primas: cadastro, busca, custo unitário calculado a partir de preço/quantidade do pacote e movimentações de entrada, ajuste, devolução e consumo.
- Layout responsivo, navegação lateral e manifesto PWA para instalação quando servido em HTTPS.

## Módulos que ainda precisam ser integrados
Produtos, estoque de produtos acabados, produção, compras, vendas, clientes, fornecedores, consignação, financeiro, relatórios e configurações já aparecem na navegação, mas suas telas operacionais ainda precisam ser desenvolvidas e conectadas aos campos exatos das tabelas existentes.

**Importante:** a existência das tabelas e funções no Supabase não significa que todos os módulos do aplicativo já estejam prontos. A automação de consumo de matérias-primas também precisa ser testada com registros de teste antes de uso real.

## Segurança
- A aplicação usa apenas a chave pública `publishable/anon` no navegador.
- O acesso aos dados depende das políticas RLS do banco e da sessão autenticada.
- Não desative RLS para fazer a aplicação funcionar.

Atualização de publicação do B&L Studio.
