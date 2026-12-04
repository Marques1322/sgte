import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { Database } from '@/integrations/supabase/types';
import { fotoTamanhoMaximo, fotoTiposAceitos, militarSchema, registroDisciplinarSchema } from './ficha-disciplinar';

const FOTO_BUCKET = 'militares-fotos';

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
  const caminhos = militares.data.map(m => m.foto_path).filter((p): p is string => !!p);
  const fotos: Record<string, string> = {};
  if (caminhos.length) {
    const assinadas = await db.storage.from(FOTO_BUCKET).createSignedUrls(caminhos, 60 * 60);
    for (const item of assinadas.data ?? []) if (item.path && item.signedUrl) fotos[item.path] = item.signedUrl;
  }
  return {
    militares: militares.data.map(m => ({ ...m, foto_url: m.foto_path ? fotos[m.foto_path] ?? null : null })),
    registros: registros.data,
  };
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

export const uploadFotoMilitar = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((input: unknown) => {
  if (!(input instanceof FormData)) throw new Error('Envio de foto inválido.');
  const militarId = z.string().uuid().parse(input.get('militar_id'));
  const foto = input.get('foto');
  if (!(foto instanceof File) || !foto.size) throw new Error('Selecione uma foto.');
  if (!(fotoTiposAceitos as readonly string[]).includes(foto.type)) throw new Error('Use foto em JPG, PNG ou WEBP.');
  if (foto.size > fotoTamanhoMaximo) throw new Error('A foto deve ter no máximo 3 MB.');
  return { militarId, foto };
}).handler(async ({ data, context }) => {
  const db = context.supabase;
  const { unitId, role } = await unidadeEPerfil(db, context.userId);
  if (!role || role === 'consulta') throw new Error('Seu perfil não tem permissão para alterar fichas disciplinares.');
  const militar = await db.from('militares').select('id,foto_path').eq('id', data.militarId).eq('unit_id', unitId).maybeSingle();
  if (militar.error || !militar.data) throw new Error('O militar não foi encontrado na sua unidade.');
  const extensao = data.foto.type === 'image/png' ? 'png' : data.foto.type === 'image/webp' ? 'webp' : 'jpg';
  const caminho = `${unitId}/${data.militarId}-${Date.now()}.${extensao}`;
  const envio = await db.storage.from(FOTO_BUCKET).upload(caminho, data.foto, { contentType: data.foto.type, upsert: false });
  if (envio.error) throw new Error('Não foi possível enviar a foto. Verifique sua permissão e tente novamente.');
  const atualizado = await db.from('militares').update({ foto_path: caminho }).eq('id', data.militarId).eq('unit_id', unitId).select('id').single();
  if (atualizado.error) {
    await db.storage.from(FOTO_BUCKET).remove([caminho]);
    throw new Error('Não foi possível vincular a foto ao militar.');
  }
  if (militar.data.foto_path) await db.storage.from(FOTO_BUCKET).remove([militar.data.foto_path]);
  return { success: true };
});

export const removeFotoMilitar = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(input => z.object({ militar_id: z.string().uuid() }).parse(input)).handler(async ({ data, context }) => {
  const db = context.supabase;
  const { unitId, role } = await unidadeEPerfil(db, context.userId);
  if (!role || role === 'consulta') throw new Error('Seu perfil não tem permissão para alterar fichas disciplinares.');
  const militar = await db.from('militares').select('id,foto_path').eq('id', data.militar_id).eq('unit_id', unitId).maybeSingle();
  if (militar.error || !militar.data) throw new Error('O militar não foi encontrado na sua unidade.');
  if (!militar.data.foto_path) return { success: true };
  const atualizado = await db.from('militares').update({ foto_path: null }).eq('id', data.militar_id).eq('unit_id', unitId).select('id').single();
  if (atualizado.error) throw new Error('Não foi possível remover a foto.');
  await db.storage.from(FOTO_BUCKET).remove([militar.data.foto_path]);
  return { success: true };
});