// Banco local (PGlite) atende uma conexão por vez. Sem PG_MAX_CONEXOES no .env, a subida detecta o PGlite e usa 1
// conexão: consultas em paralelo não podem dar ECONNRESET ("Erro interno" nas telas).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

let pglite, socket, db;

before(async () => {
  pglite = new PGlite();
  socket = new PGLiteSocketServer({ db: pglite, port: 0, host: '127.0.0.1' });
  await socket.start();
  const porta = socket.server?.address?.().port ?? Number(socket.getServerConn().split(':').pop());
  process.env.DATABASE_URL = `postgres://postgres@127.0.0.1:${porta}/postgres?sslmode=disable`;
  delete process.env.PG_MAX_CONEXOES; // como vem do .env.example
  delete process.env.DB_PAPEL;
  db = await import('../src/db.js');
  db.abrirBanco();
});

after(async () => {
  await db?.fecharBanco();
  await socket?.stop();
  await pglite?.close();
});

test('sem PG_MAX_CONEXOES, o banco local passa a usar 1 conexão e aguenta consultas em paralelo', async () => {
  assert.equal(await db.ajustarConexoesDoBancoLocal(), true);
  const consultas = Array.from({ length: 12 }, (_, i) => db.banco().query('SELECT $1::int AS n', [i]));
  const resultados = await Promise.all(consultas);
  assert.deepEqual(resultados.map((r) => r.rows[0].n), Array.from({ length: 12 }, (_, i) => i));
});

test('com PG_MAX_CONEXOES no .env, o valor escolhido é respeitado', async () => {
  process.env.PG_MAX_CONEXOES = '1';
  try {
    assert.equal(await db.ajustarConexoesDoBancoLocal(), false);
  } finally {
    delete process.env.PG_MAX_CONEXOES;
  }
});

// O pool fecha a conexão parada há 30 s (idleTimeoutMillis) e descarta a que deu erro. No PGlite a sessão é uma só e
// continua viva: se a consulta tiver nome fixo, a conexão nova esbarra no "prepared statement ... already exists" e
// toda tela passa a dar "Erro interno" (o Rito parado meio minuto quebrava).
async function conexaoNovaNaoQuebra(sql, valor) {
  assert.equal((await db.query(sql, [valor])).rows[0].n, valor + 1);
  const c = await db.banco().connect();
  c.release(true); // igual ao pool fechando a conexão ociosa: a próxima consulta abre outra
  await new Promise((r) => setTimeout(r, 300)); // o servidor do PGlite solta a conexão antiga (na vida real, 30 s)
  assert.equal((await db.query(sql, [valor + 10])).rows[0].n, valor + 11);
}

test('banco local: conexão nova (ociosidade ou erro) não quebra as consultas com "already exists"', async () => {
  assert.equal(await db.ajustarConexoesDoBancoLocal(), true);
  await conexaoNovaNaoQuebra('SELECT $1::int + 1 AS n', 1);
});

test('banco local com PG_MAX_CONEXOES no .env também não quebra', async () => {
  process.env.PG_MAX_CONEXOES = '1';
  try {
    await db.ajustarConexoesDoBancoLocal();
    await conexaoNovaNaoQuebra('SELECT $1::int + 1 AS n /* com PG_MAX_CONEXOES */', 2);
  } finally {
    delete process.env.PG_MAX_CONEXOES;
  }
});
