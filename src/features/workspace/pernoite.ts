import { z } from 'zod';
import type { Json } from '@/integrations/supabase/types';
import { diaDaSemana, diaPorExtenso, lerConteudo, mesPorExtenso, separarNomes, somarDias, type AditamentoRow, type LinhaEscala } from './aditamento';

/** Linha da tabela pernoites (definida aqui para não depender dos tipos gerados do banco). */
export type PernoiteRow = { id: string; unit_id: string; data: string; conteudo: Json; created_by: string; created_at: string; updated_at: string };
export const MIGRACAO_PERNOITES = '0008_pernoites';

/** Dias da semana como escritos no pernoite (com acento em SÁBADO, como no modelo). */
const SEMANA_PERNOITE = ['DOMINGO', 'SEGUNDA-FEIRA', 'TERÇA-FEIRA', 'QUARTA-FEIRA', 'QUINTA-FEIRA', 'SEXTA-FEIRA', 'SÁBADO'] as const;

function ano(data: string) {
  return data.slice(0, 4);
}
/** "21 DE NOVEMBRO DE 2026" / "1º DE DEZEMBRO DE 2026". */
export function dataPernoite(data: string) {
  return `${diaPorExtenso(data)} DE ${mesPorExtenso(data)} DE ${ano(data)}`;
}
/** "Pernoite para o dia 21 DE NOVEMBRO DE 2026 (SÁBADO)". */
export function tituloPernoite(data: string) {
  return `Pernoite para o dia ${dataPernoite(data)} (${SEMANA_PERNOITE[diaDaSemana(data)]})`;
}
/** Nome do arquivo como nos modelos: "Pern- 21 DE NOVEMBRO DE 2026" e, no dia 1, "Pern- 1º DEZEMBRO DE 2026". */
export function nomeArquivoPernoite(data: string) {
  const dia = diaPorExtenso(data);
  return dia === '1º'
    ? `Pern- 1º ${mesPorExtenso(data)} DE ${ano(data)}`
    : `Pern- ${dia} DE ${mesPorExtenso(data)} DE ${ano(data)}`;
}

export const linhasPernoite = [
  { campo: 'sgtDia', grupo: 'forma', rotulo: 'Sgt Dia', tipo: 'SV' },
  { campo: 'caboDia', grupo: 'forma', rotulo: 'Cabo Dia', tipo: 'SV' },
  { campo: 'plantao', grupo: 'forma', rotulo: 'Plantão', tipo: 'SV' },
  { campo: 'sargentos', grupo: 'outros', rotulo: 'Sargentos', tipo: 'SV EXT' },
  { campo: 'cabos', grupo: 'outros', rotulo: 'Cabos', tipo: 'SV EXT' },
  { campo: 'soldados', grupo: 'outros', rotulo: 'Soldados', tipo: 'SV EXT' },
  { campo: 'presos', grupo: 'punidos', rotulo: 'Punidos', tipo: 'Preso Disc' },
  { campo: 'detidos', grupo: 'punidos', rotulo: '', tipo: 'Det Discp' },
  { campo: 'impedidos', grupo: 'punidos', rotulo: '', tipo: 'Imp Discp' },
] as const;
export type CampoPernoite = typeof linhasPernoite[number]['campo'];

const nomes = z.string().trim().max(800);
export const conteudoPernoiteSchema = z.object({
  sgtDia: nomes, caboDia: nomes, plantao: nomes,
  sargentos: nomes, cabos: nomes, soldados: nomes,
  presos: nomes, detidos: nomes, impedidos: nomes,
  soldadosEv: z.number().int().min(0).max(999),
  sargenteanteNome: z.string().trim().min(3, 'Informe o sargenteante.').max(120),
  sargenteanteFuncao: z.string().trim().min(3).max(120),
});
export type ConteudoPernoite = z.infer<typeof conteudoPernoiteSchema>;
export const pernoiteSchema = z.object({ id: z.string().uuid().optional(), data: z.iso.date(), conteudo: conteudoPernoiteSchema });
export type PernoiteInput = z.infer<typeof pernoiteSchema>;

export function quantidade(texto: string) {
  return separarNomes(texto).length;
}
export function totalPernoite(c: ConteudoPernoite) {
  return linhasPernoite.reduce((total, l) => total + quantidade(c[l.campo]), 0);
}

const juntar = (...partes: string[]) => partes.flatMap(p => separarNomes(p)).join(' - ');
const normal = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Escala do dia (serviço externo e interno) no aditamento mais recente que traz essa data. */
export function escalaDoDia(aditamentos: Pick<AditamentoRow, 'numero' | 'data' | 'conteudo'>[], data: string) {
  const ordenados = [...aditamentos].sort((a, b) => b.data.localeCompare(a.data) || b.numero - a.numero);
  for (const a of ordenados) {
    const dia = lerConteudo(a.conteudo)?.dias.find(d => d.data === data);
    if (dia) return { numero: a.numero, dataAditamento: a.data, dia };
  }
  return null;
}

/**
 * Distribui a escala nas linhas do pernoite: interno (Sgt Dia, Cb Dia, Plantão/Permanência) fica
 * "em forma"; externo vai para Sargentos, Cabos ou Soldados conforme a graduação.
 */
export function pernoiteDaEscala(externo: LinhaEscala[], interno: LinhaEscala[]) {
  const porFuncao = (...funcoes: string[]) => juntar(...interno.filter(l => funcoes.includes(normal(l.funcao))).map(l => l.nomes));
  const porGraduacao = (teste: (g: string) => boolean) => juntar(...externo.filter(l => teste(normal(l.graduacao))).map(l => l.nomes));
  return {
    sgtDia: porFuncao('sgt dia'),
    caboDia: porFuncao('cb dia', 'cabo dia'),
    plantao: porFuncao('plantao', 'permanencia'),
    sargentos: porGraduacao(g => g.includes('sgt') || g === 'st'),
    cabos: porGraduacao(g => g === 'cb' || g.startsWith('cabo')),
    soldados: porGraduacao(g => g === 'sd' || g.startsWith('sold')),
  };
}

type RegistroPunicao = { tipo: string; data_fato: string; data_fim: string | null; dias: number | null; militar_id: string };
type MilitarNome = { id: string; nome_guerra: string };
/** Punidos que estão cumprindo prisão, detenção ou impedimento no dia (segundo a Ficha Disciplinar). */
export function punidosNoDia(registros: RegistroPunicao[], militares: MilitarNome[], data: string) {
  const nome = (id: string) => militares.find(m => m.id === id)?.nome_guerra.toUpperCase() ?? '';
  const cumprindo = (tipo: string) => registros
    .filter(r => r.tipo === tipo)
    .filter(r => {
      const fim = r.data_fim ?? somarDias(r.data_fato, Math.max(1, r.dias ?? 1) - 1);
      return r.data_fato <= data && data <= fim;
    })
    .map(r => nome(r.militar_id))
    .filter(Boolean)
    .join(' - ');
  return { presos: cumprindo('prisao'), detidos: cumprindo('detencao'), impedidos: cumprindo('impedimento') };
}

export function pernoiteVazio(anterior?: ConteudoPernoite | null): ConteudoPernoite {
  return {
    sgtDia: '', caboDia: '', plantao: '', sargentos: '', cabos: '', soldados: '', presos: '', detidos: '', impedidos: '',
    soldadosEv: anterior?.soldadosEv ?? 15,
    sargenteanteNome: anterior?.sargenteanteNome ?? 'SILVA BISPO - 2º SGT',
    sargenteanteFuncao: anterior?.sargenteanteFuncao ?? 'Resp. Pela Sgte 1ª Cia Fuz Sl',
  };
}

export function lerPernoite(valor: unknown): ConteudoPernoite | null {
  const r = conteudoPernoiteSchema.safeParse(valor);
  return r.success ? r.data : null;
}
