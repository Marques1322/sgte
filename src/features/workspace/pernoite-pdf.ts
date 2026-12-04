import { jsPDF } from 'jspdf';
import { dataPernoite, linhasPernoite, nomeArquivoPernoite, quantidade, tituloPernoite, totalPernoite, type ConteudoPernoite } from './pernoite';

// A4 retrato com as margens da planilha (esq./dir. 0,25", sup. 0,75").
const ESQ = 6.35;
const TOPO = 19;
const LARGURA = 210 - ESQ * 2;
// Larguras das colunas A..G na planilha (em caracteres), convertidas para proporção da página.
const PESOS = [12.57, 9.43, 18.14, 13.71, 11.29, 17.29, 6.14];
const SOMA = PESOS.reduce((a, b) => a + b, 0);
const COL = PESOS.map(p => (p / SOMA) * LARGURA);
const X = COL.reduce<number[]>((xs, w, i) => [...xs, (xs[i] ?? ESQ) + w], [ESQ]);
const PT = 0.3528; // mm por ponto
const FINA = 0.2;
const MEDIA = 0.5;

type Opcoes = { negrito?: boolean; alinhamento?: 'left' | 'center'; bordas?: string; espessura?: number };

/** Monta o PDF do pernoite no layout da planilha da 1ª Cia. */
export function montarPdfPernoite({ data, conteudo }: { data: string; conteudo: ConteudoPernoite }) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  let y = TOPO;

  /** Célula que vai da coluna `de` até `ate` (0 = A … 6 = G). Bordas: E D C B (esquerda, direita, cima, baixo). */
  function celula(de: number, ate: number, altura: number, texto: string, o: Opcoes = {}) {
    const x0 = X[de]!;
    const x1 = X[ate + 1]!;
    if (texto) {
      doc.setFont('helvetica', o.negrito ? 'bold' : 'normal');
      const largura = x1 - x0 - 2;
      const linhas: string[] = doc.splitTextToSize(texto, largura);
      const alturaLinha = 10 * PT * 1.15;
      const inicio = y + (altura - linhas.length * alturaLinha) / 2 + alturaLinha * 0.78;
      linhas.forEach((l, i) => {
        if (o.alinhamento === 'left') doc.text(l, x0 + 1, inicio + i * alturaLinha);
        else doc.text(l, (x0 + x1) / 2, inicio + i * alturaLinha, { align: 'center' });
      });
    }
    const b = o.bordas ?? '';
    doc.setLineWidth(o.espessura ?? FINA);
    if (b.includes('E')) doc.line(x0, y, x0, y + altura);
    if (b.includes('D')) doc.line(x1, y, x1, y + altura);
    if (b.includes('C')) doc.line(x0, y, x1, y);
    if (b.includes('B')) doc.line(x0, y + altura, x1, y + altura);
  }
  /** Linha com bordas laterais da moldura (A esquerda, G direita). */
  function moldura(altura: number) {
    doc.setLineWidth(FINA);
    doc.line(X[0]!, y, X[0]!, y + altura);
    doc.line(X[7]!, y, X[7]!, y + altura);
  }
  const alturaPara = (texto: string, colunas: number, minimo: number) => {
    doc.setFont('helvetica', 'normal');
    const largura = COL.slice(2, 2 + colunas).reduce((a, b) => a + b, 0) - 2;
    const n = (doc.splitTextToSize(texto || ' ', largura) as string[]).length;
    return Math.max(minimo, n * 10 * PT * 1.15 + 1.6);
  };
  const H = 14.4 * PT; // altura padrão da linha (14,4 pt)

  // Cabeçalho: "Visto / Cmt SU" à esquerda e o órgão à direita.
  const cabecalho = ['MINISTÉRIO DA DEFESA', 'EXERCITO BRASILEIRO', 'COMANDO DE FRONTEIRA RORAIMA/7° BATALHÃO DE INFANTARIA DE SELVA', '(Contigente do Rio Branco/1920)', 'BATALHÃO FORTE SÃO JOAQUIM'];
  const esquerda = ['', 'Visto', '', '________________', 'Cmt SU'];
  doc.setLineWidth(FINA);
  doc.line(X[0]!, y, X[7]!, y);
  cabecalho.forEach((linha, i) => {
    moldura(H);
    celula(0, 0, H, esquerda[i]!, { negrito: true, bordas: i === 0 ? 'B' : '' , espessura: MEDIA });
    if (i > 0) { doc.setLineWidth(MEDIA); doc.line(X[1]!, y, X[1]!, y + H); }
    celula(1, 6, H, linha, { negrito: true });
    y += H;
  });
  doc.setLineWidth(MEDIA);
  doc.line(X[0]!, y, X[1]!, y);
  moldura(H);
  y += H;

  // Título.
  celula(0, 6, H, tituloPernoite(data), { negrito: true, bordas: 'EDB' });
  y += H;
  celula(0, 6, 13.5 * PT, 'EM FORMA', { negrito: true, bordas: 'EDCB' });
  y += 13.5 * PT;
  for (let c = 0; c < 7; c++) celula(c, c, 13.5 * PT, '', { bordas: 'EDCB' });
  y += 13.5 * PT;

  const linhaDados = (rotulo: string, tipo: string, nomes: string, mostrarRotulo = true, alturaMin = H) => {
    const altura = alturaPara(nomes, 4, alturaMin);
    if (mostrarRotulo) celula(0, 0, altura, rotulo, { negrito: true, bordas: 'EDCB' });
    else celula(0, 0, altura, '', { bordas: 'ED' });
    celula(1, 1, altura, tipo, { negrito: true, bordas: 'EDCB' });
    celula(2, 5, altura, nomes.toUpperCase(), { alinhamento: 'left', bordas: 'EDCB' });
    celula(6, 6, altura, String(quantidade(nomes)), { bordas: 'EDCB' });
    y += altura;
  };

  for (const l of linhasPernoite.filter(l => l.grupo === 'forma')) linhaDados(l.rotulo, l.tipo, conteudo[l.campo]);
  celula(0, 6, 15 * PT, 'OUTROS DESTINOS', { negrito: true, bordas: 'EDCB' });
  y += 15 * PT;
  for (const l of linhasPernoite.filter(l => l.grupo === 'outros')) linhaDados(l.rotulo, l.tipo, conteudo[l.campo]);

  // Punidos: rótulo único mesclado nas três linhas.
  const punidos = linhasPernoite.filter(l => l.grupo === 'punidos');
  const inicioPunidos = y;
  const alturas = punidos.map(l => alturaPara(conteudo[l.campo], 4, H));
  punidos.forEach((l, i) => {
    const altura = alturas[i]!;
    celula(1, 1, altura, l.tipo, { negrito: true, bordas: 'EDCB' });
    celula(2, 5, altura, conteudo[l.campo].toUpperCase(), { alinhamento: 'left', bordas: 'EDCB' });
    celula(6, 6, altura, String(quantidade(conteudo[l.campo])), { bordas: 'EDCB' });
    y += altura;
  });
  const fimPunidos = y;
  y = inicioPunidos;
  celula(0, 0, fimPunidos - inicioPunidos, 'Punidos', { negrito: true, bordas: 'EDCB' });
  y = fimPunidos;

  celula(0, 0, 15 * PT, 'Total', { negrito: true, bordas: 'EDCB' });
  celula(1, 6, 15 * PT, String(totalPernoite(conteudo)), { bordas: 'EDCB' });
  y += 15 * PT;
  celula(0, 0, 15 * PT, 'Estado Efetivo', { negrito: true, bordas: 'EDCB' });
  celula(1, 5, 15 * PT, '', { bordas: 'EDCB' });
  celula(6, 6, 15 * PT, '', { bordas: 'EDCB' });
  y += 15 * PT;
  celula(0, 0, H, 'Soldados EV', { negrito: true, bordas: 'EDCB' });
  celula(1, 1, H, String(conteudo.soldadosEv), { negrito: true, bordas: 'EDCB' });
  for (let c = 2; c < 7; c++) celula(c, c, H, '', { bordas: 'EDCB' });
  y += H;

  // Data, assinatura do sargenteante.
  celula(0, 6, 15.8 * PT, dataPernoite(data), { bordas: 'EDCB' });
  y += 15.8 * PT;
  moldura(21.8 * PT);
  y += 21.8 * PT;
  moldura(H);
  celula(0, 6, H, conteudo.sargenteanteNome, {});
  y += H;
  celula(0, 6, H, conteudo.sargenteanteFuncao, { bordas: 'EDCB' });
  y += H;

  // Bloco inferior: visto do Of Dia e recibo do Sgt Dia.
  const visto = ['VISTO', '', '_________________', 'OF DE DIA BTL'];
  const direita = ['', 'CMA - 12ª RM - 1ª BDA INF SL - C FRON RORAIMA / 7º BIS', '1ª CIA FUZ SL - JAGUAR', ''];
  visto.forEach((t, i) => {
    moldura(H);
    celula(0, 0, H, t, { negrito: i === 0 || i === 3, bordas: i === 3 ? 'CB' : '' });
    doc.setLineWidth(MEDIA);
    doc.line(X[1]!, y, X[1]!, y + H);
    celula(1, 6, H, direita[i]!, { negrito: true });
    y += H;
  });
  // Linhas para anotações (bordas médias, como na planilha).
  for (let i = 0; i < 5; i++) {
    moldura(15 * PT);
    doc.setLineWidth(MEDIA);
    doc.line(X[0]!, y + 15 * PT, X[7]!, y + 15 * PT);
    y += 15 * PT;
  }
  moldura(H);
  celula(0, 6, H, `BOA VISTA - RR, _________/_________/${data.slice(0, 4)}.`, { negrito: true });
  y += H;
  moldura(H);
  y += H;
  moldura(H);
  celula(0, 6, H, '___________________________________________________', {});
  y += H;
  moldura(H);
  y += H;
  moldura(H);
  celula(0, 6, H, 'SGT DE DIA 1ª CIA', { negrito: true, bordas: 'B' });
  y += H;

  return { doc, nomeArquivo: `${nomeArquivoPernoite(data)}.pdf` };
}

/** Gera e baixa o PDF com o nome no padrão "Pern- 21 DE NOVEMBRO DE 2026.pdf". */
export function baixarPdfPernoite(dados: { data: string; conteudo: ConteudoPernoite }) {
  const { doc, nomeArquivo } = montarPdfPernoite(dados);
  doc.save(nomeArquivo);
  return nomeArquivo;
}
