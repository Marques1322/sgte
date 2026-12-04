import {LayoutDashboard,Files,FileText,ClipboardList,Send,Mail,Scale,BookOpen,FolderArchive,CalendarDays,ChartNoAxesCombined,Users,Settings,IdCard,ScrollText,BedDouble,type LucideIcon} from 'lucide-react';
import {pageHead} from './meta';

export type ModuleGroup = 'principal'|'acompanhamento'|'administracao';
export type ModuleKey = 'dashboard'|'fatd'|'ficha-disciplinar'|'aditamento'|'pernoite'|'notas'|'partes'|'diex'|'oficios'|'sindicancias'|'boletins'|'processos'|'agenda'|'relatorios'|'usuarios'|'configuracoes';
export type ModulePath = `/${ModuleKey}`;

export type AppModule = {
  key: ModuleKey;
  label: string;
  path: ModulePath;
  icon: LucideIcon;
  group: ModuleGroup;
  /** Texto curto usado no título da aba e na descrição para buscadores. */
  summary: string;
  /** Texto exibido abaixo do título da página. */
  description: string;
};

/** Cadastro único dos 16 módulos: menu lateral, cabeçalhos e páginas leem daqui. */
export const modules: readonly AppModule[] = [
  {key:'dashboard',label:'Dashboard',path:'/dashboard',icon:LayoutDashboard,group:'principal',summary:'Indicadores e acompanhamento dos documentos da unidade.',description:'Visão geral dos documentos e prazos da sua unidade.'},
  {key:'fatd',label:'FATD',path:'/fatd',icon:ClipboardList,group:'principal',summary:'Controle das etapas e prazos de procedimentos disciplinares.',description:'Etapas e prazos dos Formulários de Apuração de Transgressão Disciplinar.'},
  {key:'ficha-disciplinar',label:'Ficha Disciplinar',path:'/ficha-disciplinar',icon:IdCard,group:'principal',summary:'Ficha disciplinar de cabos e soldados.',description:'Comportamento, punições, elogios e recompensas dos cabos e soldados da unidade.'},
  {key:'aditamento',label:'Aditamento',path:'/aditamento',icon:ScrollText,group:'principal',summary:'Aditamento ao Boletim Interno da 1ª Cia em PDF.',description:'Monte a escala de serviço com os nomes dos militares e gere o aditamento em PDF no padrão da 1ª Cia.'},
  {key:'pernoite',label:'Pernoite',path:'/pernoite',icon:BedDouble,group:'principal',summary:'Pernoite diário da 1ª Cia em PDF.',description:'Pernoite do dia montado com a escala do aditamento e os punidos da ficha disciplinar.'},
  {key:'notas',label:'Notas',path:'/notas',icon:FileText,group:'principal',summary:'Cadastro de notas da unidade.',description:'Gestão específica de notas administrativas.'},
  {key:'partes',label:'Partes',path:'/partes',icon:Files,group:'principal',summary:'Registro de partes militares.',description:'Registro e acompanhamento de partes.'},
  {key:'diex',label:'DIEx',path:'/diex',icon:Send,group:'principal',summary:'Expedientes internos por unidade.',description:'Gestão específica de DIEx.'},
  {key:'oficios',label:'Ofícios',path:'/oficios',icon:Mail,group:'principal',summary:'Expedientes oficiais da unidade.',description:'Gestão específica de ofícios.'},
  {key:'sindicancias',label:'Sindicâncias',path:'/sindicancias',icon:Scale,group:'principal',summary:'Processos investigativos administrativos.',description:'Acompanhamento específico de sindicâncias.'},
  {key:'boletins',label:'Boletins',path:'/boletins',icon:BookOpen,group:'principal',summary:'Publicações internas da unidade.',description:'Gestão específica de boletins.'},
  {key:'processos',label:'Processos Administrativos',path:'/processos',icon:FolderArchive,group:'principal',summary:'Acompanhamento de processos.',description:'Gestão específica de processos administrativos.'},
  {key:'agenda',label:'Agenda de Prazos',path:'/agenda',icon:CalendarDays,group:'acompanhamento',summary:'Prazos dos documentos em aberto.',description:'Prazos em aberto, ordenados pela data de vencimento.'},
  {key:'relatorios',label:'Relatórios',path:'/relatorios',icon:ChartNoAxesCombined,group:'acompanhamento',summary:'Relatórios institucionais.',description:'Emissão e consulta de relatórios institucionais.'},
  {key:'usuarios',label:'Usuários',path:'/usuarios',icon:Users,group:'administracao',summary:'Perfis e permissões da unidade.',description:'Perfis e permissões dos militares da unidade.'},
  {key:'configuracoes',label:'Configurações',path:'/configuracoes',icon:Settings,group:'administracao',summary:'Preferências da unidade.',description:'Parâmetros e preferências da unidade.'},
];

export const moduleGroups: readonly {key:ModuleGroup;label:string}[] = [
  {key:'principal',label:'PRINCIPAL'},
  {key:'acompanhamento',label:'ACOMPANHAMENTO'},
  {key:'administracao',label:'ADMINISTRAÇÃO'},
];

export function getModule(key: ModuleKey): AppModule {
  const found = modules.find(m=>m.key===key);
  if (!found) throw new Error(`Módulo desconhecido: ${key}`);
  return found;
}

/** Módulo ativo para o endereço atual, incluindo subpáginas (ex.: /fatd/123). A raiz conta como Dashboard. */
export function activeModule(pathname: string): AppModule | undefined {
  const clean = pathname.length>1 ? pathname.replace(/\/+$/,'') : pathname;
  if (clean==='/') return modules[0];
  return modules.find(m=>clean===m.path||clean.startsWith(`${m.path}/`));
}

export function moduleHead(key: ModuleKey) {
  const m = getModule(key);
  return pageHead(m.label, m.summary);
}
