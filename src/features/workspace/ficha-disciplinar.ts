import { z } from 'zod';
import type { Tables } from '@/integrations/supabase/types';

export type Militar = Tables<'militares'>;
export type RegistroDisciplinar = Tables<'ficha_disciplinar_registros'>;

/** A ficha disciplinar é exclusiva de cabos e soldados. */
export const graduacoes = [
  { code: 'cb', label: 'Cabo', sigla: 'Cb' },
  { code: 'sd', label: 'Soldado', sigla: 'Sd' },
] as const;
export type Graduacao = typeof graduacoes[number]['code'];

export const comportamentos = [
  { code: 'excepcional', label: 'Excepcional' },
  { code: 'otimo', label: 'Ótimo' },
  { code: 'bom', label: 'Bom' },
  { code: 'insuficiente', label: 'Insuficiente' },
  { code: 'mau', label: 'Mau' },
] as const;
export type Comportamento = typeof comportamentos[number]['code'];

export const tiposRegistro = [
  { code: 'advertencia', label: 'Advertência', natureza: 'punicao', exigeDias: false },
  { code: 'impedimento', label: 'Impedimento disciplinar', natureza: 'punicao', exigeDias: true },
  { code: 'repreensao', label: 'Repreensão', natureza: 'punicao', exigeDias: false },
  { code: 'detencao', label: 'Detenção disciplinar', natureza: 'punicao', exigeDias: true },
  { code: 'prisao', label: 'Prisão disciplinar', natureza: 'punicao', exigeDias: true },
  { code: 'elogio', label: 'Elogio', natureza: 'merito', exigeDias: false },
  { code: 'recompensa', label: 'Recompensa / dispensa', natureza: 'merito', exigeDias: false },
] as const;
export type TipoRegistro = typeof tiposRegistro[number]['code'];

const graduacaoCodes = graduacoes.map(g => g.code) as [Graduacao, ...Graduacao[]];
const comportamentoCodes = comportamentos.map(c => c.code) as [Comportamento, ...Comportamento[]];
const tipoCodes = tiposRegistro.map(t => t.code) as [TipoRegistro, ...TipoRegistro[]];

export function isCbOuSd(graduacao: string): graduacao is Graduacao {
  return graduacaoCodes.includes(graduacao as Graduacao);
}
export function siglaGraduacao(graduacao: string) {
  return graduacoes.find(g => g.code === graduacao)?.sigla ?? graduacao.toUpperCase();
}
export function comportamentoLabel(code: string) {
  return comportamentos.find(c => c.code === code)?.label ?? code;
}
export function tipoRegistro(code: string) {
  return tiposRegistro.find(t => t.code === code);
}
export function exigeDias(tipo: string) {
  return tipoRegistro(tipo)?.exigeDias ?? false;
}
export function nomeMilitar(m: Pick<Militar, 'graduacao' | 'numero' | 'nome_guerra'>) {
  return [siglaGraduacao(m.graduacao), m.numero, m.nome_guerra].filter(Boolean).join(' ');
}

/** Totais da ficha: punições, dias de restrição e méritos. */
export function resumoFicha(registros: Pick<RegistroDisciplinar, 'tipo' | 'dias'>[]) {
  let punicoes = 0, meritos = 0, diasRestricao = 0;
  for (const r of registros) {
    if (tipoRegistro(r.tipo)?.natureza === 'merito') meritos++;
    else punicoes++;
    diasRestricao += r.dias ?? 0;
  }
  return { punicoes, meritos, diasRestricao };
}

export const militarSchema = z.object({
  id: z.string().uuid().optional(),
  graduacao: z.enum(graduacaoCodes, { message: 'A ficha disciplinar é apenas para cabos e soldados.' }),
  nome_completo: z.string().trim().min(3, 'Informe o nome completo.').max(160),
  nome_guerra: z.string().trim().min(2, 'Informe o nome de guerra.').max(60),
  numero: z.string().trim().max(20),
  identidade: z.string().trim().max(30),
  subunidade: z.string().trim().max(80),
  data_praca: z.iso.date().nullable(),
  comportamento: z.enum(comportamentoCodes),
  ativo: z.boolean(),
  observacoes: z.string().max(2000),
});

export const registroDisciplinarSchema = z.object({
  id: z.string().uuid().optional(),
  militar_id: z.string().uuid(),
  tipo: z.enum(tipoCodes),
  data_fato: z.iso.date({ message: 'Informe a data.' }),
  dias: z.number().int().min(1).max(30).nullable(),
  descricao: z.string().trim().min(3, 'Descreva o fato ou motivo.').max(2000),
  boletim: z.string().trim().max(80),
  fatd_document_id: z.string().uuid().nullable(),
}).superRefine((r, ctx) => {
  if (exigeDias(r.tipo) && r.dias === null) ctx.addIssue({ code: 'custom', path: ['dias'], message: 'Informe a quantidade de dias (1 a 30).' });
  if (!exigeDias(r.tipo) && r.dias !== null) ctx.addIssue({ code: 'custom', path: ['dias'], message: 'Este tipo de registro não tem dias.' });
});
