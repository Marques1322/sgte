import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { Award, Camera, ClipboardList, Gavel, IdCard, Pencil, Plus, Search, Trash2, UserPlus, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { canWrite, dateLabel } from './domain';
import {
  agruparPorSemestre, comportamentoLabel, comportamentos, exigeDias, fotoTamanhoMaximo, graduacoes, limitesSemestre, militarSchema,
  naturezas, nomeMilitar, noPeriodo, registroDisciplinarSchema, resumoFicha, semestreDe, semestreLabel, siglaGraduacao,
  tipoRegistro, tiposRegistro, type Militar, type RegistroDisciplinar,
} from './ficha-disciplinar';
import { deleteRegistroDisciplinar, removeFotoMilitar, saveMilitar, saveRegistroDisciplinar, uploadFotoMilitar } from './ficha.functions';

type MilitarComFoto = Militar & { foto_url: string | null };

/** Reduz a foto no navegador (máx. 800 px, JPEG) antes de enviar. */
async function prepararFoto(arquivo: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(arquivo);
    const escala = Math.min(1, 800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * escala);
    canvas.height = Math.round(bitmap.height * escala);
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    return blob ? new File([blob], 'foto.jpg', { type: 'image/jpeg' }) : arquivo;
  } catch {
    return arquivo;
  }
}

function FotoMilitar({ militar, editable }: { militar: MilitarComFoto; editable: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const cache = useQueryClient();

  async function enviar(event: ChangeEvent<HTMLInputElement>) {
    const arquivo = event.target.files?.[0];
    event.target.value = '';
    if (!arquivo) return;
    if (!arquivo.type.startsWith('image/')) { toast.error('Selecione um arquivo de imagem.'); return; }
    setBusy(true);
    try {
      const foto = await prepararFoto(arquivo);
      if (foto.size > fotoTamanhoMaximo) throw new Error('A foto deve ter no máximo 3 MB.');
      const form = new FormData();
      form.set('militar_id', militar.id);
      form.set('foto', foto);
      await uploadFotoMilitar({ data: form });
      await cache.invalidateQueries({ queryKey: ['ficha-disciplinar'] });
      toast.success('Foto atualizada.');
    } catch (error) {
      toast.error(mensagemErro(error, 'Não foi possível enviar a foto.'));
    } finally {
      setBusy(false);
    }
  }

  async function remover() {
    if (!window.confirm('Remover a foto do militar?')) return;
    setBusy(true);
    try {
      await removeFotoMilitar({ data: { militar_id: militar.id } });
      await cache.invalidateQueries({ queryKey: ['ficha-disciplinar'] });
      toast.success('Foto removida.');
    } catch (error) {
      toast.error(mensagemErro(error, 'Não foi possível remover a foto.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex w-32 shrink-0 flex-col items-center gap-2">
      <div className="flex h-40 w-32 items-center justify-center overflow-hidden rounded-md border border-border bg-secondary">
        {militar.foto_url
          ? <img src={militar.foto_url} alt={`Foto de ${nomeMilitar(militar)}`} className="h-full w-full object-cover"/>
          : <UserRound className="size-14 text-muted-foreground" aria-label="Sem foto"/>}
      </div>
      {editable && <>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={enviar}/>
        <Button size="sm" variant="outline" className="w-full" disabled={busy} onClick={() => input.current?.click()}>
          <Camera/>{busy ? 'Enviando…' : militar.foto_url ? 'Trocar foto' : 'Enviar foto'}
        </Button>
        {militar.foto_url && <button type="button" className="text-xs text-destructive hover:underline disabled:opacity-50" disabled={busy} onClick={remover}>Remover foto</button>}
      </>}
    </div>
  );
}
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
  const ehPunicao = tipoRegistro(tipo)?.natureza === 'punicao';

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
        data_fim: texto(form, 'data_fim') || null,
        dias: exigeDias(tipo) && dias ? Number(dias) : null,
        descricao: texto(form, 'descricao'),
        boletim: texto(form, 'boletim'),
        fatd_document_id: ehPunicao ? texto(form, 'fatd_document_id') || null : null,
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
                {naturezas.map(n => (
                  <optgroup key={n.code} label={n.label}>
                    {tiposRegistro.filter(t => t.natureza === n.code).map(t => <option key={t.code} value={t.code}>{t.label}</option>)}
                  </optgroup>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="data_fato">Data / início</label>
              <input id="data_fato" name="data_fato" type="date" required className="field" defaultValue={registro?.data_fato ?? ''}/>
            </div>
            <div className="form-field">
              <label htmlFor="data_fim">Fim do período (opcional)</label>
              <input id="data_fim" name="data_fim" type="date" className="field" defaultValue={registro?.data_fim ?? ''}/>
            </div>
            {exigeDias(tipo) && <div className="form-field">
              <label htmlFor="dias">Dias</label>
              <input id="dias" name="dias" type="number" min={1} max={30} required className="field" defaultValue={registro?.dias ?? ''}/>
            </div>}
            <div className="form-field">
              <label htmlFor="boletim">Publicação (BI nº)</label>
              <input id="boletim" name="boletim" className="field" maxLength={80} placeholder="Ex.: BI nº 045, de 12/03" defaultValue={registro?.boletim ?? ''}/>
            </div>
            {ehPunicao && <div className="form-field sm:col-span-2">
              <label htmlFor="fatd_document_id">FATD vinculada (opcional)</label>
              <select id="fatd_document_id" name="fatd_document_id" className="field" defaultValue={registro?.fatd_document_id ?? ''}>
                <option value="">Nenhuma</option>
                {fatds.map(f => <option key={f.id} value={f.id}>{f.control_number} — {f.subject.slice(0, 60)}</option>)}
              </select>
            </div>}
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

const corNatureza: Record<string, string> = { punicao: 'border-l-destructive', merito: 'border-l-primary', alteracao: 'border-l-[var(--info)]' };

function periodoLabel(registro: Pick<RegistroDisciplinar, 'data_fato' | 'data_fim'>) {
  return registro.data_fim && registro.data_fim !== registro.data_fato
    ? `${dateLabel(registro.data_fato)} a ${dateLabel(registro.data_fim)}`
    : dateLabel(registro.data_fato);
}

function Ficha({ militar, registros, workspace, onEditMilitar }: { militar: MilitarComFoto; registros: RegistroDisciplinar[]; workspace: Workspace; onEditMilitar: () => void }) {
  const [registroAberto, setRegistroAberto] = useState<RegistroDisciplinar | 'novo' | null>(null);
  const [excluindo, setExcluindo] = useState<string | null>(null);
  const [natureza, setNatureza] = useState('todas');
  const [periodo, setPeriodo] = useState('tudo');
  const [inicio, setInicio] = useState('');
  const [fim, setFim] = useState('');
  const cache = useQueryClient();
  const editable = canWrite(workspace.role);
  const podeExcluir = workspace.role === 'administrador' || workspace.role === 'chefe';
  const fatds = workspace.documents.filter(d => d.type_code === 'fatd');

  const semestres = [...new Set(registros.map(r => semestreDe(r.data_fato)))].sort().reverse();
  const limites = periodo === 'tudo' ? { inicio: null, fim: null }
    : periodo === 'personalizado' ? { inicio: inicio || null, fim: fim || null }
    : limitesSemestre(periodo);
  const doPeriodo = noPeriodo(registros, limites.inicio, limites.fim);
  const resumo = resumoFicha(doPeriodo);
  const visiveis = doPeriodo.filter(r => natureza === 'todas' || (tipoRegistro(r.tipo)?.natureza ?? 'alteracao') === natureza);
  const grupos = agruparPorSemestre(visiveis);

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
      <div className="flex flex-wrap gap-5 border-b border-border px-6 py-5">
        <FotoMilitar militar={militar} editable={editable}/>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold">{nomeMilitar(militar)}</h2>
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
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2 xl:grid-cols-3">
            <div><dt className="text-xs text-muted-foreground">Graduação</dt><dd className="font-semibold">{graduacoes.find(g => g.code === militar.graduacao)?.label ?? siglaGraduacao(militar.graduacao)}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Número</dt><dd className="font-semibold">{militar.numero || '—'}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Identidade</dt><dd className="font-semibold">{militar.identidade || '—'}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Subunidade</dt><dd className="font-semibold">{militar.subunidade || '—'}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Data de praça</dt><dd className="font-semibold">{dateLabel(militar.data_praca)}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Registros no histórico</dt><dd className="font-semibold">{registros.length}</dd></div>
          </dl>
          {militar.observacoes && <p className="mt-3 text-sm text-muted-foreground"><strong className="text-foreground">Observações:</strong> {militar.observacoes}</p>}
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3 border-b border-border bg-secondary/40 px-6 py-4">
        <div className="form-field">
          <label htmlFor="filtro-periodo">Período</label>
          <select id="filtro-periodo" className="field w-auto" value={periodo} onChange={event => setPeriodo(event.target.value)}>
            <option value="tudo">Todo o histórico</option>
            {semestres.map(s => <option key={s} value={s}>{semestreLabel(s)}</option>)}
            <option value="personalizado">Escolher datas…</option>
          </select>
        </div>
        {periodo === 'personalizado' && <>
          <div className="form-field"><label htmlFor="filtro-inicio">De</label><input id="filtro-inicio" type="date" className="field w-auto" value={inicio} onChange={event => setInicio(event.target.value)}/></div>
          <div className="form-field"><label htmlFor="filtro-fim">Até</label><input id="filtro-fim" type="date" className="field w-auto" value={fim} onChange={event => setFim(event.target.value)}/></div>
        </>}
        <div className="form-field">
          <label htmlFor="filtro-natureza">Mostrar</label>
          <select id="filtro-natureza" className="field w-auto" value={natureza} onChange={event => setNatureza(event.target.value)}>
            <option value="todas">Tudo</option>
            {naturezas.map(n => <option key={n.code} value={n.code}>{n.label}</option>)}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 px-6 py-4 lg:grid-cols-4">
        <div className="rounded-md border border-border bg-background p-3"><div className="flex items-center gap-2 text-xs text-muted-foreground"><Award className="size-4 text-primary"/>Elogios e recompensas</div><p className="mt-1 text-xl font-bold">{resumo.meritos}</p></div>
        <div className="rounded-md border border-border bg-background p-3"><div className="flex items-center gap-2 text-xs text-muted-foreground"><Gavel className="size-4 text-destructive"/>Punições</div><p className="mt-1 text-xl font-bold">{resumo.punicoes}</p></div>
        <div className="rounded-md border border-border bg-background p-3"><div className="text-xs text-muted-foreground">Dias de restrição</div><p className="mt-1 text-xl font-bold">{resumo.diasRestricao}</p></div>
        <div className="rounded-md border border-border bg-background p-3"><div className="flex items-center gap-2 text-xs text-muted-foreground"><ClipboardList className="size-4"/>Alterações</div><p className="mt-1 text-xl font-bold">{resumo.alteracoes}</p></div>
      </div>

      <div className="px-6 pb-6">
        <h3 className="mb-3 text-sm font-bold">Histórico do militar</h3>
        {grupos.length ? (
          <div className="space-y-6">
            {grupos.map(grupo => (
              <section key={grupo.chave} aria-label={grupo.label}>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{grupo.label}</h4>
                <ol className="space-y-3">
                  {grupo.itens.map(registro => {
                    const tipo = tipoRegistro(registro.tipo);
                    const fatd = registro.fatd_document_id ? fatds.find(f => f.id === registro.fatd_document_id) : undefined;
                    return (
                      <li key={registro.id} className={`rounded-md border border-l-4 border-border bg-background p-4 ${corNatureza[tipo?.natureza ?? 'alteracao']}`}>
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold">{tipo?.label ?? registro.tipo}{registro.dias ? ` · ${registro.dias} dia(s)` : ''}</p>
                            <p className="text-xs text-muted-foreground">
                              {periodoLabel(registro)}{registro.boletim && ` · ${registro.boletim}`}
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
              </section>
            ))}
          </div>
        ) : <p className="rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {registros.length ? 'Nenhum registro neste período ou filtro.' : 'Nenhum registro no histórico deste militar.'}
        </p>}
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
                      <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary">
                        {m.foto_url ? <img src={m.foto_url} alt="" className="h-full w-full object-cover"/> : <UserRound className="size-5 text-muted-foreground"/>}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{nomeMilitar(m)}</p>
                        <p className="truncate text-xs text-muted-foreground">{comportamentoLabel(m.comportamento)}{m.subunidade && ` · ${m.subunidade}`}</p>
                      </div>
                      <span className="shrink-0 text-xs text-muted-foreground" title="Elogios e recompensas / punições">{r.meritos}E · {r.punicoes}P</span>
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
