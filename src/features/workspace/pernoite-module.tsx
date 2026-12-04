import { useState } from 'react';
import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { Download, FileText, RefreshCw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { canWrite, dateLabel, today } from './domain';
import {
  escalaDoDia, lerPernoite, linhasPernoite, nomeArquivoPernoite, pernoiteDaEscala, pernoiteSchema, pernoiteVazio, punidosNoDia,
  quantidade, tituloPernoite, totalPernoite, type ConteudoPernoite, type PernoiteRow,
} from './pernoite';
import { deletePernoite, savePernoite } from './pernoite.functions';
import { pernoitesOptions, type Workspace } from './queries';
import { getModule } from './modules';
import { SetupUnit } from './setup-unit';
import { SectionTitle, Shell } from './shell';

type Formulario = { id?: string; data: string; conteudo: ConteudoPernoite; origem: string };

function mensagemErro(error: unknown, padrao: string) {
  return error instanceof Error && !error.message.startsWith('[') ? error.message : padrao;
}

async function baixar(dados: { data: string; conteudo: ConteudoPernoite }) {
  const { baixarPdfPernoite } = await import('./pernoite-pdf');
  return baixarPdfPernoite(dados);
}

/** Abre o pernoite salvo da data ou monta um novo a partir da escala do aditamento e da ficha disciplinar. */
function montarFormulario(dados: {
  pernoites: PernoiteRow[];
  aditamentos: Parameters<typeof escalaDoDia>[0];
  punicoes: Parameters<typeof punidosNoDia>[0];
  militares: Parameters<typeof punidosNoDia>[1];
}, data: string, ignorarSalvo = false): Formulario {
  const salvo = dados.pernoites.find(p => p.data === data);
  const conteudoSalvo = salvo ? lerPernoite(salvo.conteudo) : null;
  if (salvo && conteudoSalvo && !ignorarSalvo) return { id: salvo.id, data, conteudo: conteudoSalvo, origem: 'Pernoite já salvo para esta data.' };
  const anterior = dados.pernoites.map(p => lerPernoite(p.conteudo)).find(Boolean) ?? null;
  const base = { ...pernoiteVazio(conteudoSalvo ?? anterior), ...punidosNoDia(dados.punicoes, dados.militares, data) };
  const escala = escalaDoDia(dados.aditamentos, data);
  const formulario = (conteudo: ConteudoPernoite, origem: string): Formulario => (salvo ? { id: salvo.id, data, conteudo, origem } : { data, conteudo, origem });
  if (!escala) return formulario(base, 'Nenhum aditamento traz a escala desta data. Preencha os nomes manualmente.');
  return formulario(
    { ...base, ...pernoiteDaEscala(escala.dia.externo, escala.dia.interno) },
    `Preenchido com a escala do Adt Nr ${escala.numero} de ${dateLabel(escala.dataAditamento)}. Confira antes de gerar.`,
  );
}

function Historico({ pernoites, editable, podeExcluir, onAbrir }: { pernoites: PernoiteRow[]; editable: boolean; podeExcluir: boolean; onAbrir: (data: string) => void }) {
  const cache = useQueryClient();
  const [ocupado, setOcupado] = useState<string | null>(null);
  async function excluir(p: PernoiteRow) {
    if (!window.confirm(`Excluir o pernoite de ${dateLabel(p.data)}? A exclusão fica registrada na auditoria.`)) return;
    setOcupado(p.id);
    try {
      await deletePernoite({ data: { id: p.id } });
      await cache.invalidateQueries({ queryKey: ['pernoites'] });
      toast.success('Pernoite excluído.');
    } catch (error) {
      toast.error(mensagemErro(error, 'Não foi possível excluir.'));
    } finally {
      setOcupado(null);
    }
  }
  return (
    <section className="panel h-fit" aria-label="Pernoites gerados">
      <div className="panel-heading"><h2>Pernoites gerados</h2><span className="text-xs text-muted-foreground">{pernoites.length}</span></div>
      {pernoites.length ? (
        <ul className="max-h-[75vh] overflow-y-auto">
          {pernoites.map(p => {
            const c = lerPernoite(p.conteudo);
            return (
              <li key={p.id} className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{dateLabel(p.data)}</p>
                  <p className="truncate text-xs text-muted-foreground">{c ? `Total ${totalPernoite(c)}` : 'Conteúdo inválido'}</p>
                </div>
                <div className="flex shrink-0 gap-1">
                  {c && <Button size="icon" variant="ghost" aria-label={`Baixar pernoite de ${dateLabel(p.data)}`} title="Baixar PDF" onClick={() => baixar({ data: p.data, conteudo: c })}><Download/></Button>}
                  {editable && <Button size="icon" variant="ghost" aria-label={`Abrir pernoite de ${dateLabel(p.data)}`} title="Abrir para editar" onClick={() => onAbrir(p.data)}><FileText/></Button>}
                  {podeExcluir && <Button size="icon" variant="ghost" aria-label={`Excluir pernoite de ${dateLabel(p.data)}`} title="Excluir" disabled={ocupado === p.id} onClick={() => excluir(p)}><Trash2 className="text-destructive"/></Button>}
                </div>
              </li>
            );
          })}
        </ul>
      ) : <p className="px-4 py-6 text-center text-sm text-muted-foreground">Nenhum pernoite gerado ainda.</p>}
    </section>
  );
}

export function PernoiteModule({ workspace }: { workspace: Workspace }) {
  if (!workspace.unit) return <SetupUnit workspace={workspace}/>;
  return <PernoiteConteudo workspace={workspace}/>;
}

function PernoiteConteudo({ workspace }: { workspace: Workspace }) {
  const { data: dados } = useSuspenseQuery(pernoitesOptions);
  const [form, setForm] = useState<Formulario>(() => montarFormulario(dados, today()));
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState('');
  const cache = useQueryClient();
  const editable = canWrite(workspace.role);
  const podeExcluir = workspace.role === 'administrador' || workspace.role === 'chefe';
  const { label, description } = getModule('pernoite');
  const c = form.conteudo;
  const set = (parcial: Partial<ConteudoPernoite>) => setForm(f => ({ ...f, conteudo: { ...f.conteudo, ...parcial } }));

  function irPara(data: string) {
    if (!data) return;
    setErro('');
    setForm(montarFormulario(dados, data));
  }

  async function gerar() {
    setBusy(true);
    setErro('');
    try {
      const entrada = pernoiteSchema.parse({ id: form.id, data: form.data, conteudo: form.conteudo });
      if (dados.pendente) {
        const arquivo = await baixar({ data: entrada.data, conteudo: entrada.conteudo });
        toast.success(`PDF baixado: ${arquivo} (não salvo: banco pendente)`);
        return;
      }
      const salvo = await savePernoite({ data: entrada });
      await cache.invalidateQueries({ queryKey: ['pernoites'] });
      setForm(f => ({ ...f, id: salvo.id }));
      const arquivo = await baixar({ data: entrada.data, conteudo: entrada.conteudo });
      toast.success(`Pernoite salvo e baixado: ${arquivo}`);
    } catch (error) {
      setErro(mensagemErro(error, 'Verifique os campos do pernoite.'));
    } finally {
      setBusy(false);
    }
  }

  const grupos = [
    { titulo: 'Em forma', linhas: linhasPernoite.filter(l => l.grupo === 'forma') },
    { titulo: 'Outros destinos', linhas: linhasPernoite.filter(l => l.grupo === 'outros') },
    { titulo: 'Punidos', linhas: linhasPernoite.filter(l => l.grupo === 'punidos') },
  ];

  return (
    <Shell workspace={workspace} title={label}>
      <SectionTitle title={label} description={description}/>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-4">
          <section className="panel p-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="form-field">
                <label htmlFor="pern-data">Pernoite para o dia</label>
                <input id="pern-data" type="date" className="field w-auto" value={form.data} onChange={e => irPara(e.target.value)}/>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs text-muted-foreground">Nome do arquivo</p>
                <p className="truncate text-sm font-semibold">{nomeArquivoPernoite(form.data)}.pdf</p>
              </div>
              {editable && <Button variant="outline" onClick={() => { setErro(''); setForm(montarFormulario(dados, form.data, true)); }} title="Descarta as alterações e preenche de novo com a escala do aditamento"><RefreshCw/>Puxar da escala</Button>}
              {editable && <Button onClick={gerar} disabled={busy}><Download/>{busy ? 'Gerando…' : 'Gerar PDF'}</Button>}
            </div>
            <p className="mt-3 text-sm font-semibold">{tituloPernoite(form.data)}</p>
            <p className="mt-1 text-xs text-muted-foreground">{form.origem}</p>
            {erro && <p role="alert" className="mt-3 text-sm text-destructive">{erro}</p>}
          </section>

          {dados.pendente && <section role="status" className="rounded-md border border-[var(--warning)] bg-[var(--warning-soft)] p-4 text-sm">
            <p className="font-semibold">Falta criar a tabela de pernoites no banco.</p>
            <p className="mt-1">{dados.pendente} Enquanto isso, dá para montar e baixar o PDF, mas ele não fica salvo no histórico.</p>
          </section>}

          {grupos.map(g => (
            <section key={g.titulo} className="panel p-4">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wide">{g.titulo}</h3>
              <div className="space-y-2">
                {g.linhas.map(l => (
                  <div key={l.campo} className="grid items-center gap-2 sm:grid-cols-[150px_minmax(0,1fr)_44px]">
                    <label htmlFor={`pern-${l.campo}`} className="text-sm font-semibold">{l.rotulo || 'Punidos'} <span className="font-normal text-muted-foreground">· {l.tipo}</span></label>
                    <input id={`pern-${l.campo}`} className="field h-9 uppercase" placeholder="NOME - NOME - NOME" value={c[l.campo]} disabled={!editable} onChange={e => set({ [l.campo]: e.target.value })}/>
                    <span className="text-center text-sm font-bold" aria-label={`Quantidade ${l.tipo}`}>{quantidade(c[l.campo])}</span>
                  </div>
                ))}
              </div>
            </section>
          ))}

          <section className="panel grid gap-4 p-4 sm:grid-cols-3">
            <div className="rounded-md border border-border bg-secondary/40 p-3">
              <p className="text-xs text-muted-foreground">Total</p>
              <p className="text-2xl font-bold">{totalPernoite(c)}</p>
            </div>
            <div className="form-field">
              <label htmlFor="pern-ev">Estado efetivo – Soldados EV</label>
              <input id="pern-ev" type="number" min={0} className="field" value={c.soldadosEv} disabled={!editable} onChange={e => set({ soldadosEv: Number(e.target.value) || 0 })}/>
            </div>
            <div className="grid gap-2">
              <div className="form-field">
                <label htmlFor="pern-sgte">Sargenteante</label>
                <input id="pern-sgte" className="field" value={c.sargenteanteNome} disabled={!editable} onChange={e => set({ sargenteanteNome: e.target.value })}/>
              </div>
              <input aria-label="Função do sargenteante" className="field" value={c.sargenteanteFuncao} disabled={!editable} onChange={e => set({ sargenteanteFuncao: e.target.value })}/>
            </div>
          </section>

          {editable && <div className="flex justify-end"><Button onClick={gerar} disabled={busy}><Download/>{busy ? 'Gerando…' : 'Gerar PDF'}</Button></div>}
        </div>
        <Historico pernoites={dados.pernoites} editable={editable} podeExcluir={podeExcluir} onAbrir={irPara}/>
      </div>
    </Shell>
  );
}
