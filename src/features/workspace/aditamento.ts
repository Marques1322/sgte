import { z } from 'zod';
import type { Tables } from '@/integrations/supabase/types';

export type AditamentoRow = Tables<'aditamentos'>;

/** Cabeçalho fixo dos aditamentos da 1ª Cia (conforme o modelo). */
export const cabecalhoAditamento = [
  { texto: 'MINISTÉRIO DA DEFESA', sublinhado: false },
  { texto: 'EXÉRCITO BRASILEIRO', sublinhado: false },
  { texto: 'COMANDO DE FRONTEIRA RORAIMA / 7º BATALHÃO DE INFANTARIA DE SELVA', sublinhado: false },
  { texto: '(Contingente do Rio Branco/ 1920)', sublinhado: false },
  { texto: 'BATALHÃO FORTE SÃO JOAQUIM', sublinhado: true },
  { texto: '1ª COMPANHIA DE FUZILEIROS DE SELVA - JAGUAR', sublinhado: false },
] as const;
export const SUBUNIDADE_ARQUIVO = '1ª Cia';

export const MESES = ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'] as const;
/** Escrita usada nos aditamentos (SABADO sem acento, como no modelo). */
export const DIAS_SEMANA = ['DOMINGO', 'SEGUNDA-FEIRA', 'TERÇA-FEIRA', 'QUARTA-FEIRA', 'QUINTA-FEIRA', 'SEXTA-FEIRA', 'SABADO'] as const;

function partes(data: string) {
  const [ano = 1970, mes = 1, dia = 1] = data.slice(0, 10).split('-').map(Number);
  return { ano, mes, dia };
}
/** Dia da semana sem depender do fuso do navegador. */
export function diaDaSemana(data: string) {
  const { ano, mes, dia } = partes(data);
  return new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay();
}
export function somarDias(data: string, dias: number) {
  const { ano, mes, dia } = partes(data);
  return new Date(Date.UTC(ano, mes - 1, dia + dias)).toISOString().slice(0, 10);
}
/** "1º" no primeiro dia do mês; nos demais, dois dígitos ("02", "27"). */
export function diaPorExtenso(data: string) {
  const { dia } = partes(data);
  return dia === 1 ? '1º' : String(dia).padStart(2, '0');
}
export function mesPorExtenso(data: string) {
  return MESES[partes(data).mes - 1];
}
export function semanaPorExtenso(data: string) {
  return DIAS_SEMANA[diaDaSemana(data)];
}

/** Nome do arquivo: "-Adt Nr 199 - 1ª Cia de 1º DEZEMBRO de TERÇA-FEIRA". */
export function nomeArquivoAditamento(numero: number, data: string) {
  return `-Adt Nr ${numero} - ${SUBUNIDADE_ARQUIVO} de ${diaPorExtenso(data)} ${mesPorExtenso(data)} de ${semanaPorExtenso(data)}`;
}
/** Título dentro do documento: "ADITAMENTO AO BOLETIM INTERNO Nr 199 DE 1º DE DEZEMBRO DE 2026." */
export function tituloAditamento(numero: number, data: string) {
  return `ADITAMENTO AO BOLETIM INTERNO Nr ${numero} DE ${diaPorExtenso(data)} DE ${mesPorExtenso(data)} DE ${partes(data).ano}.`;
}
/** "SERVIÇO PARA O DIA 02 DE DEZEMBRO DE 2026 (QUARTA-FEIRA):" */
export function tituloDiaServico(data: string) {
  return `SERVIÇO PARA O DIA ${diaPorExtenso(data)} DE ${mesPorExtenso(data)} DE ${partes(data).ano} (${semanaPorExtenso(data)}):`;
}

/** Dias da escala: o dia seguinte; na sexta-feira, sábado, domingo e segunda. */
export function diasDeServico(dataAditamento: string) {
  const quantidade = diaDaSemana(dataAditamento) === 5 ? 3 : 1;
  return Array.from({ length: quantidade }, (_, i) => somarDias(dataAditamento, i + 1));
}

/** Próximo número no ano da data informada (recomeça em 1 a cada ano). */
export function proximoNumero(aditamentos: Pick<AditamentoRow, 'numero' | 'ano'>[], data: string) {
  const ano = partes(data).ano;
  const doAno = aditamentos.filter(a => a.ano === ano).map(a => a.numero);
  return doAno.length ? Math.max(...doAno) + 1 : 1;
}

/** Separa "AMARAL* - W. SANTOS - SILVA JUNIOR" em nomes e junta de volta no padrão do modelo. */
export function separarNomes(texto: string) {
  return texto.split(/\s+[-–]\s+|\n|;/).map(n => n.trim()).filter(Boolean);
}
export function juntarNomes(nomes: string[]) {
  return nomes.map(n => n.trim()).filter(Boolean).join(' - ');
}

const linhaSchema = z.object({
  funcao: z.string().trim().max(80),
  graduacao: z.string().trim().max(20),
  nomes: z.string().trim().max(600),
});
const blocoSchema = z.object({
  titulo: z.string().trim().max(160),
  nomes: z.string().trim().max(600),
});
const diaSchema = z.object({
  data: z.iso.date(),
  externo: z.array(linhaSchema).max(30),
  interno: z.array(linhaSchema).max(30),
  extras: z.array(blocoSchema).max(20),
});
export const conteudoAditamentoSchema = z.object({
  dias: z.array(diaSchema).min(1, 'Inclua pelo menos um dia de serviço.').max(7),
  extras: z.array(blocoSchema).max(20),
  instrucao: z.string().max(3000),
  assuntosGerais: z.string().max(5000),
  justica: z.string().max(10000),
  assinaturaNome: z.string().trim().min(3, 'Informe quem assina.').max(120),
  assinaturaFuncao: z.string().trim().min(3).max(120),
});
export type LinhaEscala = z.infer<typeof linhaSchema>;
export type BlocoExtra = z.infer<typeof blocoSchema>;
export type DiaEscala = z.infer<typeof diaSchema>;
export type ConteudoAditamento = z.infer<typeof conteudoAditamentoSchema>;

export const aditamentoSchema = z.object({
  id: z.string().uuid().optional(),
  numero: z.number().int().min(1).max(9999),
  data: z.iso.date(),
  conteudo: conteudoAditamentoSchema,
});
export type AditamentoInput = z.infer<typeof aditamentoSchema>;

/** Funções usadas nas escalas e a graduação de cada uma. */
export const funcoesExterno: LinhaEscala[] = [
  { funcao: 'Of Dia', graduacao: '2º Ten', nomes: '' },
  { funcao: 'Adj Of Dia', graduacao: '2º Sgt', nomes: '' },
  { funcao: 'Cmt Gda Quartel', graduacao: '3º Sgt', nomes: '' },
  { funcao: 'Cmt Gda Paiol', graduacao: '3º Sgt', nomes: '' },
  { funcao: 'Sgt Dia 3ª Cia', graduacao: '3º Sgt', nomes: '' },
  { funcao: 'Cb Gda Quartel', graduacao: 'Cb', nomes: '' },
  { funcao: 'Sombra Cb Gda Quartel', graduacao: 'Cb', nomes: '' },
  { funcao: 'Cb Gda Vila Militar', graduacao: 'Cb', nomes: '' },
  { funcao: 'Cb Gda Paiol', graduacao: 'Cb', nomes: '' },
  { funcao: 'Cb Dia 3ª Cia', graduacao: 'Cb', nomes: '' },
  { funcao: 'Sd Gda Vila Militar', graduacao: 'Sd', nomes: '' },
  { funcao: 'Sd Gda Quartel', graduacao: 'Sd', nomes: '' },
  { funcao: 'Sd Gda Paiol', graduacao: 'Sd', nomes: '' },
];
export const funcoesInterno: LinhaEscala[] = [
  { funcao: 'Sgt Dia', graduacao: '3º Sgt', nomes: '' },
  { funcao: 'Cb Dia', graduacao: 'Cb', nomes: '' },
  { funcao: 'Plantão', graduacao: 'Sd', nomes: '' },
  { funcao: 'Permanência', graduacao: 'Sd', nomes: '' },
];
export function graduacaoDaFuncao(funcao: string) {
  return [...funcoesExterno, ...funcoesInterno].find(f => f.funcao.toLowerCase() === funcao.trim().toLowerCase())?.graduacao;
}

const linha = (funcao: string, graduacao: string): LinhaEscala => ({ funcao, graduacao, nomes: '' });
function diaPadrao(data: string): DiaEscala {
  return {
    data,
    externo: [linha('Cmt Gda Quartel', '3º Sgt'), linha('Cb Gda Quartel', 'Cb'), linha('Sd Gda Vila Militar', 'Sd'), linha('Sd Gda Quartel', 'Sd')],
    interno: [linha('Sgt Dia', '3º Sgt'), linha('Cb Dia', 'Cb'), linha('Plantão', 'Sd')],
    extras: [],
  };
}

/**
 * Conteúdo inicial de um novo aditamento: reaproveita as funções, os blocos e os textos do
 * último aditamento (com os nomes em branco) e monta os dias de serviço a partir da data.
 */
export function novoConteudo(dataAditamento: string, anterior?: ConteudoAditamento | null): ConteudoAditamento {
  const base = anterior?.dias?.[0];
  const limpar = (linhas: LinhaEscala[]) => linhas.map(l => ({ ...l, nomes: '' }));
  const dias = diasDeServico(dataAditamento).map(data => base
    ? { data, externo: limpar(base.externo), interno: limpar(base.interno), extras: base.extras.map(b => ({ ...b, nomes: '' })) }
    : diaPadrao(data));
  return {
    dias,
    extras: anterior?.extras.map(b => ({ ...b, nomes: '' })) ?? [],
    instrucao: anterior?.instrucao ?? 'UNIFORME 14º, TFM, CIA PRONTA 07:20h:\nPARADA DIARIA 09:20h PRONTOS NA CIA:',
    assuntosGerais: 'S/A',
    justica: 'S/A',
    assinaturaNome: anterior?.assinaturaNome ?? 'GUILHERME TOSTE DOS REIS – 1º TEN',
    assinaturaFuncao: anterior?.assinaturaFuncao ?? 'Cmt da 1ª Cia Fuz Sl',
  };
}

/** Lê o conteúdo salvo no banco; devolve null se estiver em formato inesperado. */
export function lerConteudo(valor: unknown): ConteudoAditamento | null {
  const r = conteudoAditamentoSchema.safeParse(valor);
  return r.success ? r.data : null;
}
