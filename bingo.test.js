import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { criarBanco } from './banco.js';
import { alertas, analisar, situacao, sortear } from './docs/ranking.js';
import { TEMAS, corLegivel } from './docs/temas.js';

let db, rpc, convite;
const id = (i) => `jogador-de-teste-${i}`;
const novo = (nome = 'Família', senha = 'segredo1', tema = 'natal') => rpc('criar_bingo', { p_convite: convite, p_nome: nome, p_tema: tema, p_senha: senha });
const entrar = (s, i, nome = `P${i}`) => rpc('entrar', { p_slug: s, p_id: id(i), p_nome: nome });
const com = (s, senha = 'segredo1') => ({ p_slug: s, p_senha: senha });

before(async () => {
  ({ db, rpc } = await criarBanco());
  await db.exec('reset role');
  convite = (await db.query('select convite from config')).rows[0].convite;
  await db.exec('set role anon');
});

test('o navegador não lê tabelas nem chama funções internas', async () => {
  for (const sql of ['select * from bingos', 'select * from jogadores', 'select * from config', "delete from bingos", "select _painel('x')", "select _dono('x','y')"])
    await assert.rejects(db.query(sql), /permission denied/, sql);
});

test('criar exige convite, senha, tema e imagem válidos', async () => {
  const base = { p_convite: convite, p_nome: 'A', p_tema: 'natal', p_senha: 'segredo1' };
  await assert.rejects(rpc('criar_bingo', { ...base, p_convite: 'ERRADO' }), /convite/);
  await assert.rejects(rpc('criar_bingo', { ...base, p_senha: '123' }), /6 caracteres/);
  await assert.rejects(rpc('criar_bingo', { ...base, p_tema: 'inexistente' }), /tema/);
  await assert.rejects(rpc('criar_bingo', { ...base, p_nome: '  ' }), /nome/);
  await assert.rejects(rpc('criar_bingo', { ...base, p_logo: 'data:image/svg+xml;base64,AAAA' }), /imagem/);
  await assert.rejects(rpc('criar_bingo', { ...base, p_logo: 'javascript:alert(1)' }), /imagem/);
  const s = await rpc('criar_bingo', { ...base, p_convite: ` ${convite.toLowerCase()} `, p_logo: 'data:image/png;base64,AAAA' });
  assert.equal((await rpc('ver_bingo', { p_slug: s })).logo, 'data:image/png;base64,AAAA');
});

test('cartelas válidas, fixas por pessoa e diferentes entre si', async () => {
  const s = await novo();
  const cartelas = [];
  for (let i = 0; i < 40; i++) cartelas.push((await entrar(s, i)).cartela);
  assert.equal(new Set(cartelas.map(String)).size, 40);
  for (const c of cartelas) {
    assert.equal(c[12], 0);
    assert.equal(new Set(c).size, 25);
    c.forEach((n, i) => n && assert.ok(n > (i % 5) * 18 && n <= (i % 5) * 18 + 18, `${n} fora da coluna`));
  }
  assert.deepEqual((await entrar(s, 3, 'Outro nome')).cartela, cartelas[3]);
  assert.equal((await entrar(s, 3)).nome, 'P3');
  await assert.rejects(entrar(s, 99, ' '), /nome/);
  await assert.rejects(rpc('entrar', { p_slug: s, p_id: 'x', p_nome: 'A' }), /Atualize/);
  await assert.rejects(entrar('naoexiste', 1), /não existe/);
});

test('senha protege o painel e um bingo não mexe no outro', async () => {
  const a = await novo('A', 'senha-do-a'), b = await novo('B', 'senha-do-b');
  await entrar(a, 1); await entrar(b, 1);
  for (const fn of ['painel', 'registrar', 'desfazer', 'nova_rodada', 'editar']) {
    const extra = { registrar: { p_pedra: 1 }, desfazer: { p_pedra: 1 }, nova_rodada: { p_rodada: 1 }, editar: { p_nome: 'z', p_tema: 'natal' } }[fn];
    await assert.rejects(rpc(fn, { ...com(a, 'senha-do-b'), ...extra }), /Senha incorreta/, fn);
  }
  await rpc('registrar', { ...com(a, 'senha-do-a'), p_pedra: 7 });
  assert.deepEqual((await rpc('painel', com(b, 'senha-do-b'))).pedras, []);
});

test('pedras, desfazer, nova rodada e marcações', async () => {
  const s = await novo();
  await entrar(s, 1);
  await rpc('registrar', { ...com(s), p_pedra: 5 });
  await assert.rejects(rpc('registrar', { ...com(s), p_pedra: 5 }), /já foi/);
  await assert.rejects(rpc('registrar', { ...com(s), p_pedra: 91 }), /não faz parte/);
  await rpc('registrar', { ...com(s), p_pedra: 6 });
  await assert.rejects(rpc('desfazer', { ...com(s), p_pedra: 5 }), /última/);
  assert.deepEqual((await rpc('desfazer', { ...com(s), p_pedra: 6 })).pedras, [5]);

  const marcar = (rodada, marcas) => rpc('marcar', { p_slug: s, p_id: id(1), p_rodada: rodada, p_marcas: marcas });
  assert.equal(await marcar(1, [5, 9]), true);
  assert.deepEqual((await rpc('painel', com(s))).jogadores[0].marcas, [5, 9]);
  await assert.rejects(marcar(1, [99]), /inválidas/);
  assert.equal((await rpc('nova_rodada', { ...com(s), p_rodada: 1 })).jogadores.length, 0);
  await assert.rejects(rpc('nova_rodada', { ...com(s), p_rodada: 1 }), /já foi/);
  assert.equal(await marcar(1, [5]), false, 'rodada velha não é confirmada');
  assert.deepEqual(await rpc('pulso', { p_slug: s, p_id: id(1) }), { rodada: 2, versao: 1 });
});

test('personalizar: muda nome e tema, mantém ou tira a logo', async () => {
  const s = await novo();
  const editar = (extra) => rpc('editar', { ...com(s), p_nome: 'Ano Novo', p_tema: 'anonovo', ...extra });
  await editar({ p_logo: 'data:image/webp;base64,AAAA' });
  await editar({ p_logo: null });
  let v = await rpc('ver_bingo', { p_slug: s });
  assert.deepEqual([v.nome, v.tema, v.logo, v.versao], ['Ano Novo', 'anonovo', 'data:image/webp;base64,AAAA', 3]);
  await editar({ p_logo: '' });
  assert.equal((await rpc('ver_bingo', { p_slug: s })).logo, null);
});

test('ranking: moscou, sem sinal, bingo e perdeu por uma', () => {
  const cartela = (ini) => Array.from({ length: 25 }, (_, i) => (i === 12 ? 0 : ini + (i > 12 ? i - 1 : i)));
  const j = (nome, ini, extra) => ({ id: nome, nome, numero: ini, cartela: cartela(ini), marcas: null, parado: 0, ...extra });
  const pedras = Array.from({ length: 23 }, (_, i) => i + 2); // 2..24
  const ver = (sala, p = pedras) => Object.fromEntries(analisar({ pedras: p, jogadores: sala }).map((x) => [x.nome, x]));
  const marcas = cartela(1).filter((n) => n >= 2 && n !== 5);
  assert.deepEqual(alertas(ver([j('a', 1, { marcas })]).a), ['Moscou: não marcou 5']);
  const semSinal = ver([j('a', 1, { marcas, parado: 200 })]).a;
  assert.deepEqual(alertas(semSinal), ['Celular sem sinal há 3 min: confira a cartela com a pessoa']);
  const r = ver([j('a', 1), j('b', 2)], [...pedras, 1]);
  assert.equal(situacao(r.a), 'BINGO na 24ª');
  assert.equal(situacao(r.b), 'Perdeu por uma: a 25');
});

test('bingo só vale com a cartela inteira sorteada', async () => {
  const s = await novo();
  const nums = (await entrar(s, 1)).cartela.filter(Boolean);
  const bateu = () => rpc('bateu', { p_slug: s, p_id: id(1) });
  for (const n of nums.slice(1)) await rpc('registrar', { ...com(s), p_pedra: n });
  assert.equal(await bateu(), false);
  await rpc('registrar', { ...com(s), p_pedra: nums[0] });
  assert.equal(await bateu(), true);
  assert.equal(await rpc('bateu', { p_slug: s, p_id: id(2) }), false);
});

test('o sorteio não repete pedra, acaba nas 90 e não favorece nenhuma', () => {
  const sairam = [];
  for (let n; (n = sortear(sairam)); ) { assert.ok(n >= 1 && n <= 90 && !sairam.includes(n)); sairam.push(n); }
  assert.equal(sairam.length, 90);
  const vezes = Array(91).fill(0);
  for (let i = 0; i < 90000; i++) vezes[sortear([])]++;
  // Esperado 1000 por pedra, desvio ~31: a folga de 200 só estoura se o sorteio for tendencioso.
  for (let n = 1; n <= 90; n++) assert.ok(Math.abs(vezes[n] - 1000) < 200, `pedra ${n}: ${vezes[n]}`);
});

test('todo tema é aceito pelo banco; cor e símbolo são guardados, conferidos e removíveis', async () => {
  for (const [tema, t] of Object.entries(TEMAS)) {
    assert.equal([...t.letras].length, 5, tema);
    await novo('T', 'segredo1', tema);
  }
  const base = { p_convite: convite, p_nome: 'A', p_tema: 'junina', p_senha: 'segredo1' };
  await assert.rejects(rpc('criar_bingo', { ...base, p_cor: 'red;}' }), /cor/);
  await assert.rejects(rpc('criar_bingo', { ...base, p_centro: '<b>' }), /símbolo/);
  await assert.rejects(rpc('criar_bingo', { ...base, p_centro: 'texto comprido' }), /símbolo/);
  const s = await rpc('criar_bingo', { ...base, p_cor: '#123abc', p_centro: '👨‍👩‍👧‍👦' });
  const ver = () => rpc('ver_bingo', { p_slug: s });
  assert.deepEqual([(await ver()).cor, (await ver()).centro], ['#123abc', '👨‍👩‍👧‍👦']);
  await rpc('editar', { ...com(s), p_nome: 'A', p_tema: 'natal' }); // página antiga, sem os campos novos
  assert.equal((await ver()).cor, '#123abc');
  await rpc('editar', { ...com(s), p_nome: 'A', p_tema: 'natal', p_cor: '', p_centro: '' });
  assert.deepEqual([(await ver()).cor, (await ver()).centro], [null, null]);
});

test('cor clara é escurecida até o texto branco ser legível', () => {
  assert.equal(corLegivel('#1f2a6b'), '#1f2a6b');
  for (const clara of ['#ffffff', '#ffff00', '#7fffd4']) assert.notEqual(corLegivel(clara), clara);
});

test('o SQL pode rodar de novo por cima de um banco com dados', async () => {
  const s = await novo('Antigo');
  await db.exec('reset role');
  await db.exec(await readFile(new URL('supabase.sql', import.meta.url), 'utf8'));
  await db.exec('set role anon');
  assert.equal((await rpc('ver_bingo', { p_slug: s })).nome, 'Antigo');
});
