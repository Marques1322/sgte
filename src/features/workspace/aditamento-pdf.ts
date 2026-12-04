import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  cabecalhoAditamento, nomeArquivoAditamento, tituloAditamento, tituloDiaServico,
  type BlocoExtra, type ConteudoAditamento, type LinhaEscala,
} from './aditamento';

// A4 com as margens do modelo (sup./esq./dir. 1 cm, inf. 2 cm).
const PAGINA = { largura: 210, altura: 297 };
const MARGEM = { topo: 10, esquerda: 10, direita: 10, base: 20 };
const LARGURA_UTIL = PAGINA.largura - MARGEM.esquerda - MARGEM.direita;
const FONTE = 'times';

type Alinhamento = 'left' | 'center' | 'justify';
type DocComTabela = jsPDF & { lastAutoTable?: { finalY: number } };

export type DadosAditamento = { numero: number; data: string; conteudo: ConteudoAditamento };

/** Monta o PDF do aditamento no layout do modelo da 1ª Cia. */
export function montarPdfAditamento({ numero, data, conteudo }: DadosAditamento, brasaoPng?: string) {
  const doc: DocComTabela = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = MARGEM.topo;

  function garantirEspaco(altura: number) {
    if (y + altura > PAGINA.altura - MARGEM.base) {
      doc.addPage();
      y = MARGEM.topo;
    }
  }

  function texto(conteudoTexto: string, opcoes: { negrito?: boolean; sublinhado?: boolean; alinhamento?: Alinhamento; tamanho?: number; espacoDepois?: number } = {}) {
    const { negrito = false, sublinhado = false, alinhamento = 'left', tamanho = 12, espacoDepois = 0.6 } = opcoes;
    doc.setFont(FONTE, negrito ? 'bold' : 'normal');
    doc.setFontSize(tamanho);
    const alturaLinha = tamanho * 0.3528 * 1.18;
    for (const paragrafo of conteudoTexto.split('\n')) {
      const linhas: string[] = paragrafo.trim() ? doc.splitTextToSize(paragrafo.trim(), LARGURA_UTIL) : [''];
      linhas.forEach((linha, i) => {
        garantirEspaco(alturaLinha);
        const ultimaDoParagrafo = i === linhas.length - 1;
        const x = alinhamento === 'center' ? PAGINA.largura / 2 : MARGEM.esquerda;
        if (alinhamento === 'justify' && !ultimaDoParagrafo) {
          doc.text(linha, x, y + alturaLinha * 0.8, { align: 'justify', maxWidth: LARGURA_UTIL });
        } else {
          doc.text(linha, x, y + alturaLinha * 0.8, { align: alinhamento === 'center' ? 'center' : 'left' });
        }
        if (sublinhado && linha) {
          const largura = doc.getTextWidth(linha);
          const inicio = alinhamento === 'center' ? x - largura / 2 : x;
          doc.setLineWidth(0.25);
          doc.line(inicio, y + alturaLinha * 0.92, inicio + largura, y + alturaLinha * 0.92);
        }
        y += alturaLinha;
      });
    }
    y += espacoDepois;
  }

  function espaco(mm: number) {
    y += mm;
  }

  function tabela(linhas: string[][], larguras?: number[]) {
    if (!linhas.length) return;
    autoTable(doc, {
      startY: y,
      body: linhas,
      theme: 'grid',
      margin: { left: MARGEM.esquerda, right: MARGEM.direita, top: MARGEM.topo, bottom: MARGEM.base },
      styles: { font: FONTE, fontSize: 11, textColor: 0, lineColor: 0, lineWidth: 0.2, cellPadding: { top: 1.1, bottom: 1.1, left: 1.6, right: 1.6 }, valign: 'middle', overflow: 'linebreak' },
      columnStyles: Object.fromEntries((larguras ?? []).map((w, i) => [i, { cellWidth: w }])),
      rowPageBreak: 'avoid',
    });
    y = (doc.lastAutoTable?.finalY ?? y) + 1.5;
  }

  const LARGURAS_ESCALA = [LARGURA_UTIL * 0.214, LARGURA_UTIL * 0.075, LARGURA_UTIL * 0.711];
  const linhasEscala = (linhas: LinhaEscala[]) => linhas
    .filter(l => l.funcao.trim() || l.nomes.trim())
    .map(l => [l.funcao, l.graduacao, l.nomes.toUpperCase()]);

  function blocos(lista: BlocoExtra[]) {
    for (const bloco of lista.filter(b => b.titulo.trim() || b.nomes.trim())) {
      garantirEspaco(14);
      texto(bloco.titulo, { negrito: true, tamanho: 12 });
      tabela([[bloco.nomes.toUpperCase() || ' ']], [LARGURA_UTIL]);
      espaco(1);
    }
  }

  // Brasão e cabeçalho.
  if (brasaoPng) {
    const tamanho = 13.2;
    doc.addImage(brasaoPng, 'PNG', (PAGINA.largura - tamanho) / 2, y, tamanho, tamanho * 0.96);
    y += tamanho * 0.96 + 1.5;
  }
  for (const linha of cabecalhoAditamento) texto(linha.texto, { negrito: true, sublinhado: linha.sublinhado, alinhamento: 'center', espacoDepois: 0.2 });
  espaco(2);
  texto(tituloAditamento(numero, data), { negrito: true, alinhamento: 'center' });
  texto('PARA CONHECIMENTO DESTA SUBUNIDADE E DEVIDA EXECUÇÃO PUBLICO O SEGUINTE:', { negrito: true, alinhamento: 'center' });
  espaco(2);

  // 1ª Parte — escala de serviço.
  texto('1ª PARTE – ESCALA DE SERVIÇO:', { negrito: true, sublinhado: true });
  espaco(2);
  // Altura aproximada de uma tabela, para não separar título e tabela entre páginas.
  const alturaTabela = (linhas: string[][]) => linhas.reduce((total, l) => total + (l[2] && l[2].length > 70 ? 9.5 : 5.6), 0);
  for (const dia of conteudo.dias) {
    const externo = linhasEscala(dia.externo);
    garantirEspaco(12 + Math.min(alturaTabela(externo), 120));
    texto(tituloDiaServico(dia.data), { negrito: true });
    if (externo.length) {
      texto('SERVIÇO EXTERNO:', { negrito: true });
      tabela(externo, LARGURAS_ESCALA);
      espaco(1.5);
    }
    const interno = linhasEscala(dia.interno);
    if (interno.length) {
      garantirEspaco(7 + alturaTabela(interno));
      texto('SERVIÇO INTERNO:', { negrito: true });
      tabela(interno, LARGURAS_ESCALA);
      espaco(1.5);
    }
    blocos(dia.extras);
    espaco(2);
  }
  blocos(conteudo.extras);

  // 2ª Parte — instrução.
  garantirEspaco(16);
  texto('2ª PARTE - INSTRUÇÃO:', { negrito: true, sublinhado: true });
  texto(conteudo.instrucao.trim() || 'S/A', { tamanho: 12 });
  espaco(3);

  // 3ª e 4ª Partes.
  const parte = (titulo: string, corpo: string) => {
    garantirEspaco(16);
    texto(titulo, { negrito: true, alinhamento: 'center' });
    const valor = corpo.trim() || 'S/A';
    if (valor.toUpperCase() === 'S/A') texto('S/A', { negrito: true, alinhamento: 'center', tamanho: 11 });
    else texto(valor, { alinhamento: 'justify' });
    espaco(3);
  };
  parte('3ª PARTE- ASSUNTOS GERAIS E ADMINISTRATIVOS:', conteudo.assuntosGerais);
  parte('4ª PARTE- JUSTIÇA E DISCIPLINA:', conteudo.justica);

  // Assinatura.
  espaco(10);
  garantirEspaco(14);
  texto(conteudo.assinaturaNome, { negrito: true, alinhamento: 'center', espacoDepois: 0.2 });
  texto(conteudo.assinaturaFuncao, { alinhamento: 'center' });

  return { doc, nomeArquivo: `${nomeArquivoAditamento(numero, data)}.pdf` };
}

let brasaoCache: Promise<string | undefined> | null = null;
/** Carrega o brasão de /brasao-republica.png como data URL (uma vez por sessão). */
export function carregarBrasao() {
  brasaoCache ??= fetch('/brasao-republica.png')
    .then(r => (r.ok ? r.blob() : Promise.reject(new Error('sem brasão'))))
    .then(blob => new Promise<string>((resolve, reject) => {
      const leitor = new FileReader();
      leitor.onload = () => resolve(String(leitor.result));
      leitor.onerror = () => reject(leitor.error);
      leitor.readAsDataURL(blob);
    }))
    .catch(() => undefined);
  return brasaoCache;
}

/** Gera e baixa o PDF com o nome no padrão "-Adt Nr 199 - 1ª Cia de 1º DEZEMBRO de TERÇA-FEIRA.pdf". */
export async function baixarPdfAditamento(dados: DadosAditamento) {
  const { doc, nomeArquivo } = montarPdfAditamento(dados, await carregarBrasao());
  doc.save(nomeArquivo);
  return nomeArquivo;
}
