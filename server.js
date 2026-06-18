// ============================================================
// server.js
// Backend Express para o sistema de controle de estoque e
// entrega de livros didáticos. Persistência via Supabase (Postgres).
// ============================================================

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const app = express();
const PORT = process.env.PORT || 3000;

// ----------------------------------------------------------
// Configuração do Supabase
// ----------------------------------------------------------
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error(
    '[ERRO] Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no arquivo .env (veja .env.example).'
  );
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

// ----------------------------------------------------------
// Middlewares
// ----------------------------------------------------------
app.use(cors());
// limite maior por causa da imagem da assinatura em base64
app.use(express.json({ limit: '5mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Helper para padronizar respostas de erro
function handleError(res, error, status = 400) {
  console.error(error);
  return res.status(status).json({ erro: error.message || 'Erro inesperado' });
}

// ============================================================
// LIVROS
// ============================================================

// Lista todos os livros
app.get('/api/livros', async (req, res) => {
  const { data, error } = await supabase
    .from('livros')
    .select('*')
    .order('titulo', { ascending: true });

  if (error) return handleError(res, error, 500);
  res.json(data);
});

// Cadastra um novo livro
app.post('/api/livros', async (req, res) => {
  const { titulo, autor, editora, disciplina, serie_ano, isbn, quantidade_estoque } = req.body;

  if (!titulo || titulo.trim() === '') {
    return res.status(400).json({ erro: 'O título do livro é obrigatório' });
  }

  const { data, error } = await supabase
    .from('livros')
    .insert([{
      titulo,
      autor: autor || null,
      editora: editora || null,
      disciplina: disciplina || null,
      serie_ano: serie_ano || null,
      isbn: isbn || null,
      quantidade_estoque: Number(quantidade_estoque) || 0,
    }])
    .select()
    .single();

  if (error) return handleError(res, error);
  res.status(201).json(data);
});

// Atualiza um livro existente
app.put('/api/livros/:id', async (req, res) => {
  const { id } = req.params;
  const { titulo, autor, editora, disciplina, serie_ano, isbn, quantidade_estoque } = req.body;

  const { data, error } = await supabase
    .from('livros')
    .update({
      titulo,
      autor: autor || null,
      editora: editora || null,
      disciplina: disciplina || null,
      serie_ano: serie_ano || null,
      isbn: isbn || null,
      quantidade_estoque: Number(quantidade_estoque) || 0,
    })
    .eq('id', id)
    .select()
    .single();

  if (error) return handleError(res, error);
  res.json(data);
});

// Remove um livro
app.delete('/api/livros/:id', async (req, res) => {
  const { id } = req.params;
  const { error } = await supabase.from('livros').delete().eq('id', id);
  if (error) return handleError(res, error);
  res.status(204).send();
});

// ============================================================
// ALUNOS
// ============================================================

// Lista todos os alunos
app.get('/api/alunos', async (req, res) => {
  const { data, error } = await supabase
    .from('alunos')
    .select('*')
    .order('nome', { ascending: true });

  if (error) return handleError(res, error, 500);
  res.json(data);
});

// Cadastra um novo aluno
app.post('/api/alunos', async (req, res) => {
  const { nome, matricula, turma, serie_ano } = req.body;

  if (!nome || nome.trim() === '') {
    return res.status(400).json({ erro: 'O nome do aluno é obrigatório' });
  }

  const { data, error } = await supabase
    .from('alunos')
    .insert([{
      nome,
      matricula: matricula || null,
      turma: turma || null,
      serie_ano: serie_ano || null,
    }])
    .select()
    .single();

  if (error) return handleError(res, error);
  res.status(201).json(data);
});

// Atualiza um aluno existente
app.put('/api/alunos/:id', async (req, res) => {
  const { id } = req.params;
  const { nome, matricula, turma, serie_ano } = req.body;

  const { data, error } = await supabase
    .from('alunos')
    .update({
      nome,
      matricula: matricula || null,
      turma: turma || null,
      serie_ano: serie_ano || null,
    })
    .eq('id', id)
    .select()
    .single();

  if (error) return handleError(res, error);
  res.json(data);
});

// Remove um aluno
app.delete('/api/alunos/:id', async (req, res) => {
  const { id } = req.params;
  const { error } = await supabase.from('alunos').delete().eq('id', id);
  if (error) return handleError(res, error);
  res.status(204).send();
});

// ============================================================
// ENTREGAS (registro de entrega + protocolo + assinatura)
// ============================================================

// Seleção usada para trazer aluno e os livros de cada entrega já "achatados"
const SELECT_ENTREGA_COMPLETA = `
  id,
  protocolo,
  responsavel_entrega,
  assinatura,
  data_entrega,
  alunos ( id, nome, matricula, turma, serie_ano ),
  entrega_itens ( id, quantidade, livros ( id, titulo, autor, disciplina ) )
`;

// Lista o histórico de entregas (mais recentes primeiro)
app.get('/api/entregas', async (req, res) => {
  const { data, error } = await supabase
    .from('entregas')
    .select(SELECT_ENTREGA_COMPLETA)
    .order('data_entrega', { ascending: false });

  if (error) return handleError(res, error, 500);
  res.json(data);
});

// Busca uma entrega específica (ex.: para reimprimir o protocolo)
app.get('/api/entregas/:id', async (req, res) => {
  const { id } = req.params;
  const { data, error } = await supabase
    .from('entregas')
    .select(SELECT_ENTREGA_COMPLETA)
    .eq('id', id)
    .single();

  if (error) return handleError(res, error, 404);
  res.json(data);
});

// Registra uma nova entrega: valida estoque, grava assinatura,
// gera o número de protocolo e abate o estoque — tudo de forma
// atômica dentro da função SQL "criar_entrega" (veja schema.sql).
app.post('/api/entregas', async (req, res) => {
  const { aluno_id, responsavel_entrega, assinatura, itens } = req.body;

  if (!aluno_id) {
    return res.status(400).json({ erro: 'Selecione o aluno que está recebendo os livros' });
  }
  if (!responsavel_entrega || responsavel_entrega.trim() === '') {
    return res.status(400).json({ erro: 'Informe o responsável pela entrega' });
  }
  if (!assinatura) {
    return res.status(400).json({ erro: 'A assinatura digital é obrigatória' });
  }
  if (!Array.isArray(itens) || itens.length === 0) {
    return res.status(400).json({ erro: 'Adicione ao menos um livro à entrega' });
  }

  const { data, error } = await supabase.rpc('criar_entrega', {
    p_aluno_id: aluno_id,
    p_responsavel: responsavel_entrega,
    p_assinatura: assinatura,
    p_itens: itens, // [{ livro_id, quantidade }]
  });

  if (error) return handleError(res, error);

  const resultado = Array.isArray(data) ? data[0] : data;

  // Busca o registro completo já formatado para devolver ao frontend
  const { data: entregaCompleta, error: erroBusca } = await supabase
    .from('entregas')
    .select(SELECT_ENTREGA_COMPLETA)
    .eq('id', resultado.entrega_id)
    .single();

  if (erroBusca) return handleError(res, erroBusca, 500);

  res.status(201).json(entregaCompleta);
});

// ----------------------------------------------------------
// Inicialização
// ----------------------------------------------------------
// Altere o final do seu server.js para escutar em todas as placas locais
app.listen(PORT, '0.0.0.0', () => {
  console.log(`[SUCESSO] Servidor interno rodando em http://localhost:${PORT}`);
  console.log(`[REDE] Acesse pelo tablet usando http://192.168.1.134:${PORT}`);
});
