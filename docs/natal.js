// Chuva de confete: roda uma vez, no próprio aparelho, e some sozinha.
function festa() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const caixa = document.createElement('div');
  caixa.className = 'festa';
  caixa.setAttribute('aria-hidden', 'true');
  const quedas = Array.from({ length: 60 }, (_, i) => {
    const p = document.createElement('i');
    p.className = ['baga', 'estrela', 'fita', 'folha'][i % 4];
    p.style.left = `${Math.random() * 100}%`;
    caixa.append(p);
    const giro = (Math.random() - 0.5) * 1400;
    const desvio = (Math.random() - 0.5) * 160;
    return p.animate(
      [{ transform: 'translate(0, -40px)' }, { transform: `translate(${desvio}px, 105vh) rotate(${giro}deg)` }],
      { duration: 2400 + Math.random() * 2200, delay: Math.random() * 1200, easing: 'cubic-bezier(.3, .1, .7, 1)', fill: 'both' },
    ).finished;
  });
  document.body.append(caixa);
  Promise.allSettled(quedas).then(() => caixa.remove());
}
