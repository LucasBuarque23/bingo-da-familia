// Temas do bingo. Os três primeiros têm CSS próprio em estilo.css; os outros só precisam das cores.
const festa = (nome, letras, centro, enfeite, noite, vermelho, baga, verde, gelo, geloClaro) => ({
  nome, letras, centro, enfeite, fundo: noite,
  cores: { noite, vermelho, baga, verde, gelo, 'gelo-claro': geloClaro },
});

export const TEMAS = {
  natal: { nome: 'Natal', letras: 'NATAL', fundo: '#0b2c25' },
  anonovo: { nome: 'Ano Novo', letras: 'FELIZ', fundo: '#070b24' },
  padrao: { nome: 'Padrão (sem festa)', letras: 'BINGO', fundo: '#273449' },
  aniversario: festa('Aniversário', 'FESTA', '🎂', ['🎈', '🎉', '🎁'], '#2b1650', '#7a3ec8', '#5b2a9c', '#b8336a', '#d9c6f3', '#f4eefc'),
  carnaval: festa('Carnaval', 'FOLIA', '🎭', ['🎊', '🎭', '✨'], '#12123f', '#c2187a', '#8f0f59', '#0f7b6c', '#f3c4e0', '#fdeef7'),
  pascoa: festa('Páscoa', 'DOCES', '🐰', ['🥚', '🐰', '🌷'], '#3b2a4f', '#8a4fb0', '#683787', '#4d7c2f', '#dfcdee', '#f6f0fb'),
  maes: festa('Dia das Mães', 'MAMÃE', '🌷', ['🌷', '💗', '🌸'], '#4a1830', '#c23a6b', '#94254e', '#5d7a3a', '#f4c9d9', '#fdf0f5'),
  pais: festa('Dia dos Pais', 'PAPAI', '👔', ['👔', '⭐', '💙'], '#0f2238', '#1f5f99', '#154570', '#7a5a2e', '#c2d8ec', '#edf4fb'),
  criancas: festa('Dia das Crianças', 'PIPAS', '🪁', ['🪁', '🎈', '⚽'], '#0d3b66', '#d94f0b', '#a83c06', '#1d7a46', '#fbd3bb', '#fef1e9'),
  junina: festa('Festa Junina', 'MILHO', '🌽', ['🌽', '🔥', '🎏'], '#2a1a3e', '#c4461c', '#983412', '#2f7a3a', '#f6d58e', '#fdf3da'),
  halloween: festa('Halloween', 'SUSTO', '🎃', ['🦇', '🎃', '👻'], '#160b24', '#c25a00', '#944400', '#5a2d82', '#e5d0f0', '#f6effa'),
};

// Escurece a cor escolhida até o texto branco ficar legível em cima dela (contraste 4,5:1).
export function corLegivel(hex) {
  let rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const luz = ([r, g, b]) => [r, g, b].map((v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    .reduce((soma, v, i) => soma + v * [0.2126, 0.7152, 0.0722][i], 0);
  while (1.05 / (luz(rgb) + 0.05) < 4.5) rgb = rgb.map((v) => Math.floor(v * 0.92));
  return `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}
