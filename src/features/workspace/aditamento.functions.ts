import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { Database } from '@/integrations/supabase/types';
import { aditamentoSchema } from './aditamento';

async function unidadeEPerfil(db: SupabaseClient<Database>, userId: string) {
  const profile = await db.from('profiles').select('unit_id').eq('id', userId).single();
  if (profile.error || !profile.data?.unit_id) throw new Error('Sua conta ainda não está vinculada a uma unidade.');
  const unitId = profile.data.unit_id;
  const role = await db.from('user_roles').select('role').eq('user_id', userId).eq('unit_id', unitId).single();
  return { unitId, role: role.data?.role ?? null };
}

export const getAditamentos = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const db = context.supabase;
  const { unitId } = await unidadeEPerfil(db, context.userId);
  const result = await db.from('aditamentos').select('*').eq('unit_id', unitId)
    .order('data', { ascending: false }).order('numero', { ascending: false }).limit(300);
  if (result.error) throw new Error('Não foi possível carregar os aditamentos.');
  return result.data;
});

export const saveAditamento = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(input => aditamentoSchema.parse(input)).handler(async ({ data, context }) => {
  const db = context.supabase;
  const { unitId, role } = await unidadeEPerfil(db, context.userId);
  if (!role || role === 'consulta') throw new Error('Seu perfil não tem permissão para gerar aditamentos.');
  const campos = { numero: data.numero, data: data.data, ano: Number(data.data.slice(0, 4)), conteudo: data.conteudo };
  const result = data.id
    ? await db.from('aditamentos').update(campos).eq('id', data.id).eq('unit_id', unitId).select('*').single()
    : await db.from('aditamentos').insert({ ...campos, unit_id: unitId, created_by: context.userId }).select('*').single();
  if (result.error) {
    throw new Error(result.error.code === '23505'
      ? `Já existe o aditamento Nr ${data.numero} neste ano. Confira o número.`
      : 'Não foi possível salvar o aditamento. Verifique os campos e sua permissão.');
  }
  return result.data;
});

export const deleteAditamento = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(input => z.object({ id: z.string().uuid() }).parse(input)).handler(async ({ data, context }) => {
  const db = context.supabase;
  const { unitId, role } = await unidadeEPerfil(db, context.userId);
  if (role !== 'administrador' && role !== 'chefe') throw new Error('Somente administrador ou chefe pode excluir aditamentos.');
  const result = await db.from('aditamentos').delete().eq('id', data.id).eq('unit_id', unitId).select('id');
  if (result.error || !result.data?.length) throw new Error('Não foi possível excluir o aditamento.');
  return { success: true };
});
