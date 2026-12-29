-- Bingo da família. Cole tudo no SQL Editor do Supabase e clique em Run. Pode rodar de novo sem perder dados.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table if not exists bingos (
  slug text primary key,
  nome text not null,
  tema text not null,
  logo text,
  senha_hash text not null,
  rodada int not null default 1,
  pedras int[] not null default '{}',
  versao int not null default 1,
  criado_em timestamptz not null default now()
);
-- Personalização: cor própria (#rrggbb) e símbolo da casa livre. Vazio = o do tema.
alter table bingos add column if not exists cor text, add column if not exists centro text;
alter table bingos drop constraint if exists bingos_tema_check; -- os temas são conferidos em _validar
-- Versões antigas sem cor e centro: se ficarem, a chamada fica ambígua.
drop function if exists _validar(text, text, text);
drop function if exists criar_bingo(text, text, text, text, text);
drop function if exists editar(text, text, text, text, text);
create table if not exists jogadores (
  slug text not null references bingos on delete cascade,
  id text not null,
  numero int not null,
  nome text not null,
  cartela int[] not null, -- 25 casas, linha a linha; 0 é a livre
  marcas int[],
  visto_em timestamptz not null default now(),
  primary key (slug, id)
);
create table if not exists config (unico boolean primary key default true check (unico), convite text not null);
insert into config (convite) values (upper(substr(md5(gen_random_uuid()::text), 1, 8))) on conflict do nothing;

-- Ninguém lê nem grava as tabelas direto: só pelas funções abaixo.
alter table bingos enable row level security;
alter table jogadores enable row level security;
alter table config enable row level security;
revoke all on bingos, jogadores, config from anon, authenticated;

create or replace function _validar(p_nome text, p_tema text, p_logo text, p_cor text, p_centro text) returns void language plpgsql as $$
begin
  if coalesce(length(trim(p_nome)), 0) not between 1 and 60 then raise exception 'Dê um nome com até 60 letras.'; end if;
  if p_tema is null or p_tema not in ('natal', 'anonovo', 'padrao', 'junina', 'carnaval', 'pascoa', 'maes', 'pais', 'criancas', 'halloween', 'aniversario') then raise exception 'Escolha um tema.'; end if;
  if coalesce(p_logo, '') <> '' and (length(p_logo) > 300000 or p_logo !~ '^data:image/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$')
    then raise exception 'Essa imagem não serve. Tente outra.'; end if;
  if coalesce(p_cor, '') <> '' and p_cor !~ '^#[0-9a-fA-F]{6}$' then raise exception 'Essa cor não serve.'; end if;
  if length(coalesce(p_centro, '')) > 8 or p_centro ~ '["<>\\]' then raise exception 'Esse símbolo não serve.'; end if;
end $$;

-- Confere a senha e trava o bingo até o fim do comando.
create or replace function _dono(p_slug text, p_senha text) returns bingos
language plpgsql security definer set search_path = public, extensions as $$
declare b bingos;
begin
  select * into b from bingos where slug = p_slug for update;
  if b.slug is null or b.senha_hash is distinct from crypt(p_senha, b.senha_hash) then
    raise exception using errcode = '28P01', message = 'Senha incorreta.';
  end if;
  return b;
end $$;

create or replace function _painel(p_slug text) returns json language sql security definer set search_path = public as $$
  select json_build_object('nome', b.nome, 'tema', b.tema, 'rodada', b.rodada, 'versao', b.versao, 'pedras', b.pedras,
    'jogadores', coalesce((select json_agg(json_build_object('id', j.id, 'nome', j.nome, 'numero', j.numero, 'cartela', j.cartela,
      'marcas', j.marcas, 'parado', floor(extract(epoch from now() - j.visto_em))) order by j.numero)
      from jogadores j where j.slug = b.slug), '[]'::json))
  from bingos b where b.slug = p_slug
$$;

create or replace function criar_bingo(p_convite text, p_nome text, p_tema text, p_senha text, p_logo text default null, p_cor text default null, p_centro text default null) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare s text;
begin
  if not exists (select 1 from config where convite = upper(trim(p_convite))) then raise exception 'Código de convite incorreto.'; end if;
  perform _validar(p_nome, p_tema, p_logo, p_cor, p_centro);
  if coalesce(length(p_senha), 0) < 6 then raise exception 'A senha precisa de pelo menos 6 caracteres.'; end if;
  loop
    s := substr(md5(gen_random_uuid()::text), 1, 8);
    exit when not exists (select 1 from bingos where slug = s);
  end loop;
  insert into bingos (slug, nome, tema, logo, cor, centro, senha_hash)
    values (s, trim(p_nome), p_tema, nullif(p_logo, ''), nullif(p_cor, ''), nullif(p_centro, ''), crypt(p_senha, gen_salt('bf', 8)));
  return s;
end $$;

create or replace function ver_bingo(p_slug text) returns json language sql security definer set search_path = public as $$
  select json_build_object('nome', nome, 'tema', tema, 'logo', logo, 'cor', cor, 'centro', centro, 'rodada', rodada, 'versao', versao) from bingos where slug = p_slug
$$;

-- O celular pergunta a cada poucos segundos: mudou a rodada ou o visual? De quebra, avisa que está vivo.
create or replace function pulso(p_slug text, p_id text) returns json language plpgsql security definer set search_path = public as $$
begin
  update jogadores set visto_em = now() where slug = p_slug and id = p_id and visto_em < now() - interval '20 seconds';
  return (select json_build_object('rodada', rodada, 'versao', versao) from bingos where slug = p_slug);
end $$;

create or replace function entrar(p_slug text, p_id text, p_nome text) returns json language plpgsql security definer set search_path = public as $$
declare b bingos; j jogadores; limpo text; c int[]; s int[]; k int; total int;
begin
  if p_id is null or p_id !~ '^[A-Za-z0-9_-]{16,64}$' then raise exception 'Atualize a página e tente de novo.'; end if;
  select * into b from bingos where slug = p_slug for update;
  if b.slug is null then raise exception 'Este bingo não existe.'; end if;
  select * into j from jogadores where slug = p_slug and id = p_id;
  if j.id is null then
    limpo := trim(regexp_replace(coalesce(p_nome, ''), '\s+', ' ', 'g'));
    if length(limpo) not between 1 and 40 then raise exception 'Escreva seu nome com até 40 letras.'; end if;
    select count(*) into total from jogadores where slug = p_slug;
    if total >= 300 then raise exception 'A sala está cheia. Fale com o organizador.'; end if;
    loop
      c := array_fill(0, array[25]);
      for col in 0..4 loop
        select array_agg(n order by n) into s from
          (select n from generate_series(col * 18 + 1, col * 18 + 18) n order by random() limit case when col = 2 then 4 else 5 end) x;
        k := 1;
        for lin in 0..4 loop
          if not (col = 2 and lin = 2) then c[lin * 5 + col + 1] := s[k]; k := k + 1; end if;
        end loop;
      end loop;
      exit when not exists (select 1 from jogadores where slug = p_slug and cartela = c);
    end loop;
    insert into jogadores (slug, id, numero, nome, cartela) values (p_slug, p_id, total + 1, limpo, c) returning * into j;
  end if;
  return json_build_object('rodada', b.rodada, 'nome', j.nome, 'numero', j.numero, 'cartela', j.cartela);
end $$;

-- true = gravado. false = o celular está numa rodada que já acabou.
create or replace function marcar(p_slug text, p_id text, p_rodada int, p_marcas int[]) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if p_marcas is null or cardinality(p_marcas) > 24 or exists (select 1 from unnest(p_marcas) n where n is null or n not between 1 and 90)
    then raise exception 'Marcações inválidas.'; end if;
  update jogadores set marcas = p_marcas, visto_em = now()
    where slug = p_slug and id = p_id and exists (select 1 from bingos where slug = p_slug and rodada = p_rodada);
  return found;
end $$;

create or replace function painel(p_slug text, p_senha text) returns json language plpgsql security definer set search_path = public as $$
begin
  perform _dono(p_slug, p_senha);
  return _painel(p_slug);
end $$;

create or replace function registrar(p_slug text, p_senha text, p_pedra int) returns json language plpgsql security definer set search_path = public as $$
declare b bingos;
begin
  b := _dono(p_slug, p_senha);
  if p_pedra is null or p_pedra not between 1 and 90 then raise exception 'Essa pedra não faz parte do jogo.'; end if;
  if p_pedra = any (b.pedras) then raise exception 'A pedra % já foi registrada.', p_pedra; end if;
  update bingos set pedras = pedras || p_pedra where slug = p_slug;
  return _painel(p_slug);
end $$;

-- Recebe a pedra esperada: um toque duplo não desfaz duas.
create or replace function desfazer(p_slug text, p_senha text, p_pedra int) returns json language plpgsql security definer set search_path = public as $$
declare b bingos;
begin
  b := _dono(p_slug, p_senha);
  if p_pedra is null or b.pedras[cardinality(b.pedras)] is distinct from p_pedra then raise exception 'Essa não é mais a última pedra.'; end if;
  update bingos set pedras = pedras[1 : cardinality(pedras) - 1] where slug = p_slug;
  return _painel(p_slug);
end $$;

create or replace function nova_rodada(p_slug text, p_senha text, p_rodada int) returns json language plpgsql security definer set search_path = public as $$
declare b bingos;
begin
  b := _dono(p_slug, p_senha);
  if b.rodada is distinct from p_rodada then raise exception 'A nova rodada já foi iniciada.'; end if;
  delete from jogadores where slug = p_slug;
  update bingos set rodada = rodada + 1, pedras = '{}' where slug = p_slug;
  return _painel(p_slug);
end $$;

-- p_logo, p_cor e p_centro: null mantém o atual, '' remove.
create or replace function editar(p_slug text, p_senha text, p_nome text, p_tema text, p_logo text default null, p_cor text default null, p_centro text default null) returns json
language plpgsql security definer set search_path = public as $$
begin
  perform _dono(p_slug, p_senha);
  perform _validar(p_nome, p_tema, p_logo, p_cor, p_centro);
  update bingos set nome = trim(p_nome), tema = p_tema, versao = versao + 1,
    logo = case when p_logo is null then logo else nullif(p_logo, '') end,
    cor = case when p_cor is null then cor else nullif(p_cor, '') end,
    centro = case when p_centro is null then centro else nullif(p_centro, '') end where slug = p_slug;
  return _painel(p_slug);
end $$;

-- Só diz se a cartela inteira já saiu: o celular não recebe a lista de pedras.
create or replace function bateu(p_slug text, p_id text) returns boolean language sql security definer set search_path = public as $$
  select coalesce((select j.cartela <@ (b.pedras || 0) from jogadores j join bingos b using (slug) where j.slug = p_slug and j.id = p_id), false) $$;

create or replace function ping() returns boolean language sql security definer set search_path = public as $$ select exists (select 1 from config) $$;

revoke execute on function _validar(text, text, text, text, text), _dono(text, text), _painel(text) from public, anon, authenticated;
grant execute on function criar_bingo(text, text, text, text, text, text, text), ver_bingo(text), pulso(text, text), entrar(text, text, text),
  marcar(text, text, int, int[]), painel(text, text), registrar(text, text, int), desfazer(text, text, int),
  nova_rodada(text, text, int), editar(text, text, text, text, text, text, text), ping(), bateu(text, text) to anon;

-- Anote este código: é ele que libera criar um bingo.
select convite as "CÓDIGO DE CONVITE" from config;
