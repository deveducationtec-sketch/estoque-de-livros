# Controle de Estoque e Entrega de Livros Didáticos

Sistema web simples para cadastrar livros didáticos, manter o cadastro de alunos
e registrar entregas com geração de protocolo e assinatura digital (Signature Pad).

**Stack:** Node.js + Express (backend) · HTML + Tailwind CSS (frontend, sem build) · Supabase/PostgreSQL (banco de dados)

## Estrutura do projeto

```
.
├── server.js          # Backend Express + integração com Supabase
├── package.json
├── .env.example        # modelo das variáveis de ambiente
├── schema.sql          # script para criar as tabelas e a função no Supabase
└── public/
    └── index.html       # frontend (Tailwind + Signature Pad), servido pelo próprio Express
```

## 1. Configurar o banco de dados no Supabase

1. Crie um projeto em [supabase.com](https://supabase.com).
2. Abra o **SQL Editor** do projeto e execute todo o conteúdo do arquivo `schema.sql`.
   Isso cria as tabelas `livros`, `alunos`, `entregas`, `entrega_itens` e a função
   `criar_entrega`, responsável por gerar o protocolo, validar o estoque e
   gravar tudo de forma atômica (em uma única transação).
3. Em **Project Settings > API**, copie a **Project URL** e a **service_role key**.
   > A service_role key tem permissão total e deve ficar **só no backend**
   > (arquivo `.env`), nunca no frontend.

## 2. Configurar o backend

```bash
npm install
cp .env.example .env
```

Edite o `.env` com a URL e a service_role key copiadas no passo anterior:

```
SUPABASE_URL=https://seu-projeto.supabase.co
SUPABASE_SERVICE_ROLE_KEY=sua-service-role-key
PORT=3000
```

Inicie o servidor:

```bash
npm start
```

Acesse **http://localhost:3000** — o próprio Express já serve o `public/index.html`,
então não é preciso configurar nada além disso para testar.

## Como o sistema funciona

- **Livros**: cadastro com título, autor, editora, disciplina, série/ano, ISBN e
  quantidade em estoque. Permite editar e excluir.
- **Alunos**: cadastro com nome, matrícula, turma e série/ano.
- **Registrar entrega**: escolha o aluno, adicione um ou mais livros (com
  validação de estoque disponível), informe o responsável pela entrega e
  colete a assinatura digital na tela (biblioteca `signature_pad`). Ao
  confirmar, o backend chama a função `criar_entrega` no Postgres, que:
  - valida se há estoque suficiente de cada livro;
  - gera um número de protocolo no formato `PROT-AAAAMMDD-XXXX`;
  - grava a entrega, os itens e a assinatura;
  - abate a quantidade entregue do estoque — tudo em uma única transação
    (se algo falhar, nada é gravado).
- **Histórico de entregas**: lista todas as entregas e permite reabrir/imprimir
  o protocolo (com a assinatura) a qualquer momento, em formato de recibo com
  via da escola e via do responsável.

## Possíveis evoluções

- Autenticação de usuários (ex.: Supabase Auth) para controlar quem pode
  cadastrar/registrar entregas.
- Guardar a assinatura no Supabase Storage em vez de base64 na tabela, caso o
  volume de entregas seja muito grande.
- Geração de protocolo em PDF para download direto (ex.: com `pdf-lib` no backend).
