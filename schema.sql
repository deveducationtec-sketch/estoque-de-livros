-- ============================================================
-- Sistema de Controle de Estoque e Entrega de Livros Didáticos
-- Execute este script no SQL Editor do seu projeto Supabase
-- ============================================================

create extension if not exists "pgcrypto";

-- ----------------------------
-- Tabela: livros
-- ----------------------------
create table if not exists livros (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  autor text,
  editora text,
  disciplina text,
  serie_ano text,
  isbn text,
  quantidade_estoque integer not null default 0 check (quantidade_estoque >= 0),
  created_at timestamptz not null default now()
);

-- ----------------------------
-- Tabela: alunos
-- ----------------------------
create table if not exists alunos (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  matricula text unique,
  turma text,
  serie_ano text,
  created_at timestamptz not null default now()
);

-- ----------------------------
-- Tabela: entregas (o "protocolo")
-- ----------------------------
create table if not exists entregas (
  id uuid primary key default gen_random_uuid(),
  protocolo text unique not null,
  aluno_id uuid not null references alunos(id) on delete restrict,
  responsavel_entrega text not null,
  assinatura text not null, -- imagem da assinatura em base64 (data URL PNG)
  data_entrega timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- ----------------------------
-- Tabela: entrega_itens (livros que compõem cada entrega)
-- ----------------------------
create table if not exists entrega_itens (
  id uuid primary key default gen_random_uuid(),
  entrega_id uuid not null references entregas(id) on delete cascade,
  livro_id uuid not null references livros(id) on delete restrict,
  quantidade integer not null check (quantidade > 0)
);

create index if not exists idx_entrega_itens_entrega on entrega_itens(entrega_id);
create index if not exists idx_entregas_aluno on entregas(aluno_id);

-- ============================================================
-- Função: criar_entrega
-- Registra uma entrega de forma atômica: valida estoque, gera o
-- número de protocolo, grava a entrega + itens e abate o estoque.
-- Se qualquer item falhar, toda a operação é desfeita (rollback).
-- ============================================================
create or replace function criar_entrega(
  p_aluno_id uuid,
  p_responsavel text,
  p_assinatura text,
  p_itens jsonb -- formato: [{"livro_id": "uuid", "quantidade": 2}, ...]
) returns table(protocolo text, entrega_id uuid) as $$
declare
  v_protocolo text;
  v_entrega_id uuid;
  v_item jsonb;
  v_estoque int;
  v_titulo text;
begin
  if p_itens is null or jsonb_array_length(p_itens) = 0 then
    raise exception 'A entrega precisa ter ao menos um livro';
  end if;

  -- valida estoque de cada item antes de gravar qualquer coisa
  for v_item in select * from jsonb_array_elements(p_itens) loop
    select quantidade_estoque, titulo into v_estoque, v_titulo
      from livros where id = (v_item->>'livro_id')::uuid;

    if v_estoque is null then
      raise exception 'Livro % não encontrado', v_item->>'livro_id';
    end if;

    if v_estoque < (v_item->>'quantidade')::int then
      raise exception 'Estoque insuficiente para "%": disponível %, solicitado %',
        v_titulo, v_estoque, (v_item->>'quantidade')::int;
    end if;
  end loop;

  v_protocolo := 'PROT-' || to_char(now(), 'YYYYMMDD') || '-' ||
                 lpad(floor(random() * 10000)::text, 4, '0');

  insert into entregas (protocolo, aluno_id, responsavel_entrega, assinatura)
  values (v_protocolo, p_aluno_id, p_responsavel, p_assinatura)
  returning id into v_entrega_id;

  for v_item in select * from jsonb_array_elements(p_itens) loop
    insert into entrega_itens (entrega_id, livro_id, quantidade)
    values (v_entrega_id, (v_item->>'livro_id')::uuid, (v_item->>'quantidade')::int);

    update livros set quantidade_estoque = quantidade_estoque - (v_item->>'quantidade')::int
      where id = (v_item->>'livro_id')::uuid;
  end loop;

  return query select v_protocolo, v_entrega_id;
end;
$$ language plpgsql;

-- ============================================================
-- (Opcional) Dados de exemplo para testar rapidamente
-- ============================================================
-- insert into livros (titulo, autor, editora, disciplina, serie_ano, quantidade_estoque)
-- values ('Matemática em Construção', 'Ana Souza', 'Editora Saber', 'Matemática', '6º ano', 40);
--
-- insert into alunos (nome, matricula, turma, serie_ano)
-- values ('João Pedro Silva', '2026-0001', '6A', '6º ano');
