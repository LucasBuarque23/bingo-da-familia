// Servidor local: o site de docs/ com um Supabase de mentira em cima do banco.js. npm run dev
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { criarBanco } from './banco.js';

const { db, rpc } = await criarBanco();
await db.exec(`reset role; update config set convite = 'TESTE123'; set role anon`);
const tipos = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', webp: 'image/webp' };
const porta = process.env.PORT ?? 3000;

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  const enviar = (status, tipo, corpo) => res.writeHead(status, { 'Content-Type': tipo }).end(corpo);
  if (pathname.startsWith('/rest/v1/rpc/')) {
    const partes = [];
    for await (const p of req) partes.push(p);
    try {
      const r = await rpc(pathname.slice(13), JSON.parse(Buffer.concat(partes)));
      return enviar(200, 'application/json', JSON.stringify(r));
    } catch (e) {
      return enviar(400, 'application/json', JSON.stringify({ code: e.code, message: e.message }));
    }
  }
  if (pathname === '/config.js') return enviar(200, tipos.js, `export const SUPABASE_URL = ''; export const SUPABASE_KEY = 'local';`);
  const arquivo = pathname === '/' ? 'index.html' : pathname.slice(1);
  if (!/^[\w-]+\.(html|js|css|webp)$/.test(arquivo)) return enviar(404, 'text/plain', '');
  const dados = await readFile(new URL(`docs/${arquivo}`, import.meta.url)).catch(() => null);
  return dados ? enviar(200, tipos[arquivo.split('.').pop()], dados) : enviar(404, 'text/plain', '');
}).listen(porta, () => console.log(`http://localhost:${porta}  (convite: TESTE123)`));
