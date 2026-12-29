import { SUPABASE_KEY, SUPABASE_URL } from './config.js';

export const $ = (id) => document.getElementById(id);
export const slug = new URLSearchParams(location.search).get('b');
export const TEMAS = {
  natal: { letras: 'NATAL', cor: '#0b2c25' },
  anonovo: { letras: 'FELIZ', cor: '#070b24' },
  padrao: { letras: 'BINGO', cor: '#273449' },
};

export async function rpc(fn, args = {}) {
  let r;
  try {
    r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', ...(SUPABASE_KEY.startsWith('eyJ') && { Authorization: `Bearer ${SUPABASE_KEY}` }) },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(8000), // sem isso, um envio preso travava todos os seguintes
    });
  } catch {
    throw new Error('Sem conexão. Confira a internet e tente de novo.');
  }
  const dados = await r.json().catch(() => null);
  if (r.ok) return dados;
  const nossa = dados?.code === 'P0001' || dados?.code === '28P01';
  throw Object.assign(new Error(nossa ? dados.message : 'Algo falhou no servidor. Tente de novo.'), { code: dados?.code });
}

export function vestir(tema, nome, logo) {
  const t = TEMAS[tema] ?? TEMAS.padrao;
  document.documentElement.dataset.tema = tema;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t.cor);
  if (nome) document.title = nome;
  // Com logo enviada mostra a imagem; sem ela, o nome vira a marca.
  for (const el of document.querySelectorAll('.marca')) {
    el.replaceChildren(logo ? Object.assign(new Image(), { src: logo, alt: nome }) : Object.assign(document.createElement('strong'), { textContent: nome }));
  }
  return t;
}

// Reduz a imagem no próprio aparelho antes de enviar.
export async function reduzirImagem(arquivo) {
  const img = await createImageBitmap(arquivo).catch(() => { throw new Error('Não consegui abrir essa imagem.'); });
  for (const lado of [640, 480, 360, 240]) {
    const k = Math.min(1, lado / Math.max(img.width, img.height));
    const tela = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
    tela.getContext('2d').drawImage(img, 0, 0, tela.width, tela.height);
    const url = tela.toDataURL('image/webp', 0.85); // Safari devolve PNG, que também serve
    if (url.length <= 300000) return url;
  }
  throw new Error('Imagem pesada demais. Tente outra.');
}

export async function copiar(botao, link) {
  const antes = botao.textContent;
  try {
    await navigator.clipboard.writeText(link);
    botao.textContent = 'Copiado!';
    setTimeout(() => (botao.textContent = antes), 2000);
  } catch { prompt('Copie o link:', link); }
}
export const linkJogo = (s) => new URL(`./?b=${s}`, location.href).href;
export const linkPainel = (s) => new URL(`admin.html?b=${s}`, location.href).href;
