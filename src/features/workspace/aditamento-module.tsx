import { useState } from 'react';
import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { CalendarPlus, Download, FilePlus2, FileText, Plus, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { canWrite, dateLabel, today } from './domain';
import {
  aditamentoSchema, funcoesExterno, funcoesInterno, graduacaoDaFuncao, lerConteudo, nomeArquivoAditamento, novoConteudo,
  proximoNumero, somarDias, tituloDiaServico, type AditamentoRow, type BlocoExtra, type ConteudoAditamento, type DiaEscala, type LinhaEscala,
} from './aditamento';
import { deleteAditamento, saveAditamento } from './aditamento.functions';
import { aditamentosOptions, type Workspace } from './queries';
import { getModule } from './modules';
import { SetupUnit } from './setup-unit';
import { SectionTitle, Shell } from './shell';

type Formulario = { id?: string; numero: number; data: string; conteudo: ConteudoAditamento };

function mensagemErro(error: unknown, padrao: string) {
  if (error instanceof Error && !error.message.startsWith('[')) return error.message;
  return padrao;
}

function formularioNovo(aditamentos: AditamentoRow[], data = today()): Formulario {
  const ultimo = aditamentos[0];
  return { numero: proximoNumero(aditamentos, data), data, conteudo: novoConteudo(data, ultimo ? lerConteudo(ultimo.conteudo) : null) };
}

async function baixar(dados: { numero: number; data: string; conteudo: ConteudoAditamento }) {
  const { baixarPdfAditamento } = await import('./aditamento-pdf');
  return baixarPdfAditamento(dados);
}

function TabelaEscala({ titulo, linhas, sugestoes, lista, onChange, editable }: {
  titulo: string; linhas: LinhaEscala[]; sugestoes: LinhaEscala[]; lista: string; onChange: (linhas: LinhaEscala[]) => void; editable: boolean;
}) {
  const alterar = (i: number, campo: keyof LinhaEscala, valor: string) => onChange(linhas.map((l, j) => {
    if (j !== i) return l;
    if (campo === 'funcao') {
      const graduacao = graduacaoDaFuncao(valor);
      return { ...l, funcao: valor, graduacao: graduacao ?? l.graduacao };
    }
    return { ...l, [campo]: valor };
  }));
  return (
    <div className="space-y-2">
      <h4 className="text-xs font-bold uppercase tracking-wide">{titulo}</h4>
      <datalist id={lista}>{sugestoes.map(s => <option key={s.funcao} value={s.funcao}/>)}</datalist>
      <div className="overflow-x-auto rounded-md border border-border">
        <table className="w-full min-w-[620px] text-sm">
          <thead className="bg-secondary/60 text-left text-xs text-muted-foreground">
            <tr><th className="w-[24%] px-2 py-1.5 font-semibold">Função</th><th className="w-[11%] px-2 py-1.5 font-semibold">Grad</th><th className="px-2 py-1.5 font-semibold">Nomes (separe com " - ")</th><th className="w-9"/></tr>
          </thead>
          <tbody>
            {linhas.map((l, i) => (
              <tr key={i} className="border-t border-border">
                <td className="p-1"><input className="field h-9" list={lista} aria-label="Função" value={l.funcao} disabled={!editable} onChange={e => alterar(i, 'funcao', e.target.value)}/></td>
                <td className="p-1"><input className="field h-9" aria-label="Graduação" value={l.graduacao} disabled={!editable} onChange={e => alterar(i, 'graduacao', e.target.value)}/></td>
                <td className="p-1"><input className="field h-9 uppercase" aria-label={`Nomes - ${l.funcao}`} placeholder="NOME - NOME - NOME" value={l.nomes} disabled={!editable} onChange={e => alterar(i, 'nomes', e.target.value)}/></td>
                <td className="p-1 text-center">{editable && <Button type="button" size="icon" variant="ghost" aria-label="Remover linha" title="Remover linha" onClick={() => onChange(linhas.filter((_, j) => j !== i))}><X/></Button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editable && <Button type="button" size="sm" variant="outline" onClick={() => onChange([...linhas, { funcao: '', graduacao: '', nomes: '' }])}><Plus/>Linha</Button>}
    </div>
  );
}

function Blocos({ titulo, blocos, onChange, editable, exemplo }: { titulo: string; blocos: BlocoExtra[]; onChange: (b: BlocoExtra[]) => void; editable: boolean; exemplo: string }) {
  const alterar = (i: number, campo: keyof BlocoExtra, valor: string) => onChange(blocos.map((b, j) => (j === i ? { ...b, [campo]: valor } : b)));
  return (
    <div className="space-y-2">
      <h4 className="text-xs font-bold uppercase tracking-wide">{titulo}</h4>
      {blocos.map((b, i) => (
        <div key={i} className="grid gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto]">
          <input className="field h-9" aria-label="Título do bloco" placeholder={exemplo} value={b.titulo} disabled={!editable} onChange={e => alterar(i, 'titulo', e.target.value)}/>
          <input className="field h-9 uppercase" aria-label="Nomes do bloco" placeholder="SD EV NOME - SD EP NOME" value={b.nomes} disabled={!editable} onChange={e => alterar(i, 'nomes', e.target.value)}/>
          {editable && <Button type="button" size="icon" variant="ghost" aria-label="Remover bloco" title="Remover bloco" onClick={() => onChange(blocos.filter((_, j) => j !== i))}><X/></Button>}
        </div>
      ))}
      {editable && <Button type="button" size="sm" variant="outline" onClick={() => onChange([...blocos, { titulo: '', nomes: '' }])}><Plus/>Bloco</Button>}
    </div>
  );
}

function DiaServico({ dia, indice, onChange, onRemove, editable }: { dia: DiaEscala; indice: number; onChange: (d: DiaEscala) => void; onRemove?: (() => void) | undefined; editable: boolean }) {
  return (
    <section className="panel p-4">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-bold">{tituloDiaServico(dia.data)}</p>
        </div>
        <div className="flex items-end gap-2">
          <div className="form-field">
            <label htmlFor={`dia-${indice}`} className="text-xs">Data do serviço</label>
            <input id={`dia-${indice}`} type="date" className="field h-9 w-auto" value={dia.data} disabled={!editable} onChange={e => e.target.value && onChange({ ...dia, data: e.target.value })}/>
          </div>
          {editable && onRemove && <Button type="button" size="sm" variant="ghost" onClick={onRemove}><Trash2 className="text-destructive"/>Remover dia</Button>}
        </div>
      </div>
      <div className="space-y-4">
        <TabelaEscala titulo="Serviço externo" linhas={dia.externo} sugestoes={funcoesExterno} lista="funcoes-externo" editable={editable} onChange={externo => onChange({ ...dia, externo })}/>
        <TabelaEscala titulo="Serviço interno" linhas={dia.interno} sugestoes={funcoesInterno} lista="funcoes-interno" editable={editable} onChange={interno => onChange({ ...dia, interno })}/>
        <Blocos titulo="Outros deste dia (COP, apoios…)" exemplo="COP CATRIMANI II:" blocos={dia.extras} editable={editable} onChange={extras => onChange({ ...dia, extras })}/>
      </div>
    </section>
  );
}

function Historico({ aditamentos, podeExcluir, editable, onAbrir }: { aditamentos: AditamentoRow[]; podeExcluir: boolean; editable: boolean; onAbrir: (a: AditamentoRow) => void }) {
  const cache = useQueryClient();
  const [ocupado, setOcupado] = useState<string | null>(null);
  async function baixarSalvo(a: AditamentoRow) {
    const conteudo = lerConteudo(a.conteudo);
    if (!conteudo) { toast.error('Conteúdo deste aditamento está em formato inválido.'); return; }
    setOcupado(a.id);
    try { await baixar({ numero: a.numero, data: a.data, conteudo }); } finally { setOcupado(null); }
  }
  async function excluir(a: AditamentoRow) {
    if (!window.confirm(`Excluir o Adt Nr ${a.numero} de ${dateLabel(a.data)}? A exclusão fica registrada na auditoria.`)) return;
    setOcupado(a.id);
    try {
      await deleteAditamento({ data: { id: a.id } });
      await cache.invalidateQueries({ queryKey: ['aditamentos'] });
      toast.success('Aditamento excluído.');
    } catch (error) {
      toast.error(mensagemErro(error, 'Não foi possível excluir.'));
    } finally {
      setOcupado(null);
    }
  }
  return (
    <section className="panel h-fit" aria-label="Aditamentos gerados">
      <div className="panel-heading"><h2>Aditamentos gerados</h2><span className="text-xs text-muted-foreground">{aditamentos.length}</span></div>
      {aditamentos.length ? (
        <ul className="max-h-[75vh] overflow-y-auto">
          {aditamentos.map(a => (
            <li key={a.id} className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold">Adt Nr {a.numero}</p>
                <p className="truncate text-xs text-muted-foreground" title={nomeArquivoAditamento(a.numero, a.data)}>{dateLabel(a.data)}</p>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button size="icon" variant="ghost" aria-label={`Baixar PDF do Adt Nr ${a.numero}`} title="Baixar PDF" disabled={ocupado === a.id} onClick={() => baixarSalvo(a)}><Download/></Button>
                {editable && <Button size="icon" variant="ghost" aria-label={`Abrir Adt Nr ${a.numero}`} title="Abrir para editar" onClick={() => onAbrir(a)}><FileText/></Button>}
                {podeExcluir && <Button size="icon" variant="ghost" aria-label={`Excluir Adt Nr ${a.numero}`} title="Excluir" disabled={ocupado === a.id} onClick={() => excluir(a)}><Trash2 className="text-destructive"/></Button>}
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="px-4 py-6 text-center text-sm text-muted-foreground">Nenhum aditamento gerado ainda.</p>}
    </section>
  );
}

export function AditamentoModule({ workspace }: { workspace: Workspace }) {
  if (!workspace.unit) return <SetupUnit workspace={workspace}/>;
  return <AditamentoConteudo workspace={workspace}/>;
}

function AditamentoConteudo({ workspace }: { workspace: Workspace }) {
  const { data: aditamentos } = useSuspenseQuery(aditamentosOptions);
  const [form, setForm] = useState<Formulario>(() => formularioNovo(aditamentos));
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState('');
  const cache = useQueryClient();
  const editable = canWrite(workspace.role);
  const podeExcluir = workspace.role === 'administrador' || workspace.role === 'chefe';
  const { label, description } = getModule('aditamento');

  const conteudo = form.conteudo;
  const setConteudo = (parcial: Partial<ConteudoAditamento>) => setForm(f => ({ ...f, conteudo: { ...f.conteudo, ...parcial } }));
  const setDia = (i: number, dia: DiaEscala) => setConteudo({ dias: conteudo.dias.map((d, j) => (j === i ? dia : d)) });

  function mudarData(data: string) {
    if (!data) return;
    setForm(f => {
      if (f.id) return { ...f, data };
      // Novo aditamento: renumera e refaz os dias de serviço a partir da nova data, mantendo os nomes já digitados.
      const base = novoConteudo(data, f.conteudo);
      const dias = base.dias.map((d, i) => (f.conteudo.dias[i] ? { ...f.conteudo.dias[i], data: d.data } : d));
      return { ...f, data, numero: proximoNumero(aditamentos, data), conteudo: { ...f.conteudo, dias } };
    });
  }

  function novo() {
    setErro('');
    setForm(formularioNovo(aditamentos));
  }

  function abrir(a: AditamentoRow) {
    const c = lerConteudo(a.conteudo);
    if (!c) { toast.error('Conteúdo deste aditamento está em formato inválido.'); return; }
    setErro('');
    setForm({ id: a.id, numero: a.numero, data: a.data, conteudo: c });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function gerar() {
    setBusy(true);
    setErro('');
    try {
      const dados = aditamentoSchema.parse(form);
      const salvo = await saveAditamento({ data: dados });
      await cache.invalidateQueries({ queryKey: ['aditamentos'] });
      setForm(f => ({ ...f, id: salvo.id }));
      const arquivo = await baixar({ numero: dados.numero, data: dados.data, conteudo: dados.conteudo });
      toast.success(`Aditamento salvo e baixado: ${arquivo}`);
    } catch (error) {
      setErro(mensagemErro(error, 'Verifique o número, a data e quem assina.'));
    } finally {
      setBusy(false);
    }
  }

  const nomeArquivo = `${nomeArquivoAditamento(form.numero || 0, form.data)}.pdf`;

  return (
    <Shell workspace={workspace} title={label}>
      <SectionTitle
        title={label}
        description={description}
        action={editable && <Button variant="outline" onClick={novo}><FilePlus2/>Novo aditamento</Button>}
      />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-4">
          <section className="panel p-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="form-field w-28">
                <label htmlFor="adt-numero">Nr</label>
                <input id="adt-numero" type="number" min={1} className="field" value={form.numero || ''} disabled={!editable} onChange={e => setForm(f => ({ ...f, numero: Number(e.target.value) }))}/>
              </div>
              <div className="form-field">
                <label htmlFor="adt-data">Data do aditamento</label>
                <input id="adt-data" type="date" className="field w-auto" value={form.data} disabled={!editable} onChange={e => mudarData(e.target.value)}/>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs text-muted-foreground">{form.id ? 'Editando aditamento salvo' : 'Nome do arquivo'}</p>
                <p className="truncate text-sm font-semibold" title={nomeArquivo}>{nomeArquivo}</p>
              </div>
              {editable && <Button onClick={gerar} disabled={busy}><Download/>{busy ? 'Gerando…' : 'Gerar PDF'}</Button>}
            </div>
            {erro && <p role="alert" className="mt-3 text-sm text-destructive">{erro}</p>}
          </section>

          <h3 className="pt-2 text-sm font-bold">1ª PARTE – ESCALA DE SERVIÇO</h3>
          {conteudo.dias.map((dia, i) => (
            <DiaServico key={i} dia={dia} indice={i} editable={editable}
              onChange={d => setDia(i, d)}
              onRemove={conteudo.dias.length > 1 ? () => setConteudo({ dias: conteudo.dias.filter((_, j) => j !== i) }) : undefined}/>
          ))}
          {editable && conteudo.dias.length < 7 && <Button variant="outline" onClick={() => {
            const ultimo = conteudo.dias[conteudo.dias.length - 1];
            const data = ultimo ? somarDias(ultimo.data, 1) : somarDias(form.data, 1);
            const modelo = ultimo ?? novoConteudo(form.data).dias[0]!;
            setConteudo({ dias: [...conteudo.dias, { data, externo: modelo.externo.map(l => ({ ...l, nomes: '' })), interno: modelo.interno.map(l => ({ ...l, nomes: '' })), extras: modelo.extras.map(b => ({ ...b, nomes: '' })) }] });
          }}><CalendarPlus/>Adicionar dia de serviço</Button>}

          <section className="panel p-4">
            <Blocos titulo="Ao final da escala (sobreaviso, apoios…)" exemplo="APOIO AO ZOOLÓGICO 07:30h PRONTOS:" blocos={conteudo.extras} editable={editable} onChange={extras => setConteudo({ extras })}/>
          </section>

          <section className="panel grid gap-4 p-4">
            <div className="form-field">
              <label htmlFor="adt-instrucao">2ª PARTE – INSTRUÇÃO (uma linha por item)</label>
              <textarea id="adt-instrucao" className="field h-28" value={conteudo.instrucao} disabled={!editable} onChange={e => setConteudo({ instrucao: e.target.value })}/>
            </div>
            <div className="form-field">
              <label htmlFor="adt-gerais">3ª PARTE – ASSUNTOS GERAIS E ADMINISTRATIVOS</label>
              <textarea id="adt-gerais" className="field h-20" value={conteudo.assuntosGerais} disabled={!editable} onChange={e => setConteudo({ assuntosGerais: e.target.value })}/>
            </div>
            <div className="form-field">
              <label htmlFor="adt-justica">4ª PARTE – JUSTIÇA E DISCIPLINA</label>
              <textarea id="adt-justica" className="field h-32" value={conteudo.justica} disabled={!editable} onChange={e => setConteudo({ justica: e.target.value })}/>
              <p className="text-[11px] text-muted-foreground">Deixe "S/A" quando não houver publicação.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="form-field">
                <label htmlFor="adt-assinatura">Assinatura (nome – posto)</label>
                <input id="adt-assinatura" className="field" value={conteudo.assinaturaNome} disabled={!editable} onChange={e => setConteudo({ assinaturaNome: e.target.value })}/>
              </div>
              <div className="form-field">
                <label htmlFor="adt-funcao">Função</label>
                <input id="adt-funcao" className="field" value={conteudo.assinaturaFuncao} disabled={!editable} onChange={e => setConteudo({ assinaturaFuncao: e.target.value })}/>
              </div>
            </div>
          </section>

          {editable && <div className="flex justify-end"><Button onClick={gerar} disabled={busy}><Download/>{busy ? 'Gerando…' : 'Gerar PDF'}</Button></div>}
        </div>
        <Historico aditamentos={aditamentos} podeExcluir={podeExcluir} editable={editable} onAbrir={abrir}/>
      </div>
    </Shell>
  );
}
