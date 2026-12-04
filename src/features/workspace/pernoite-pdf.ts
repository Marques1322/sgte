import { jsPDF } from 'jspdf';
import { dataPernoite, linhasPernoite, nomeArquivoPernoite, quantidade, tituloPernoite, totalPernoite, type ConteudoPernoite } from './pernoite';

// Medidas tiradas do pernoite impresso da planilha da 1ª Cia (A4 retrato, em mm).
// Colunas: A (rótulo) | B (tipo) | C (nomes, C..F mesclado) | D (quantidade).
const X = [6.6, 33, 53.1, 179.2, 193] as const;
const TOPO = 24.3;
const LINHA = 5.15; // altura padrão de uma linha da planilha
const FINA = 0.3;
const GROSSA = 0.7;
// Helvetica 8,4 pt ocupa a mesma largura que o Calibri 10 da planilha.
const FONTE = 8.4;
const ENTRELINHA = FONTE * 0.3528 * 1.2;

type Opcoes = { negrito?: boolean; alinhamento?: 'left' | 'center' };

/** Monta o PDF do pernoite no layout da planilha da 1ª Cia. */
export function montarPdfPernoite({ data, conteudo }: { data: string; conteudo: ConteudoPernoite }) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  doc.setFontSize(FONTE);
  let y = TOPO;

  /** Escreve o texto centralizado na vertical dentro de [x0, x1] × [y, y + altura]. */
  function texto(x0: number, x1: number, altura: number, conteudoTexto: string, o: Opcoes = {}) {
    if (!conteudoTexto) return;
    doc.setFont('helvetica', o.negrito ? 'bold' : 'normal');
    const linhas = quebrar(conteudoTexto, x1 - x0 - 2);
    const inicio = y + (altura - linhas.length * ENTRELINHA) / 2 + ENTRELINHA * 0.75;
    linhas.forEach((l, i) => {
      if (o.alinhamento === 'left') doc.text(l, x0 + 0.9, inicio + i * ENTRELINHA);
      else doc.text(l, (x0 + x1) / 2, inicio + i * ENTRELINHA, { align: 'center' });
    });
  }
  function quebrar(t: string, largura: number): string[] {
    return doc.splitTextToSize(t, largura) as string[];
  }
  function horizontal(x0: number, x1: number, yy: number, espessura = FINA) {
    doc.setLineWidth(espessura);
    doc.line(x0, yy, x1, yy);
  }
  function vertical(x: number, y0: number, y1: number, espessura = FINA) {
    doc.setLineWidth(espessura);
    doc.line(x, y0, x, y1);
  }
  /** Altura da linha para caber os nomes na coluna larga (mínimo de uma linha da planilha). */
  function alturaNomes(nomes: string, minimo = LINHA) {
    doc.setFont('helvetica', 'normal');
    const n = quebrar(nomes || ' ', X[3] - X[2] - 2).length;
    return Math.max(minimo, n * ENTRELINHA + 2.2);
  }

  // Cabeçalho: órgão à direita e o quadro "Visto / Cmt SU" à esquerda.
  const orgao = ['MINISTÉRIO DA DEFESA', 'EXERCITO BRASILEIRO', 'COMANDO DE FRONTEIRA RORAIMA/7° BATALHÃO DE INFANTARIA DE SELVA', '(Contigente do Rio Branco/1920)', 'BATALHÃO FORTE SÃO JOAQUIM'];
  const visto = ['', 'Visto', '', '______________', 'Cmt SU'];
  horizontal(X[0], X[4], y);
  const inicioVisto = y + LINHA;
  orgao.forEach((linha, i) => {
    texto(X[0], X[1], LINHA, visto[i]!);
    texto(X[1], X[4], LINHA, linha, { negrito: true });
    y += LINHA;
  });
  horizontal(X[0], X[1], inicioVisto, GROSSA);
  horizontal(X[0], X[1], y, GROSSA);
  vertical(X[0], inicioVisto, y, GROSSA);
  vertical(X[1], inicioVisto, y, GROSSA);
  y += LINHA; // linha em branco antes do título

  texto(X[0], X[4], LINHA, tituloPernoite(data), { negrito: true });
  y += LINHA;
  horizontal(X[0], X[4], y);

  /** Faixa de título de grupo ("EM FORMA", "OUTROS DESTINOS"). */
  function faixa(t: string) {
    texto(X[0], X[4], LINHA, t, { negrito: true });
    y += LINHA;
    horizontal(X[0], X[4], y);
  }
  /** Linha do quadro: rótulo (opcional) | tipo | nomes | quantidade. */
  function linha(rotulo: string | null, tipo: string, nomes: string, alturaMin = LINHA) {
    const altura = alturaNomes(nomes, alturaMin);
    if (rotulo !== null) texto(X[0], X[1], altura, rotulo, { negrito: true });
    texto(X[1], X[2], altura, tipo, { negrito: true });
    texto(X[2], X[3], altura, nomes.toUpperCase(), { alinhamento: 'left' });
    texto(X[3], X[4], altura, String(quantidade(nomes)));
    for (const x of [X[1], X[2], X[3]]) vertical(x, y, y + altura);
    y += altura;
    horizontal(rotulo === null ? X[1] : X[0], X[4], y);
  }

  faixa('EM FORMA');
  for (const l of linhasPernoite.filter(l => l.grupo === 'forma')) linha(l.rotulo, l.tipo, conteudo[l.campo]);
  faixa('OUTROS DESTINOS');
  for (const l of linhasPernoite.filter(l => l.grupo === 'outros')) linha(l.rotulo, l.tipo, conteudo[l.campo]);

  // Punidos: rótulo único mesclado nas três linhas (a última, de impedidos, é mais alta como na planilha).
  const punidos = linhasPernoite.filter(l => l.grupo === 'punidos');
  const inicioPunidos = y;
  punidos.forEach((l, i) => linha(null, l.tipo, conteudo[l.campo], i === punidos.length - 1 ? LINHA * 2.45 : LINHA));
  const fimPunidos = y;
  y = inicioPunidos;
  texto(X[0], X[1], fimPunidos - inicioPunidos, 'Punidos', { negrito: true });
  y = fimPunidos;
  horizontal(X[0], X[4], y);

  // Total (B..D mesclado) e Estado Efetivo (B..C mesclado, D vazio).
  texto(X[0], X[1], LINHA, 'Total', { negrito: true });
  texto(X[1], X[4], LINHA, String(totalPernoite(conteudo)));
  vertical(X[1], y, y + LINHA);
  y += LINHA;
  horizontal(X[0], X[4], y);
  texto(X[0], X[1], LINHA, 'Estado Efetivo', { negrito: true });
  vertical(X[1], y, y + LINHA);
  vertical(X[3], y, y + LINHA);
  y += LINHA;
  horizontal(X[0], X[4], y);

  // Data e assinatura do sargenteante.
  texto(X[0], X[4], LINHA, dataPernoite(data));
  y += LINHA;
  horizontal(X[0], X[4], y);
  y += 7.8;
  texto(X[0], X[4], LINHA, conteudo.sargenteanteNome);
  y += LINHA;
  horizontal(X[0], X[4], y);
  texto(X[0], X[4], 4.2, conteudo.sargenteanteFuncao);
  y += 4.2;
  horizontal(X[1], X[4], y);

  // Bloco inferior: visto do Of Dia à esquerda, unidade à direita.
  const inicioOf = y;
  const esquerda = ['VISTO', '', '______________', 'OF DE DIA BTL'];
  const direita = ['', 'CMA - 12ª RM - 1ª BDA INF SL - C FRON RORAIMA / 7º BIS', '1ª CIA FUZ SL - JAGUAR', ''];
  esquerda.forEach((t, i) => {
    if (i === 3) horizontal(X[0], X[1], y);
    texto(X[0], X[1], LINHA, t, { negrito: i === 0 || i === 3 });
    texto(X[1], X[4], LINHA, direita[i]!, { negrito: true });
    y += LINHA;
  });
  horizontal(X[0], X[1], inicioOf, GROSSA);
  vertical(X[1], inicioOf, y - LINHA, GROSSA);
  vertical(X[1], y - LINHA, y);
  horizontal(X[0], X[1], y);
  y += LINHA; // linha em branco

  // Quatro linhas pautadas para anotações (bordas grossas, como na planilha).
  for (let i = 0; i < 5; i++) {
    horizontal(X[0], X[4], y, GROSSA);
    if (i < 4) y += 5.3;
  }
  texto(X[0], X[4], LINHA, `BOA VISTA - RR, _________/_________/${data.slice(0, 4)}.`, { negrito: true });
  y += LINHA * 2;
  texto(X[0], X[4], LINHA, '___________________________________________________');
  y += LINHA * 2;
  texto(X[0], X[4], LINHA, 'SGT DE DIA 1ª CIA', { negrito: true });
  y += LINHA * 2;
  horizontal(X[0], X[4], y);

  // Moldura externa.
  vertical(X[0], TOPO, y);
  vertical(X[4], TOPO, y);

  return { doc, nomeArquivo: `${nomeArquivoPernoite(data)}.pdf` };
}

/** Gera e baixa o PDF com o nome no padrão "Pern- 21 DE NOVEMBRO DE 2026.pdf". */
export function baixarPdfPernoite(dados: { data: string; conteudo: ConteudoPernoite }) {
  const { doc, nomeArquivo } = montarPdfPernoite(dados);
  doc.save(nomeArquivo);
  return nomeArquivo;
}
