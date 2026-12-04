import { useState, type FormEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { Award, Gavel, IdCard, Pencil, Plus, Search, Trash2, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { canWrite, dateLabel } from './domain';
import {
  comportamentoLabel, comportamentos, exigeDias, graduacoes, militarSchema, nomeMilitar, registroDisciplinarSchema,
  resumoFicha, siglaGraduacao, tipoRegistro, tiposRegistro, type Militar, type RegistroDisciplinar,
} from './ficha-disciplinar';
import { deleteRegistroDisciplinar, saveMilitar, saveRegistroDisciplinar } from './ficha.functions';
import { fichaDisciplinarOptions, type Workspace } from './queries';
import { getModule } from './modules';
import { SetupUnit } from './setup-unit';
import { SectionTitle, Shell } from './shell';

const comportamentoTom: Record<string, string> = { excepcional: 'concluido', otimo: 'concluido', bom: 'em_andamento', insuficiente: 'proximo', mau: 'atrasado' };

function mensagemErro(error: unknown, padrao: string) {
  return error instanceof Error && !error.message.startsWith('[') ? error.message : padrao;
}
function texto(form: FormData, campo: string) {
  return String(form.get(campo) ?? '').trim();
}

function MilitarDialog({ militar, open, onOpenChange, onSaved }: { militar: Militar | null; open: boolean; onOpenChange: (open: boolean) => void; onSaved: (id: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const cache = useQueryClient();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    try {
      const data = militarSchema.parse({
        id: militar?.id,
        graduacao: texto(form, 'graduacao'),
        nome_completo: texto(form, 'nome_completo'),
        nome_guerra: texto(form, 'nome_guerra'),
        numero: texto(form, 'numero'),
        identidade: texto(form, 'identidade'),
        subunidade: texto(form, 'subunidade'),
        data_praca: texto(form, 'data_praca') || null,
        comportamento: texto(form, 'comportamento'),
        ativo: form.get('ativo') === 'on',
        observacoes: texto(form, 'observacoes'),
      });
      const saved = await saveMilitar({ data });
      await cache.invalidateQueries({ queryKey: ['ficha-disciplinar'] });
      toast.success(militar ? 'Dados do militar atualizados.' : 'Militar cadastrado.');
      onSaved(saved.id);
      onOpenChange(false);
    } catch (saveError) {
      setError(mensagemErro(saveError, 'Verifique os campos obrigatórios.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{militar ? 'Editar dados do militar' : 'Cadastrar militar'}</DialogTitle>
          <DialogDescription>A ficha disciplinar é exclusiva para cabos e soldados.</DialogDescription>
        </DialogHeader>
        <form key={militar?.id ?? 'novo'} onSubmit={submit} className="space-y-4">
          <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
            <div className="form-field">
              <label htmlFor="graduacao">Graduação</label>
              <select id="graduacao" name="graduacao" className="field" defaultValue={militar?.graduacao ?? 'sd'}>
                {graduacoes.map(g => <option key={g.code} value={g.code}>{g.label} ({g.sigla})</option>)}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="numero">Número</label>
              <input id="numero" name="numero" className="field" maxLength={20} defaultValue={militar?.numero ?? ''}/>
            </div>
            <div className="form-field sm:col-span-2">
              <label htmlFor="nome_completo">Nome completo</label>
              <input id="nome_completo" name="nome_completo" className="field" required maxLength={160} defaultValue={militar?.nome_completo ?? ''}/>
            </div>
            <div className="form-field">
              <label htmlFor="nome_guerra">Nome de guerra</label>
              <input id="nome_guerra" name="nome_guerra" className="field" required maxLength={60} defaultValue={militar?.nome_guerra ?? ''}/>
            </div>
            <div className="form-field">
              <label htmlFor="identidade">Identidade militar</label>
              <input id="identidade" name="identidade" className="field" maxLength={30} defaultValue={militar?.identidade ?? ''}/>
            </div>
            <div className="form-field">
              <label htmlFor="subunidade">Subunidade / pelotão</label>
              <input id="subunidade" name="subunidade" className="field" maxLength={80} defaultValue={militar?.subunidade ?? ''}/>
            </div>
            <div className="form-field">
              <label htmlFor="data_praca">Data de praça</label>
              <input id="data_praca" name="data_praca" type="date" className="field" defaultValue={militar?.data_praca ?? ''}/>
            </div>
            <div className="form-field">
              <label htmlFor="comportamento">Comportamento</label>
              <select id="comportamento" name="comportamento" className="field" defaultValue={militar?.comportamento ?? 'bom'}>
                {comportamentos.map(c => <option key={c.code} value={c.code}>{c.label}</option>)}
              </select>
            </div>
            <label className="flex items-center gap-2 self-end pb-2 text-sm font-semibold">
              <input type="checkbox" name="ativo" defaultChecked={militar?.ativo ?? true} className="size-4"/>
              Militar ativo na unidade
            </label>
            <div className="form-field sm:col-span-2">
              <label htmlFor="observacoes">Observações</label>
              <textarea id="observacoes" name="observacoes" className="field h-20" maxLength={2000} defaultValue={militar?.observacoes ?? ''}/>
            </div>
          </fieldset>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RegistroDialog({ militar, registro, fatds, open, onOpenChange }: { militar: Militar; registro: RegistroDisciplinar | null; fatds: Workspace['documents']; open: boolean; onOpenChange: (open: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [tipo, setTipo] = useState(registro?.tipo ?? 'advertencia');
  const cache = useQueryClient();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    try {
      const dias = texto(form, 'dias');
      const data = registroDisciplinarSchema.parse({
        id: registro?.id,
        militar_id: militar.id,
        tipo,
        data_fato: texto(form, 'data_fato'),
        dias: exigeDias(tipo) && dias ? Number(dias) : null,
        descricao: texto(form, 'descricao'),
        boletim: texto(form, 'boletim'),
        fatd_document_id: texto(form, 'fatd_document_id') || null,
      });
      await saveRegistroDisciplinar({ data });
      await cache.invalidateQueries({ queryKey: ['ficha-disciplinar'] });
      toast.success(registro ? 'Registro atualizado.' : 'Registro incluído na ficha.');
      onOpenChange(false);
    } catch (saveError) {
      setError(mensagemErro(saveError, exigeDias(tipo) ? 'Informe a data, a descrição e os dias (1 a 30).' : 'Informe a data e a descrição.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{registro ? 'Editar registro' : 'Novo registro na ficha'}</DialogTitle>
          <DialogDescription>{nomeMilitar(militar)}</DialogDescription>
        </DialogHeader>
        <form key={registro?.id ?? 'novo'} onSubmit={submit} className="space-y-4">
          <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
            <div className="form-field sm:col-span-2">
              <label htmlFor="tipo">Tipo</label>
              <select id="tipo" className="field" value={tipo} onChange={event => setTipo(event.target.value)}>
                <optgroup label="Punições">{tiposRegistro.filter(t => t.natureza === 'punicao').map(t => <option key={t.code} value={t.code}>{t.label}</option>)}</optgroup>
                <optgroup label="Méritos">{tiposRegistro.filter(t => t.natureza === 'merito').map(t => <option key={t.code} value={t.code}>{t.label}</option>)}</optgroup>
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="data_fato">Data</label>
              <input id="data_fato" name="data_fato" type="date" required className="field" defaultValue={registro?.data_fato ?? ''}/>
            </div>
            {exigeDias(tipo) && <div className="form-field">
              <label htmlFor="dias">Dias</label>
              <input id="dias" name="dias" type="number" min={1} max={30} required className="field" defaultValue={registro?.dias ?? ''}/>
            </div>}
            <div className="form-field">
              <label htmlFor="boletim">Publicação (BI nº)</label>
              <input id="boletim" name="boletim" className="field" maxLength={80} placeholder="Ex.: BI nº 045, de 12/03" defaultValue={registro?.boletim ?? ''}/>
            </div>
            <div className="form-field sm:col-span-2">
              <label htmlFor="fatd_document_id">FATD vinculada (opcional)</label>
              <select id="fatd_document_id" name="fatd_document_id" className="field" defaultValue={registro?.fatd_document_id ?? ''}>
                <option value="">Nenhuma</option>
                {fatds.map(f => <option key={f.id} value={f.id}>{f.control_number} — {f.subject.slice(0, 60)}</option>)}
              </select>
            </div>
            <div className="form-field sm:col-span-2">
              <label htmlFor="descricao">Descrição / motivo</label>
              <textarea id="descricao" name="descricao" required className="field h-24" maxLength={2000} defaultValue={registro?.descricao ?? ''}/>
            </div>
          </fieldset>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Salvando…' : 'Salvar registro'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Ficha({ militar, registros, workspace, onEditMilitar }: { militar: Militar; registros: RegistroDisciplinar[]; workspace: Workspace; onEditMilitar: () => void }) {
  const [registroAberto, setRegistroAberto] = useState<RegistroDisciplinar | 'novo' | null>(null);
  const [excluindo, setExcluindo] = useState<string | null>(null);
  const cache = useQueryClient();
  const editable = canWrite(workspace.role);
  const podeExcluir = workspace.role === 'administrador' || workspace.role === 'chefe';
  const resumo = resumoFicha(registros);
  const fatds = workspace.documents.filter(d => d.type_code === 'fatd');

  async function excluir(registro: RegistroDisciplinar) {
    if (!window.confirm(`Excluir o registro "${tipoRegistro(registro.tipo)?.label}" de ${dateLabel(registro.data_fato)}? A exclusão fica registrada na auditoria.`)) return;
    setExcluindo(registro.id);
    try {
      await deleteRegistroDisciplinar({ data: { id: registro.id } });
      await cache.invalidateQueries({ queryKey: ['ficha-disciplinar'] });
      toast.success('Registro excluído.');
    } catch (error) {
      toast.error(mensagemErro(error, 'Não foi possível excluir o registro.'));
    } finally {
      setExcluindo(null);
    }
  }

  return (
    <article className="panel">
      <div className="panel-heading flex-wrap">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold">{nomeMilitar(militar)}</h2>
            <span className={`status ${comportamentoTom[militar.comportamento] ?? ''}`}>Comportamento {comportamentoLabel(militar.comportamento)}</span>
            {!militar.ativo && <span className="status">Inativo</span>}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{militar.nome_completo}</p>
        </div>
        {editable && <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={onEditMilitar}><Pencil/>Editar dados</Button>
          <Button size="sm" onClick={() => setRegistroAberto('novo')}><Plus/>Novo registro</Button>
        </div>}
      </div>
      <div className="grid gap-4 border-b border-border px-6 py-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div><p className="text-xs text-muted-foreground">Graduação</p><p className="font-semibold">{graduacoes.find(g => g.code === militar.graduacao)?.label ?? siglaGraduacao(militar.graduacao)}</p></div>
        <div><p className="text-xs text-muted-foreground">Identidade</p><p className="font-semibold">{militar.identidade || '—'}</p></div>
        <div><p className="text-xs text-muted-foreground">Subunidade</p><p className="font-semibold">{militar.subunidade || '—'}</p></div>
        <div><p className="text-xs text-muted-foreground">Data de praça</p><p className="font-semibold">{dateLabel(militar.data_praca)}</p></div>
      </div>
      <div className="grid grid-cols-3 gap-3 px-6 py-4">
        <div className="rounded-md border border-border bg-background p-3"><div className="flex items-center gap-2 text-xs text-muted-foreground"><Gavel className="size-4 text-destructive"/>Punições</div><p className="mt-1 text-xl font-bold">{resumo.punicoes}</p></div>
        <div className="rounded-md border border-border bg-background p-3"><div className="text-xs text-muted-foreground">Dias de restrição</div><p className="mt-1 text-xl font-bold">{resumo.diasRestricao}</p></div>
        <div className="rounded-md border border-border bg-background p-3"><div className="flex items-center gap-2 text-xs text-muted-foreground"><Award className="size-4 text-primary"/>Elogios e recompensas</div><p className="mt-1 text-xl font-bold">{resumo.meritos}</p></div>
      </div>
      {militar.observacoes && <p className="px-6 pb-4 text-sm text-muted-foreground"><strong className="text-foreground">Observações:</strong> {militar.observacoes}</p>}
      <div className="px-6 pb-6">
        <h3 className="mb-3 text-sm font-bold">Alterações disciplinares</h3>
        {registros.length ? (
          <ol className="space-y-3">
            {registros.map(registro => {
              const tipo = tipoRegistro(registro.tipo);
              const fatd = registro.fatd_document_id ? fatds.find(f => f.id === registro.fatd_document_id) : undefined;
              return (
                <li key={registro.id} className={`rounded-md border-l-4 border border-border bg-background p-4 ${tipo?.natureza === 'merito' ? 'border-l-primary' : 'border-l-destructive'}`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold">{tipo?.label ?? registro.tipo}{registro.dias ? ` · ${registro.dias} dia(s)` : ''}</p>
                      <p className="text-xs text-muted-foreground">
                        {dateLabel(registro.data_fato)}{registro.boletim && ` · ${registro.boletim}`}
                        {fatd && <> · <Link to="/documentos/$id" params={{ id: fatd.id }} className="text-primary underline">FATD {fatd.control_number}</Link></>}
                      </p>
                    </div>
                    <div className="flex gap-1">
                      {editable && <Button size="icon" variant="ghost" aria-label="Editar registro" title="Editar registro" onClick={() => setRegistroAberto(registro)}><Pencil/></Button>}
                      {podeExcluir && <Button size="icon" variant="ghost" aria-label="Excluir registro" title="Excluir registro" disabled={excluindo === registro.id} onClick={() => excluir(registro)}><Trash2 className="text-destructive"/></Button>}
                    </div>
                  </div>
                  <p className="mt-2 whitespace-pre-line break-words text-sm">{registro.descricao}</p>
                </li>
              );
            })}
          </ol>
        ) : <p className="rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">Nenhuma alteração disciplinar registrada.</p>}
      </div>
      {registroAberto && <RegistroDialog
        key={registroAberto === 'novo' ? 'novo' : registroAberto.id}
        militar={militar}
        registro={registroAberto === 'novo' ? null : registroAberto}
        fatds={fatds}
        open
        onOpenChange={open => { if (!open) setRegistroAberto(null); }}
      />}
    </article>
  );
}

export function FichaDisciplinarModule({ workspace }: { workspace: Workspace }) {
  if (!workspace.unit) return <SetupUnit workspace={workspace}/>;
  return <FichaDisciplinarConteudo workspace={workspace}/>;
}

function FichaDisciplinarConteudo({ workspace }: { workspace: Workspace }) {
  const { data } = useSuspenseQuery(fichaDisciplinarOptions);
  const [search, setSearch] = useState('');
  const [graduacao, setGraduacao] = useState('todos');
  const [situacao, setSituacao] = useState('ativos');
  const [selecionadoId, setSelecionadoId] = useState<string | null>(null);
  const [militarAberto, setMilitarAberto] = useState<Militar | 'novo' | null>(null);
  const editable = canWrite(workspace.role);
  const { label, description } = getModule('ficha-disciplinar');

  const termo = search.trim().toLowerCase();
  const lista = data.militares
    .filter(m => graduacao === 'todos' || m.graduacao === graduacao)
    .filter(m => situacao === 'todos' || (situacao === 'ativos' ? m.ativo : !m.ativo))
    .filter(m => !termo || `${m.nome_guerra} ${m.nome_completo} ${m.numero} ${m.identidade} ${m.subunidade}`.toLowerCase().includes(termo));
  const selecionado = data.militares.find(m => m.id === selecionadoId) ?? lista[0] ?? null;

  return (
    <Shell workspace={workspace} title={label}>
      <SectionTitle
        title={label}
        description={description}
        action={editable && <Button onClick={() => setMilitarAberto('novo')}><UserPlus/>Cadastrar militar</Button>}
      />
      <div className="mb-5 flex flex-wrap gap-3">
        <div className="relative min-w-48 flex-1">
          <Search className="absolute left-3 top-3 size-4 text-muted-foreground"/>
          <input className="field pl-9" aria-label="Pesquisar militares" placeholder="Pesquisar nome, número ou identidade..." value={search} onChange={event => setSearch(event.target.value)}/>
        </div>
        <select className="field w-auto" aria-label="Filtrar por graduação" value={graduacao} onChange={event => setGraduacao(event.target.value)}>
          <option value="todos">Cabos e soldados</option>
          {graduacoes.map(g => <option key={g.code} value={g.code}>{g.label}s</option>)}
        </select>
        <select className="field w-auto" aria-label="Filtrar por situação" value={situacao} onChange={event => setSituacao(event.target.value)}>
          <option value="ativos">Ativos</option>
          <option value="inativos">Inativos</option>
          <option value="todos">Todos</option>
        </select>
      </div>
      {data.militares.length ? (
        <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
          <section className="panel h-fit" aria-label="Militares">
            <div className="border-b border-border px-4 py-3 text-xs text-muted-foreground"><strong className="text-foreground">{lista.length}</strong> militar(es)</div>
            <ul className="max-h-[70vh] overflow-y-auto">
              {lista.map(m => {
                const r = resumoFicha(data.registros.filter(x => x.militar_id === m.id));
                const ativo = selecionado?.id === m.id;
                return (
                  <li key={m.id}>
                    <button type="button" aria-current={ativo ? 'true' : undefined} onClick={() => setSelecionadoId(m.id)}
                      className={`flex w-full items-center justify-between gap-3 border-b border-border px-4 py-3 text-left hover:bg-secondary/60 ${ativo ? 'bg-secondary' : ''}`}>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{nomeMilitar(m)}</p>
                        <p className="truncate text-xs text-muted-foreground">{comportamentoLabel(m.comportamento)}{m.subunidade && ` · ${m.subunidade}`}</p>
                      </div>
                      <span className="shrink-0 text-xs text-muted-foreground" title="Punições / méritos">{r.punicoes}P · {r.meritos}M</span>
                    </button>
                  </li>
                );
              })}
              {!lista.length && <li className="px-4 py-6 text-center text-sm text-muted-foreground">Nenhum militar com esses filtros.</li>}
            </ul>
          </section>
          {selecionado ? (
            <Ficha
              key={selecionado.id}
              militar={selecionado}
              registros={data.registros.filter(r => r.militar_id === selecionado.id)}
              workspace={workspace}
              onEditMilitar={() => setMilitarAberto(selecionado)}
            />
          ) : <section className="panel"><div className="empty-state"><p className="text-sm text-muted-foreground">Selecione um militar para ver a ficha.</p></div></section>}
        </div>
      ) : (
        <section className="panel">
          <div className="empty-state min-h-[320px]">
            <div className="empty-icon"><IdCard className="size-6"/></div>
            <h2 className="text-lg font-bold">Nenhum cabo ou soldado cadastrado</h2>
            <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">Cadastre os cabos e soldados da unidade para registrar comportamento, punições, elogios e recompensas.</p>
            {editable && <Button className="mt-5" onClick={() => setMilitarAberto('novo')}><UserPlus/>Cadastrar militar</Button>}
          </div>
        </section>
      )}
      {militarAberto && <MilitarDialog
        militar={militarAberto === 'novo' ? null : militarAberto}
        open
        onOpenChange={open => { if (!open) setMilitarAberto(null); }}
        onSaved={setSelecionadoId}
      />}
    </Shell>
  );
}
