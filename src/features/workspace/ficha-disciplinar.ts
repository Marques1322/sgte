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
  { code: 'ferias', label: 'Férias', natureza: 'alteracao', exigeDias: false },
  { code: 'licenca', label: 'Licença', natureza: 'alteracao', exigeDias: false },
  { code: 'dispensa_medica', label: 'Dispensa médica / baixa', natureza: 'alteracao', exigeDias: false },
  { code: 'curso', label: 'Curso / estágio', natureza: 'alteracao', exigeDias: false },
  { code: 'missao', label: 'Missão / destacamento', natureza: 'alteracao', exigeDias: false },
  { code: 'servico', label: 'Serviço / escala', natureza: 'alteracao', exigeDias: false },
  { code: 'movimentacao', label: 'Movimentação / transferência', natureza: 'alteracao', exigeDias: false },
  { code: 'promocao', label: 'Promoção', natureza: 'alteracao', exigeDias: false },
  { code: 'outra', label: 'Outra alteração', natureza: 'alteracao', exigeDias: false },
] as const;
export type NaturezaRegistro = typeof tiposRegistro[number]['natureza'];
export const naturezas: { code: NaturezaRegistro; label: string }[] = [
  { code: 'punicao', label: 'Punições' },
  { code: 'merito', label: 'Elogios e recompensas' },
  { code: 'alteracao', label: 'Alterações' },
];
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

/** Totais da ficha: punições (e dias de restrição), méritos e demais alterações. */
export function resumoFicha(registros: Pick<RegistroDisciplinar, 'tipo' | 'dias'>[]) {
  let punicoes = 0, meritos = 0, alteracoes = 0, diasRestricao = 0;
  for (const r of registros) {
    const natureza = tipoRegistro(r.tipo)?.natureza ?? 'alteracao';
    if (natureza === 'merito') meritos++;
    else if (natureza === 'punicao') { punicoes++; diasRestricao += r.dias ?? 0; }
    else alteracoes++;
  }
  return { punicoes, meritos, alteracoes, diasRestricao };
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
  data_fim: z.iso.date().nullable(),
  dias: z.number().int().min(1).max(30).nullable(),
  descricao: z.string().trim().min(3, 'Descreva o fato ou motivo.').max(2000),
  boletim: z.string().trim().max(80),
  fatd_document_id: z.string().uuid().nullable(),
}).superRefine((r, ctx) => {
  if (exigeDias(r.tipo) && r.dias === null) ctx.addIssue({ code: 'custom', path: ['dias'], message: 'Informe a quantidade de dias (1 a 30).' });
  if (!exigeDias(r.tipo) && r.dias !== null) ctx.addIssue({ code: 'custom', path: ['dias'], message: 'Este tipo de registro não tem dias.' });
  if (r.data_fim && r.data_fim < r.data_fato) ctx.addIssue({ code: 'custom', path: ['data_fim'], message: 'O fim do período não pode ser anterior ao início.' });
});

/** Semestre do registro, no formato usado nas alterações: "2026-2" = 2º semestre de 2026. */
export function semestreDe(data: string) {
  const ano = data.slice(0, 4);
  const mes = Number(data.slice(5, 7));
  return `${ano}-${mes <= 6 ? 1 : 2}`;
}
export function semestreLabel(chave: string) {
  const [ano, semestre] = chave.split('-');
  return `${semestre}º semestre de ${ano}`;
}
export function limitesSemestre(chave: string) {
  const [ano, semestre] = chave.split('-');
  return semestre === '1' ? { inicio: `${ano}-01-01`, fim: `${ano}-06-30` } : { inicio: `${ano}-07-01`, fim: `${ano}-12-31` };
}

/** Registros que tocam o período informado (inclusive os que começaram antes e terminam dentro). */
export function noPeriodo<T extends Pick<RegistroDisciplinar, 'data_fato' | 'data_fim'>>(registros: T[], inicio: string | null, fim: string | null) {
  return registros.filter(r => (!fim || r.data_fato <= fim) && (!inicio || (r.data_fim ?? r.data_fato) >= inicio));
}

/** Agrupa o histórico por semestre, do mais recente para o mais antigo. */
export function agruparPorSemestre<T extends Pick<RegistroDisciplinar, 'data_fato'>>(registros: T[]) {
  const grupos = new Map<string, T[]>();
  for (const r of [...registros].sort((a, b) => b.data_fato.localeCompare(a.data_fato))) {
    const chave = semestreDe(r.data_fato);
    grupos.set(chave, [...(grupos.get(chave) ?? []), r]);
  }
  return [...grupos.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([chave, itens]) => ({ chave, label: semestreLabel(chave), itens }));
}

export const fotoTiposAceitos = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const fotoTamanhoMaximo = 3 * 1024 * 1024;