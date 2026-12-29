// Um Postgres de verdade na memória com o supabase.sql, para testar sem internet.
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFile } from 'node:fs/promises';

export async function criarBanco() {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec('create role anon; create role authenticated; grant usage on schema public to anon;');
  await db.exec(await readFile(new URL('supabase.sql', import.meta.url), 'utf8'));
  await db.exec('set role anon'); // tudo daqui em diante com as mesmas permissões do navegador
  // Argumentos pelo nome, como o Supabase faz. Os nomes vêm só do nosso código.
  const rpc = async (fn, args = {}) => {
    const nomes = Object.keys(args);
    if (![fn, ...nomes].every((n) => /^[a-z_]+$/.test(n))) throw new Error('nome inválido');
    const r = await db.query(`select ${fn}(${nomes.map((n, i) => `${n} => $${i + 1}`).join(', ')}) as r`, Object.values(args));
    return r.rows[0].r;
  };
  return { db, rpc };
}
