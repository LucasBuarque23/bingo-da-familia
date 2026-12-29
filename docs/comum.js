import { SUPABASE_KEY, SUPABASE_URL } from './config.js';

export const $ = (id) => document.getElementById(id);
export const slug = new URLSearchParams(location.search).get('b');
import { TEMAS, corLegivel } from './temas.js';
export { TEMAS };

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

export function vestir({ tema, nome, logo, cor, centro }) {
  const t = TEMAS[tema] ?? TEMAS.padrao;
  const raiz = document.documentElement;
  // Os três temas originais têm CSS próprio; os demais usam o visual "festa" com as cores daqui.
  raiz.dataset.tema = t.cores ? 'festa' : tema;
  raiz.removeAttribute('style');
  const cores = { ...t.cores };
  if (cor) {
    const c = corLegivel(cor);
    Object.assign(cores, { vermelho: c, baga: `color-mix(in srgb, ${c} 75%, black)`, noite: `color-mix(in srgb, ${c} 32%, black)` });
  }
  for (const [chave, valor] of Object.entries(cores)) raiz.style.setProperty(`--${chave}`, valor);
  const simbolo = centro || t.centro;
  raiz.toggleAttribute('data-centro', !!simbolo);
  if (simbolo) raiz.style.setProperty('--centro', JSON.stringify(simbolo));
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', cor ? corLegivel(cor) : t.fundo);
  enfeitar(t.enfeite);
  if (nome) document.title = nome;
  // Com logo enviada mostra a imagem; sem ela, o nome vira a marca.
  for (const el of document.querySelectorAll('.marca')) {
    el.replaceChildren(logo ? Object.assign(new Image(), { src: logo, alt: nome }) : Object.assign(document.createElement('strong'), { textContent: nome }));
  }
  return t;
}

// Enfeites que caem ao fundo nos temas de datas comemorativas.
function enfeitar(simbolos) {
  const antigo = document.querySelector('.enfeites');
  if (antigo?.dataset.s === (simbolos ?? []).join('')) return;
  antigo?.remove();
  if (!simbolos) return;
  const caixa = Object.assign(document.createElement('div'), { className: 'enfeites', ariaHidden: 'true' });
  caixa.dataset.s = simbolos.join('');
  for (let i = 0; i < 14; i++) {
    const e = Object.assign(document.createElement('i'), { textContent: simbolos[i % simbolos.length] });
    e.style.cssText = `left:${(i * 37 + 5) % 100}%;top:${(i * 53) % 100}%;font-size:${18 + (i % 4) * 7}px;animation-delay:-${i * 1.7}s;animation-duration:${14 + (i % 5) * 3}s`;
    caixa.append(e);
  }
  document.body.prepend(caixa);
}

// Preenche os menus de tema e de símbolo, iguais na criação e no painel.
export function menus(tema, centro) {
  tema.replaceChildren(...Object.entries(TEMAS).map(([v, t]) => new Option(t.nome, v)));
  centro.replaceChildren(new Option('O do tema', ''), ...SIMBOLOS.map((s) => new Option(s, s)));
}
const SIMBOLOS = ['⭐', '❤️', '🎄', '🎅', '🥂', '🎆', '🎉', '🎂', '🎈', '🎁', '🔥', '🌽', '🎭', '🐰', '🥚', '🌷', '👔', '🪁', '🎃', '👻', '🍀', '⚽', '🌻', '🏖️', '👨‍👩‍👧‍👦'];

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
