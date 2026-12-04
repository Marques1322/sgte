import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { Database } from '@/integrations/supabase/types';
import { avisoMigracao, semTipos, tabelaAusente } from './banco-pendente';
import { MIGRACAO_PERNOITES, pernoiteSchema, type PernoiteRow } from './pernoite';

async function unidadeEPerfil(db: SupabaseClient<Database>, userId: string) {
  const profile = await db.from('profiles').select('unit_id').eq('id', userId).single();
  if (profile.error || !profile.data?.unit_id) throw new Error('Sua conta ainda não está vinculada a uma unidade.');
  const unitId = profile.data.unit_id;
  const role = await db.from('user_roles').select('role').eq('user_id', userId).eq('unit_id', unitId).single();
  return { unitId, role: role.data?.role ?? null };
}

/**
 * Pernoites salvos, aditamentos recentes (para puxar a escala) e punições da ficha (para os punidos).
 * Se a tabela de pernoites ainda não existir no banco, devolve `pendente` em vez de quebrar a página.
 */
export const getPernoites = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const db = context.supabase;
  const { unitId } = await unidadeEPerfil(db, context.userId);
  const [pernoites, aditamentos, punicoes, militares] = await Promise.all([
    semTipos(db).from('pernoites').select('*').eq('unit_id', unitId).order('data', { ascending: false }).limit(300),
    db.from('aditamentos').select('id,numero,data,conteudo').eq('unit_id', unitId).order('data', { ascending: false }).limit(60),
    db.from('ficha_disciplinar_registros').select('tipo,data_fato,data_fim,dias,militar_id').eq('unit_id', unitId).in('tipo', ['prisao', 'detencao', 'impedimento']),
    db.from('militares').select('id,nome_guerra').eq('unit_id', unitId),
  ]);
  const pendente = tabelaAusente(pernoites.error) ? avisoMigracao(MIGRACAO_PERNOITES) : null;
  if ((pernoites.error && !pendente) || aditamentos.error || punicoes.error || militares.error) throw new Error('Não foi possível carregar os pernoites.');
  return {
    pendente,
    pernoites: (pendente ? [] : pernoites.data ?? []) as PernoiteRow[],
    aditamentos: aditamentos.data,
    punicoes: punicoes.data,
    militares: militares.data,
  };
});

export const savePernoite = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(input => pernoiteSchema.parse(input)).handler(async ({ data, context }) => {
  const db = context.supabase;
  const { unitId, role } = await unidadeEPerfil(db, context.userId);
  if (!role || role === 'consulta') throw new Error('Seu perfil não tem permissão para gerar pernoites.');
  const tabela = semTipos(db).from('pernoites');
  const campos = { data: data.data, conteudo: data.conteudo };
  const result = data.id
    ? await tabela.update(campos).eq('id', data.id).eq('unit_id', unitId).select('*').single()
    : await tabela.insert({ ...campos, unit_id: unitId, created_by: context.userId }).select('*').single();
  if (result.error) {
    if (tabelaAusente(result.error)) throw new Error(avisoMigracao(MIGRACAO_PERNOITES));
    throw new Error(result.error.code === '23505' ? 'Já existe pernoite salvo para esta data. Abra-o no histórico para corrigir.' : 'Não foi possível salvar o pernoite. Verifique os campos e sua permissão.');
  }
  return result.data as PernoiteRow;
});

export const deletePernoite = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(input => z.object({ id: z.string().uuid() }).parse(input)).handler(async ({ data, context }) => {
  const db = context.supabase;
  const { unitId, role } = await unidadeEPerfil(db, context.userId);
  if (role !== 'administrador' && role !== 'chefe') throw new Error('Somente administrador ou chefe pode excluir pernoites.');
  const result = await semTipos(db).from('pernoites').delete().eq('id', data.id).eq('unit_id', unitId).select('id');
  if (result.error || !result.data?.length) throw new Error('Não foi possível excluir o pernoite.');
  return { success: true };
});
