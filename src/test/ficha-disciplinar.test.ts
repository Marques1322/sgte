import { describe, expect, it } from 'vitest';
import { agruparPorSemestre, isCbOuSd, limitesSemestre, militarSchema, nomeMilitar, noPeriodo, registroDisciplinarSchema, resumoFicha } from '@/features/workspace/ficha-disciplinar';
import { activeModule } from '@/features/workspace/modules';

const militarBase = {
  graduacao: 'sd', nome_completo: 'João da Silva', nome_guerra: 'Silva', numero: '123', identidade: '0123456789',
  subunidade: '1ª Cia', data_praca: '2025-03-01', comportamento: 'bom', ativo: true, observacoes: '',
};
const registroBase = {
  militar_id: '7f1d6f0e-2b0a-4c39-9c2e-0d6c1c8f4a11', data_fato: '2026-11-10', data_fim: null, dias: null,
  descricao: 'Atraso na formatura', boletim: 'BI nº 200', fatd_document_id: null,
};

describe('Ficha disciplinar', () => {
  it('aceita apenas cabos e soldados', () => {
    expect(militarSchema.safeParse(militarBase).success).toBe(true);
    expect(militarSchema.safeParse({ ...militarBase, graduacao: 'cb' }).success).toBe(true);
    for (const graduacao of ['3sgt', 'sgt', 'st', 'ten', '']) {
      const result = militarSchema.safeParse({ ...militarBase, graduacao });
      expect(result.success).toBe(false);
    }
    expect(isCbOuSd('cb')).toBe(true);
    expect(isCbOuSd('3sgt')).toBe(false);
  });

  it('exige dias somente para impedimento, detenção e prisão', () => {
    expect(registroDisciplinarSchema.safeParse({ ...registroBase, tipo: 'advertencia' }).success).toBe(true);
    expect(registroDisciplinarSchema.safeParse({ ...registroBase, tipo: 'advertencia', dias: 2 }).success).toBe(false);
    expect(registroDisciplinarSchema.safeParse({ ...registroBase, tipo: 'detencao' }).success).toBe(false);
    expect(registroDisciplinarSchema.safeParse({ ...registroBase, tipo: 'detencao', dias: 4 }).success).toBe(true);
    expect(registroDisciplinarSchema.safeParse({ ...registroBase, tipo: 'prisao', dias: 31 }).success).toBe(false);
  });

  it('resume punições, dias e méritos', () => {
    expect(resumoFicha([
      { tipo: 'advertencia', dias: null }, { tipo: 'detencao', dias: 4 }, { tipo: 'impedimento', dias: 2 }, { tipo: 'elogio', dias: null },
      { tipo: 'ferias', dias: null }, { tipo: 'curso', dias: null },
    ])).toEqual({ punicoes: 3, meritos: 1, alteracoes: 2, diasRestricao: 6 });
  });

  it('monta o nome com a graduação', () => {
    expect(nomeMilitar({ graduacao: 'cb', numero: '045', nome_guerra: 'Souza' })).toBe('Cb 045 Souza');
    expect(nomeMilitar({ graduacao: 'sd', numero: '', nome_guerra: 'Lima' })).toBe('Sd Lima');
  });

  it('aceita alterações com período e recusa fim antes do início', () => {
    expect(registroDisciplinarSchema.safeParse({ ...registroBase, tipo: 'ferias', data_fim: '2026-12-10' }).success).toBe(true);
    expect(registroDisciplinarSchema.safeParse({ ...registroBase, tipo: 'ferias', data_fim: '2026-11-01' }).success).toBe(false);
  });

  it('filtra e agrupa o histórico por semestre', () => {
    const historico = [
      { id: 'a', data_fato: '2026-03-05', data_fim: null },
      { id: 'b', data_fato: '2026-06-20', data_fim: '2026-07-15' },
      { id: 'c', data_fato: '2026-09-01', data_fim: null },
      { id: 'd', data_fato: '2025-11-30', data_fim: null },
    ];
    const { inicio, fim } = limitesSemestre('2026-2');
    expect(noPeriodo(historico, inicio, fim).map(r => r.id)).toEqual(['b', 'c']);
    expect(agruparPorSemestre(historico).map(g => [g.label, g.itens.map(r => r.id)])).toEqual([
      ['2º semestre de 2026', ['c']],
      ['1º semestre de 2026', ['b', 'a']],
      ['2º semestre de 2025', ['d']],
    ]);
  });

  it('marca a aba ativa no menu', () => {
    expect(activeModule('/ficha-disciplinar')?.key).toBe('ficha-disciplinar');
  });
});
