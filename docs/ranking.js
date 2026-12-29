// Acompanhamento do painel: junta o sorteio oficial com o que cada pessoa marcou no celular.
// Quanto falta para cada um e em que pedra fechou, na ordem do ranking.
export function classificar(pedras, jogadores) {
  return jogadores
    .map((j) => {
      const numeros = j.cartela.filter(Boolean);
      const faltam = numeros.filter((n) => !pedras.includes(n)).length;
      return { ...j, faltam, bingoNa: faltam ? null : Math.max(...numeros.map((n) => pedras.indexOf(n) + 1)) };
    })
    .sort((a, b) => a.faltam - b.faltam || a.bingoNa - b.bingoNa || a.numero - b.numero);
}

export function analisar({ pedras, jogadores: sala }) {
  const jogadores = classificar(pedras, sala);
  const ultima = pedras.at(-1);
  const temBingo = jogadores.some((j) => j.faltam === 0);
  let posicao = 0;
  let anterior = '';
  return jogadores.map((j, i) => {
    // Empate divide a mesma posição (1º, 1º, 3º).
    const placar = `${j.faltam}/${j.bingoNa}`;
    if (placar !== anterior) posicao = i + 1;
    anterior = placar;

    const numeros = j.cartela.filter(Boolean);
    const minhas = j.marcas; // null: o celular ainda não avisou
    return {
      ...j,
      posicao,
      precisa: numeros.filter((n) => !pedras.includes(n)),
      acertouUltima: numeros.includes(ultima),
      // A última pedra acabou de sair: a pessoa ainda está procurando.
      esqueceu: minhas && !(j.parado > 90) ? numeros.filter((n) => n !== ultima && pedras.includes(n) && !minhas.includes(n)) : [],
      marcouErrado: minhas ? minhas.filter((n) => !pedras.includes(n)) : [],
      perdeuPorUma: temBingo && j.faltam === 1,
      pedrasDesdeBingo: j.faltam === 0 ? pedras.length - j.bingoNa : 0,
      semSinal: j.parado > 90 ? Math.floor(j.parado / 60) : 0,
    };
  });
}

const lista = new Intl.ListFormat('pt-BR');
export const juntar = (itens) => lista.format(itens.map(String));

export function situacao(j) {
  if (j.faltam === 0) return `BINGO na ${j.bingoNa}ª`;
  if (j.perdeuPorUma) return `Perdeu por uma: a ${j.precisa[0]}`;
  if (j.faltam === 1) return `Só falta a ${j.precisa[0]}`;
  if (j.faltam <= 3) return `Faltam ${juntar(j.precisa)}`;
  return `Faltam ${j.faltam}`;
}

export function alertas(j) {
  const saida = [];
  if (j.pedrasDesdeBingo) saida.push(`Fechou e já ${j.pedrasDesdeBingo === 1 ? 'passou 1 pedra' : `passaram ${j.pedrasDesdeBingo} pedras`}`);
  if (j.esqueceu.length) saida.push(`Moscou: não marcou ${juntar(j.esqueceu)}`);
  const errados = j.marcouErrado.length;
  if (errados) saida.push(errados > 5 ? `Marcou ${errados} números que não saíram` : `Marcou sem ter saído: ${juntar(j.marcouErrado)}`);
  if (j.semSinal) saida.push(`Celular sem sinal há ${j.semSinal} min: confira a cartela com a pessoa`);
  return saida;
}

// Sorteia uma das pedras que ainda não saíram, com a mesma chance para cada uma.
export function sortear(pedras) {
  const restam = Array.from({ length: 90 }, (_, i) => i + 1).filter((n) => !pedras.includes(n));
  if (!restam.length) return null;
  const a = new Uint32Array(1);
  // Descarta a sobra da divisão: sem isso, as primeiras pedras sairiam um pouco mais.
  const limite = 2 ** 32 - (2 ** 32 % restam.length);
  do crypto.getRandomValues(a); while (a[0] >= limite);
  return restam[a[0] % restam.length];
}
