import { describe, expect, it } from 'vitest';
import {
  aditamentoSchema, diasDeServico, juntarNomes, nomeArquivoAditamento, novoConteudo, proximoNumero, separarNomes,
  tituloAditamento, tituloDiaServico,
} from '@/features/workspace/aditamento';
import { montarPdfAditamento } from '@/features/workspace/aditamento-pdf';

describe('Aditamento', () => {
  it('nomeia o arquivo no padrão da 1ª Cia', () => {
    expect(nomeArquivoAditamento(199, '2026-12-01')).toBe('-Adt Nr 199 - 1ª Cia de 1º DEZEMBRO de TERÇA-FEIRA');
    expect(nomeArquivoAditamento(200, '2026-12-02')).toBe('-Adt Nr 200 - 1ª Cia de 02 DEZEMBRO de QUARTA-FEIRA');
    expect(nomeArquivoAditamento(197, '2026-11-27')).toBe('-Adt Nr 197 - 1ª Cia de 27 NOVEMBRO de SEXTA-FEIRA');
    expect(nomeArquivoAditamento(40, '2026-03-05')).toBe('-Adt Nr 40 - 1ª Cia de 05 MARÇO de QUINTA-FEIRA');
  });

  it('escreve o título e os dias de serviço como no modelo', () => {
    expect(tituloAditamento(199, '2026-12-01')).toBe('ADITAMENTO AO BOLETIM INTERNO Nr 199 DE 1º DE DEZEMBRO DE 2026.');
    expect(tituloDiaServico('2026-12-02')).toBe('SERVIÇO PARA O DIA 02 DE DEZEMBRO DE 2026 (QUARTA-FEIRA):');
    expect(tituloDiaServico('2026-11-28')).toBe('SERVIÇO PARA O DIA 28 DE NOVEMBRO DE 2026 (SABADO):');
  });

  it('escala o dia seguinte e, na sexta, sábado a segunda', () => {
    expect(diasDeServico('2026-12-01')).toEqual(['2026-12-02']);
    expect(diasDeServico('2026-11-27')).toEqual(['2026-11-28', '2026-11-29', '2026-11-30']);
    expect(diasDeServico('2026-12-31')).toEqual(['2027-01-01']);
  });

  it('numera em sequência e recomeça no ano novo', () => {
    const lista = [{ numero: 198, ano: 2026 }, { numero: 199, ano: 2026 }, { numero: 223, ano: 2025 }];
    expect(proximoNumero(lista, '2026-12-02')).toBe(200);
    expect(proximoNumero(lista, '2027-01-05')).toBe(1);
  });

  it('reaproveita as funções do último aditamento com os nomes em branco', () => {
    const anterior = novoConteudo('2026-12-01');
    anterior.dias[0]!.externo[0]!.nomes = 'ADENAILTON';
    anterior.extras = [{ titulo: 'APOIO AO ZOOLÓGICO 07:30h PRONTOS:', nomes: 'SD EV ALBERTH' }];
    const novo = novoConteudo('2026-12-04', anterior);
    expect(novo.dias.map(d => d.data)).toEqual(['2026-12-05', '2026-12-06', '2026-12-07']);
    expect(novo.dias[0]!.externo[0]).toEqual({ funcao: 'Cmt Gda Quartel', graduacao: '3º Sgt', nomes: '' });
    expect(novo.extras).toEqual([{ titulo: 'APOIO AO ZOOLÓGICO 07:30h PRONTOS:', nomes: '' }]);
  });

  it('separa e junta nomes no padrão "NOME - NOME"', () => {
    expect(separarNomes('AMARAL* - W. SANTOS – SILVA JUNIOR')).toEqual(['AMARAL*', 'W. SANTOS', 'SILVA JUNIOR']);
    expect(juntarNomes(['REIS', ' BRASIL ', ''])).toBe('REIS - BRASIL');
  });

  it('valida e gera o PDF com o nome do arquivo', () => {
    const dados = aditamentoSchema.parse({ numero: 199, data: '2026-12-01', conteudo: novoConteudo('2026-12-01') });
    const { doc, nomeArquivo } = montarPdfAditamento(dados);
    expect(nomeArquivo).toBe('-Adt Nr 199 - 1ª Cia de 1º DEZEMBRO de TERÇA-FEIRA.pdf');
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);
    expect(aditamentoSchema.safeParse({ ...dados, conteudo: { ...dados.conteudo, dias: [] } }).success).toBe(false);
  });
});
