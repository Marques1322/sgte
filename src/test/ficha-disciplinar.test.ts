import { describe, expect, it } from 'vitest';
import { isCbOuSd, militarSchema, nomeMilitar, registroDisciplinarSchema, resumoFicha } from '@/features/workspace/ficha-disciplinar';
import { activeModule } from '@/features/workspace/modules';

const militarBase = {
  graduacao: 'sd', nome_completo: 'João da Silva', nome_guerra: 'Silva', numero: '123', identidade: '0123456789',
  subunidade: '1ª Cia', data_praca: '2025-03-01', comportamento: 'bom', ativo: true, observacoes: '',
};
const registroBase = {
  militar_id: '7f1d6f0e-2b0a-4c39-9c2e-0d6c1c8f4a11', data_fato: '2026-11-10', dias: null,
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
    ])).toEqual({ punicoes: 3, meritos: 1, diasRestricao: 6 });
  });

  it('monta o nome com a graduação', () => {
    expect(nomeMilitar({ graduacao: 'cb', numero: '045', nome_guerra: 'Souza' })).toBe('Cb 045 Souza');
    expect(nomeMilitar({ graduacao: 'sd', numero: '', nome_guerra: 'Lima' })).toBe('Sd Lima');
  });

  it('marca a aba ativa no menu', () => {
    expect(activeModule('/ficha-disciplinar')?.key).toBe('ficha-disciplinar');
  });
});
