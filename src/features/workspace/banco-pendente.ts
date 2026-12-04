import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Tabelas novas ficam fora de `src/integrations/supabase/types.ts` (gerado pelo Lovable a partir
 * do banco) até a migração ser aplicada. O acesso a elas usa este cliente sem tipos do banco, para
 * o projeto compilar antes e depois da regeneração dos tipos.
 */
export function semTipos(db: unknown) {
  return db as SupabaseClient;
}

/** Erro do PostgREST/Postgres quando a tabela ainda não existe no banco (migração não aplicada). */
export function tabelaAusente(error: { code?: string; message?: string } | null | undefined) {
  if (!error) return false;
  return error.code === '42P01' || error.code === 'PGRST205'
    || /does not exist|could not find the table|schema cache/i.test(error.message ?? '');
}

export function avisoMigracao(migracao: string) {
  return `O banco ainda não tem esta tabela. No Lovable, peça: "Aplique a migração drizzle/migrations/${migracao}.sql no banco".`;
}
