import { describe, expect, it } from 'vitest';
import { novoConteudo } from '@/features/workspace/aditamento';
import {
  escalaDoDia, nomeArquivoPernoite, pernoiteDaEscala, pernoiteSchema, pernoiteVazio, punidosNoDia, quantidade, tituloPernoite, totalPernoite,
} from '@/features/workspace/pernoite';
import { montarPdfPernoite } from '@/features/workspace/pernoite-pdf';

// Escala do dia 21/11/2026 como publicada no Adt Nr 192.
const externo21 = [
  { funcao: 'Cb Gda Quartel', graduacao: 'Cb', nomes: 'GIOVANNI' },
  { funcao: 'Sd Gda Vila Militar', graduacao: 'Sd', nomes: 'RIBEIRO - SALLES' },
  { funcao: 'Sd Gda Quartel', graduacao: 'Sd', nomes: 'ALEX SOUZA - RONALDE - FUENTES - CORDEIRO - HARYSON' },
];
const interno21 = [
  { funcao: 'Sgt Dia', graduacao: 'Sgt', nomes: 'LIRA' },
  { funcao: 'Cb Dia', graduacao: 'Cb', nomes: 'ARTUR' },
  { funcao: 'Permanência', graduacao: 'Sd', nomes: 'MALAQUIAS' },
];

describe('Pernoite', () => {
  it('nomeia como nos modelos', () => {
    expect(nomeArquivoPernoite('2026-11-21')).toBe('Pern- 21 DE NOVEMBRO DE 2026');
    expect(nomeArquivoPernoite('2026-12-01')).toBe('Pern- 1º DEZEMBRO DE 2026');
    expect(tituloPernoite('2026-11-21')).toBe('Pernoite para o dia 21 DE NOVEMBRO DE 2026 (SÁBADO)');
    expect(tituloPernoite('2026-12-01')).toBe('Pernoite para o dia 1º DE DEZEMBRO DE 2026 (TERÇA-FEIRA)');
  });

  it('distribui a escala do dia nas linhas do pernoite', () => {
    const p = pernoiteDaEscala(externo21, interno21);
    expect(p).toEqual({
      sgtDia: 'LIRA', caboDia: 'ARTUR', plantao: 'MALAQUIAS',
      sargentos: '', cabos: 'GIOVANNI', soldados: 'RIBEIRO - SALLES - ALEX SOUZA - RONALDE - FUENTES - CORDEIRO - HARYSON',
    });
    expect(totalPernoite({ ...pernoiteVazio(), ...p })).toBe(11);
  });

  it('acha a escala no aditamento que traz a data (sexta cobre sábado a segunda)', () => {
    const sexta = novoConteudo('2026-11-20');
    sexta.dias[0]!.interno = interno21.map(l => ({ ...l }));
    const lista = [
      { numero: 191, data: '2026-11-17', conteudo: novoConteudo('2026-11-17') },
      { numero: 192, data: '2026-11-20', conteudo: sexta },
    ];
    expect(escalaDoDia(lista, '2026-11-21')?.numero).toBe(192);
    expect(escalaDoDia(lista, '2026-11-23')?.numero).toBe(192);
    expect(escalaDoDia(lista, '2026-11-18')?.numero).toBe(191);
    expect(escalaDoDia(lista, '2026-12-25')).toBeNull();
  });

  it('lista os punidos que cumprem no dia', () => {
    const militares = [{ id: 'a', nome_guerra: 'Edilton' }, { id: 'b', nome_guerra: 'Peres' }, { id: 'c', nome_guerra: 'Raiman' }];
    const registros = [
      { militar_id: 'a', tipo: 'impedimento', data_fato: '2025-12-19', data_fim: '2025-12-21', dias: 2 },
      { militar_id: 'b', tipo: 'detencao', data_fato: '2025-12-19', data_fim: null, dias: 2 },
      { militar_id: 'c', tipo: 'impedimento', data_fato: '2025-12-10', data_fim: null, dias: 2 },
    ];
    expect(punidosNoDia(registros, militares, '2025-12-20')).toEqual({ presos: '', detidos: 'PERES', impedidos: 'EDILTON' });
    expect(punidosNoDia(registros, militares, '2025-12-21')).toEqual({ presos: '', detidos: '', impedidos: 'EDILTON' });
  });

  it('conta nomes e gera o PDF', () => {
    expect(quantidade('BRAGA* - FUENTES - ALEIXO')).toBe(3);
    expect(quantidade('')).toBe(0);
    const dados = pernoiteSchema.parse({ data: '2026-12-01', conteudo: { ...pernoiteVazio(), sgtDia: 'ANA BERNADO' } });
    const { nomeArquivo, doc } = montarPdfPernoite(dados);
    expect(nomeArquivo).toBe('Pern- 1º DEZEMBRO DE 2026.pdf');
    expect(doc.getNumberOfPages()).toBe(1);
  });
});
