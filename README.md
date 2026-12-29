# Bingo da família

Bingo no celular para festas: cada bingo tem nome, tema (Natal, Ano Novo ou padrão), logo, link de convite e painel com senha.
Site no GitHub Pages (`docs/`), dados e regras no Supabase (`supabase.sql`).

## Usar
1. Abra `criar.html`, informe o código de convite, o nome, o tema, a logo (opcional) e uma senha.
2. Mande o **link da família** e guarde o **link do painel**.
3. No painel, sorteie por fora e toque em cada pedra que sair. **Personalizar** muda nome, tema e logo.

## Instalar do zero
1. Crie um projeto grátis no [Supabase](https://supabase.com), região South America (São Paulo).
2. Em **SQL Editor**, cole o conteúdo de `supabase.sql` e clique em **Run**. Anote o código de convite que aparece.
3. Coloque o endereço do projeto e a chave **publishable** (ou anon) em `docs/config.js`. Nunca a `secret`/`service_role`.

## Manutenção
Trocar a senha de um bingo (o código é o que vem depois de `?b=` no link), no SQL Editor:

    update bingos set senha_hash = extensions.crypt('nova-senha', extensions.gen_salt('bf', 8)) where slug = 'codigo';

Apagar um bingo: `delete from bingos where slug = 'codigo';`

O GitHub desliga a visita diária após 60 dias sem mudanças no repositório: reative em **Actions**.

## Testar no computador
`npm install`, `npm test` e `npm run dev` (convite `TESTE123`, dados só na memória).
