// Relatório de serviço de despachante: o mesmo desenho do recibo (folha A4, logo de quem emite, rodapé VTG),
// sem marca d'água e com quantas páginas forem precisas. Tudo é montado no próprio navegador.
import { linhas, iniciais, fundoEscuro, emChumbo, TINTA, SUAVE, FUNDO, BORDA } from "./recibo.js?v=32";

export const TITULO = "Relatório de serviço de despachante";
export const L = 1240, A = 1754;   // A4 a 150 pontos por polegada
const M = 70, FIM = A - 120;       // margem e limite do conteúdo (abaixo dele fica o rodapé)
const LETRA = "-apple-system, \"Segoe UI\", Roboto, Helvetica, Arial, sans-serif";

// d: { emissao, placa, emissor, responsavel, logos, situacao, situacaoDetalhe, veiculo: [[rótulo, valor]],
//      pessoas: [{ papel, linhas: [] }], tabelas: [{ titulo, colunas: [{ nome, peso, direita }], linhas: [[]], total }] }
// novaTela: devolve um <canvas> vazio; o retorno é a lista de folhas desenhadas
export function desenharRelatorio(d, novaTela) {
  const folhas = [];
  let c, y;
  const fonte = (tam, peso = 400) => (c.font = `${peso} ${tam}px ${LETRA}`);
  const texto = (t, x, yy, cor = TINTA, alinhar = "left", max) => { c.fillStyle = cor; c.textAlign = alinhar; c.fillText(t, x, yy, max); };
  const risco = (yy, cor = "#e4e8ef", esp = 1) => { c.strokeStyle = cor; c.lineWidth = esp; c.beginPath(); c.moveTo(M, yy); c.lineTo(L - M, yy); c.stroke(); };
  const caixa = (x, yy, w, h, cor, raio = 12) => { c.fillStyle = cor; c.beginPath(); if (c.roundRect) c.roundRect(x, yy, w, h, raio); else c.rect(x, yy, w, h); c.fill(); };

  const novaFolha = () => {
    const tela = novaTela();
    tela.width = L; tela.height = A;
    c = tela.getContext("2d");
    c.fillStyle = "#fff"; c.fillRect(0, 0, L, A);
    c.textBaseline = "alphabetic";
    folhas.push(tela);
    y = M;
    if (folhas.length > 1) {
      fonte(19, 700); texto(`${TITULO}  ·  ${d.placa || ""}`, M, y + 16, SUAVE);
      risco(y + 32, BORDA, 2);
      y += 50;
    }
  };
  const garantir = (h) => { if (y + h <= FIM) return false; novaFolha(); return true; };
  const secao = (titulo, junto = 140) => {
    garantir(junto);
    y += 18; fonte(18, 700); texto(titulo.toUpperCase(), M, y + 16, SUAVE);
    risco(y + 28, BORDA, 2);
    y += 40;
  };

  novaFolha();
  const e = d.emissor || {}, r = d.responsavel || {}, logos = d.logos || {};

  // topo: igual ao do recibo
  const marca = logos.emissor;
  if (marca) {
    const k = Math.min(300 / marca.naturalWidth, 104 / marca.naturalHeight), w = marca.naturalWidth * k, h = marca.naturalHeight * k;
    c.drawImage(fundoEscuro(marca) ? emChumbo(marca) : marca, M, 123 - h / 2, w, h);
  } else {
    caixa(M, 76, 94, 94, "#008ffd", 18);
    fonte(40, 800); texto(iniciais(e.nome || r.nome), M + 47, 137, "#fff", "center");
  }
  fonte(29, 800); texto(TITULO.toUpperCase(), L - M, 116, TINTA, "right", L - 2 * M - 320);
  fonte(21); texto([d.placa ? "Placa " + d.placa : "", "Emitido em " + d.emissao].filter(Boolean).join("  ·  "), L - M, 156, SUAVE, "right");
  const azul = c.createLinearGradient(M, 0, L - M, 0);
  azul.addColorStop(0, "#008ffd"); azul.addColorStop(1, "#00b9ff");
  caixa(M, 196, L - 2 * M, 6, azul, 3);

  // quem presta o serviço, à esquerda; situação atual, à direita
  caixa(L - M - 390, 232, 390, 138, FUNDO);
  fonte(18, 700); texto("SITUAÇÃO", L - M - 195, 270, SUAVE, "center");
  fonte(30, 800); texto(d.situacao || "", L - M - 195, 316, TINTA, "center", 360);
  fonte(19); texto(d.situacaoDetalhe || "", L - M - 195, 350, SUAVE, "center", 360);
  fonte(18, 700); texto("DESPACHANTE", M, 256, SUAVE);
  fonte(30, 700);
  let yy = 294;
  for (const l of linhas(c, e.nome || r.nome || "Despachante", 650).slice(0, 2)) { texto(l, M, yy); yy += 36; }
  fonte(21);
  for (const l of [[e.telefone ? "Tel. " + e.telefone : "", [e.cidade, e.uf].filter(Boolean).join("/")].filter(Boolean).join("  ·  "), r.nome ? "Responsável: " + r.nome : ""].filter(Boolean)) { texto(l, M, yy - 4, SUAVE, "left", 650); yy += 30; }
  y = Math.max(yy, 380);

  // veículo: quatro colunas de rótulo e valor
  secao("Veículo");
  const lc = (L - 2 * M) / 4;
  let col = 0, alt = 0;
  for (const [rotulo, valor] of d.veiculo || []) {
    if (!String(valor || "").trim()) continue;
    fonte(21, 700);
    const larga = c.measureText(String(valor)).width > lc - 16;
    const usa = larga ? 2 : 1;
    if (col + usa > 4) { y += alt + 12; col = 0; alt = 0; }
    if (col === 0) garantir(80);
    const x = M + col * lc;
    fonte(17); texto(rotulo, x, y + 16, SUAVE);
    fonte(21, 700);
    const ls = linhas(c, valor, usa * lc - 16).slice(0, 2);
    ls.forEach((l, i) => texto(l, x, y + 44 + i * 26));
    alt = Math.max(alt, 44 + (ls.length - 1) * 26 + 6);
    col += usa;
  }
  y += alt;

  // proprietário e comprador lado a lado
  if ((d.pessoas || []).length) {
    secao("Proprietário e comprador", 170);
    const meia = (L - 2 * M) / 2;
    let fundoBloco = y;
    d.pessoas.forEach((p, i) => {
      const x = M + i * meia;
      fonte(17); texto(p.papel, x, y + 16, SUAVE);
      let py = y + 44;
      p.linhas.forEach((t, k) => { fonte(k === 0 ? 23 : 20, k === 0 ? 700 : 400); for (const l of linhas(c, t, meia - 24).slice(0, 2)) { texto(l, x, py, k === 0 ? TINTA : SUAVE); py += 28; } });
      fundoBloco = Math.max(fundoBloco, py);
    });
    y = fundoBloco - 8;
  }

  // tabelas: andamento, documentos, valores
  const ALT = 26;
  for (const t of d.tabelas || []) {
    const soma = t.colunas.reduce((s, x) => s + x.peso, 0);
    const larg = t.colunas.map((x) => (x.peso / soma) * (L - 2 * M));
    const posx = larg.map((_, i) => M + larg.slice(0, i).reduce((s, w) => s + w, 0));
    const escreve = (celulas, base, cor) => celulas.forEach((ls, i) => ls.forEach((l, k) => texto(l, t.colunas[i].direita ? posx[i] + larg[i] - 12 : posx[i] + 12, base + k * ALT, cor, t.colunas[i].direita ? "right" : "left")));
    const cabecalho = () => {
      caixa(M, y, L - 2 * M, 40, FUNDO, 8);
      fonte(18, 700); escreve(t.colunas.map((x) => [x.nome]), y + 27, SUAVE);
      y += 44;
    };
    secao(t.titulo, 160);
    cabecalho();
    for (const linha of t.linhas) {
      fonte(20);
      const celulas = linha.map((v, i) => linhas(c, v, larg[i] - 24));
      const h = Math.max(1, ...celulas.map((x) => x.length)) * ALT + 12;
      if (garantir(h)) cabecalho();
      fonte(20); escreve(celulas, y + 25, TINTA);
      y += h;
      risco(y);
    }
    if (t.total) {
      garantir(50);
      fonte(24, 800); texto("Total", L - M - 260, y + 34, TINTA, "right"); texto(t.total, L - M - 12, y + 34, TINTA, "right");
      y += 46;
    }
  }

  // rodapé em todas as folhas, depois de saber quantas são
  folhas.forEach((tela, i) => {
    c = tela.getContext("2d"); c.textBaseline = "alphabetic";
    risco(A - 92, BORDA, 2);
    const v = logos.vtg;
    if (v) c.drawImage(v, M, A - 74, 34 * v.naturalWidth / v.naturalHeight, 34);
    else { fonte(28, 800); texto("VTG", M, A - 46); }
    fonte(19); texto(`Gerado pelo portal VTG (vtgmotors.com.br)  ·  Não substitui documentos do Detran  ·  Página ${i + 1} de ${folhas.length}`, L - M, A - 49, SUAVE, "right");
  });
  return folhas;
}

// PDF A4 com uma imagem JPEG por página e o nome do documento nas propriedades
export function pdfDeFolhas(jpegs, titulo = TITULO, largura = L, altura = A) {
  const enc = new TextEncoder(), partes = [], posicoes = [];
  let tamanho = 0;
  const por = (x) => { const b = typeof x === "string" ? enc.encode(x) : x; partes.push(b); tamanho += b.length; };
  const obj = (n, corpo, fluxo) => {
    posicoes[n] = tamanho;
    por(`${n} 0 obj\n${corpo}\n`);
    if (fluxo) { por("stream\n"); por(fluxo); por("\nendstream\n"); }
    por("endobj\n");
  };
  // UTF-16 em hexadecimal: é como o PDF guarda texto com acento
  const hex = "FEFF" + Array.from({ length: titulo.length }, (_, i) => titulo.charCodeAt(i).toString(16).padStart(4, "0")).join("").toUpperCase();
  const paginas = jpegs.map((_, i) => 3 + i * 3), info = 3 + jpegs.length * 3;
  por("%PDF-1.4\n"); por(new Uint8Array([37, 226, 227, 207, 211, 10]));
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, `<< /Type /Pages /Kids [${paginas.map((n) => n + " 0 R").join(" ")}] /Count ${jpegs.length} >>`);
  jpegs.forEach((jpeg, i) => {
    const n = paginas[i], desenho = enc.encode("q 595.28 0 0 841.89 0 0 cm /Im0 Do Q");
    obj(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 ${n + 1} 0 R >> >> /Contents ${n + 2} 0 R >>`);
    obj(n + 1, `<< /Type /XObject /Subtype /Image /Width ${largura} /Height ${altura} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`, jpeg);
    obj(n + 2, `<< /Length ${desenho.length} >>`, desenho);
  });
  obj(info, `<< /Title <${hex}> >>`);
  const inicio = tamanho;
  por(`xref\n0 ${info + 1}\n0000000000 65535 f \n`);
  for (let n = 1; n <= info; n++) por(String(posicoes[n]).padStart(10, "0") + " 00000 n \n");
  por(`trailer\n<< /Size ${info + 1} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${inicio}\n%%EOF\n`);
  const saida = new Uint8Array(tamanho);
  let p = 0;
  for (const b of partes) { saida.set(b, p); p += b.length; }
  return saida;
}
