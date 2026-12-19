-- GBJ I — permissões explícitas das tabelas
-- Projetos novos do Supabase não dão mais acesso automático às tabelas criadas por SQL.
-- O servidor de jogo usa a role service_role (ignora RLS). Usuários autenticados só
-- leem as próprias linhas, controladas pelas policies de RLS da migração 0001.
-- O anon (visitante sem login) não recebe acesso a nenhuma tabela.

grant usage on schema public to service_role, authenticated;

grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

grant select on all tables in schema public to authenticated;

revoke all on all tables in schema public from anon;
