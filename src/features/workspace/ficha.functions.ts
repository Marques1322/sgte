import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { Database } from '@/integrations/supabase/types';
import { militarSchema, registroDisciplinarSchema } from './ficha-disciplinar';

async function unidadeEPerfil(db: SupabaseClient<Database>, userId: string) {
  const profile = await db.from('profiles').select('unit_id').eq('id', userId).single();
  if (profile.error || !profile.data?.unit_id) throw new Error('Sua conta ainda não está vinculada a uma unidade.');
  const unitId = profile.data.unit_id;
  const role = await db.from('user_roles').select('role').eq('user_id', userId).eq('unit_id', unitId).single();
  return { unitId, role: role.data?.role ?? null };
}

export const getFichaDisciplinar = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const db = context.supabase;
  const { unitId } = await unidadeEPerfil(db, context.userId);
  const [militares, registros] = await Promise.all([
    db.from('militares').select('*').eq('unit_id', unitId).in('graduacao', ['cb', 'sd']).order('graduacao').order('nome_guerra'),
    db.from('ficha_disciplinar_registros').select('*').eq('unit_id', unitId).order('data_fato', { ascending: false }),
  ]);
  if (militares.error || registros.error) throw new Error('Não foi possível carregar as fichas disciplinares.');
  return { militares: militares.data, registros: registros.data };
});

export const saveMilitar = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(input => militarSchema.parse(input)).handler(async ({ data, context }) => {
  const db = context.supabase;
  const { unitId, role } = await unidadeEPerfil(db, context.userId);
  if (!role || role === 'consulta') throw new Error('Seu perfil não tem permissão para alterar fichas disciplinares.');
  const { id, ...fields } = data;
  const result = id
    ? await db.from('militares').update(fields).eq('id', id).eq('unit_id', unitId).select('id').single()
    : await db.from('militares').insert({ ...fields, unit_id: unitId, created_by: context.userId }).select('id').single();
  if (result.error) throw new Error(result.error.code === '23505' ? 'Já existe um militar com esta identidade na unidade.' : 'Não foi possível salvar o militar. Verifique os campos e sua permissão.');
  return result.data;
});

export const saveRegistroDisciplinar = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(input => registroDisciplinarSchema.parse(input)).handler(async ({ data, context }) => {
  const db = context.supabase;
  const { unitId, role } = await unidadeEPerfil(db, context.userId);
  if (!role || role === 'consulta') throw new Error('Seu perfil não tem permissão para alterar fichas disciplinares.');
  const militar = await db.from('militares').select('id').eq('id', data.militar_id).eq('unit_id', unitId).in('graduacao', ['cb', 'sd']).maybeSingle();
  if (militar.error || !militar.data) throw new Error('O militar não foi encontrado entre os cabos e soldados da unidade.');
  const { id, ...fields } = data;
  const result = id
    ? await db.from('ficha_disciplinar_registros').update(fields).eq('id', id).eq('unit_id', unitId).select('id').single()
    : await db.from('ficha_disciplinar_registros').insert({ ...fields, unit_id: unitId, created_by: context.userId }).select('id').single();
  if (result.error) throw new Error('Não foi possível salvar o registro. Verifique os campos e sua permissão.');
  return result.data;
});

export const deleteRegistroDisciplinar = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(input => z.object({ id: z.string().uuid() }).parse(input)).handler(async ({ data, context }) => {
  const db = context.supabase;
  const { unitId, role } = await unidadeEPerfil(db, context.userId);
  if (role !== 'administrador' && role !== 'chefe') throw new Error('Somente administrador ou chefe pode excluir registros da ficha.');
  const result = await db.from('ficha_disciplinar_registros').delete().eq('id', data.id).eq('unit_id', unitId).select('id');
  if (result.error || !result.data?.length) throw new Error('Não foi possível excluir o registro.');
  return { success: true };
});
