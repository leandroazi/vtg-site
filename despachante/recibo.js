// Recibo do despachante: número, valor por extenso, desenho da folha A4 e PDF, tudo no próprio navegador.
// A folha é clara (gasta pouca tinta), leva a marca VTG como marca d'água e o QR Code da conferência.
import { qr } from "./qr.js?v=28";

const UNIDADES = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const DEZENAS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const CENTENAS = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];

function ate999(n) {
  if (n === 100) return "cem";
  const c = Math.floor(n / 100), r = n % 100, partes = [];
  if (c) partes.push(CENTENAS[c]);
  if (r) partes.push(r < 20 ? UNIDADES[r] : DEZENAS[Math.floor(r / 10)] + (r % 10 ? " e " + UNIDADES[r % 10] : ""));
  return partes.join(" e ");
}
function inteiro(n) {
  const milhoes = Math.floor(n / 1e6), milhares = Math.floor(n / 1000) % 1000, resto = n % 1000, grupos = [];
  if (milhoes) grupos.push({ v: milhoes, t: ate999(milhoes) + (milhoes === 1 ? " milhão" : " milhões") });
  if (milhares) grupos.push({ v: milhares, t: milhares === 1 ? "mil" : ate999(milhares) + " mil" });
  if (resto) grupos.push({ v: resto, t: ate999(resto) });
  // o último grupo entra com "e" quando é menor que cem ou uma centena cheia: "mil e duzentos", "mil duzentos e um"
  return grupos.reduce((s, g, i) => s + (i === 0 ? "" : i === grupos.length - 1 && (g.v < 100 || g.v % 100 === 0) ? " e " : " ") + g.t, "");
}
export function extenso(valor) {
  const total = Math.round(Number(valor) * 100), reais = Math.floor(total / 100), centavos = total % 100, partes = [];
  if (reais) partes.push(inteiro(reais) + (reais === 1 ? " real" : reais % 1e6 === 0 ? " de reais" : " reais"));
  if (centavos) partes.push(inteiro(centavos) + (centavos === 1 ? " centavo" : " centavos"));
  return partes.join(" e ") || "zero real";
}

// mesmo conjunto de pagamentos, mesmo número: reemitir não cria outro recibo
export function numeroRecibo(ids) {
  let h = 2166136261;
  for (const c of [...ids].sort().join("|")) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return "REC-" + h.toString(16).toUpperCase().padStart(8, "0");
}

export const MAX_ITENS = 10;   // cabe numa folha
const L = 1240, A = 1754, M = 70;   // A4 a 150 pontos por polegada

// no máximo "max" linhas; o que não couber termina em "…"
function cortar(c, texto, largura, max) {
  const ls = linhas(c, texto, largura);
  if (ls.length <= max) return ls;
  let fim = ls[max - 1];
  while (fim && c.measureText(fim + "…").width > largura) fim = fim.slice(0, -1);
  return [...ls.slice(0, max - 1), fim + "…"];
}
export function linhas(c, texto, largura) {
  const saida = [];
  let atual = "";
  for (let palavra of String(texto ?? "").split(/\s+/).filter(Boolean)) {
    const junto = atual ? atual + " " + palavra : palavra;
    if (c.measureText(junto).width <= largura) { atual = junto; continue; }
    if (atual) saida.push(atual);
    while (c.measureText(palavra).width > largura && palavra.length > 1) {   // palavra maior que a coluna
      let n = palavra.length - 1;
      while (n > 1 && c.measureText(palavra.slice(0, n)).width > largura) n--;
      saida.push(palavra.slice(0, n)); palavra = palavra.slice(n);
    }
    atual = palavra;
  }
  if (atual) saida.push(atual);
  return saida;
}

// logo do VTG (rodapé e marca d'água, na versão para fundo claro) e a de quem emite (cabeçalho; sem ela, valem as iniciais)
export async function carregarLogos(arquivoEmissor) {
  const abrir = async (src) => { try { const i = new Image(); i.src = src; await i.decode(); return i; } catch { return null; } };
  const url = arquivoEmissor ? URL.createObjectURL(arquivoEmissor) : "";
  const [vtg, emissor] = await Promise.all([abrir("logo-claro.png"), url ? abrir(url) : null]);
  if (url) URL.revokeObjectURL(url);
  return { vtg, emissor };
}

// duas primeiras palavras que dizem algo: "Despachante Exemplo Ltda" → "DE"
const SEM_PESO = new Set(["de", "da", "do", "das", "dos", "e", "ltda", "me", "epp", "eireli", "sa"]);
export function iniciais(nome) {
  const p = String(nome || "").split(/\s+/).map((x) => x.replace(/[^\p{L}\p{N}]/gu, "")).filter((x) => x && !SEM_PESO.has(x.toLowerCase()));
  return p.slice(0, 2).map((x) => x[0]).join("").toUpperCase() || "—";
}

// logo quase branca com fundo transparente: só aparece sobre fundo escuro (no recibo ela é impressa em chumbo)
export function fundoEscuro(img) {
  const tela = document.createElement("canvas"); tela.width = tela.height = 40;
  const g = tela.getContext("2d"); g.drawImage(img, 0, 0, 40, 40);
  const px = g.getImageData(0, 0, 40, 40).data;
  let luz = 0, cheios = 0;
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 127) { luz += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]; cheios++; }
  return cheios > 0 && cheios < 1520 && luz / cheios > 215;
}

// mesmas cores dos documentos do app (laudo em PDF)
export const TINTA = "#0b1b2b", SUAVE = "#5b6b7d", FUNDO = "#f3f6fa", BORDA = "#d5dde8";

// logo clara demais para o papel: repinta de chumbo, mantendo o recorte
export function emChumbo(img) {
  const tela = document.createElement("canvas"); tela.width = img.naturalWidth; tela.height = img.naturalHeight;
  const g = tela.getContext("2d"); g.drawImage(img, 0, 0);
  g.globalCompositeOperation = "source-in"; g.fillStyle = TINTA; g.fillRect(0, 0, tela.width, tela.height);
  return tela;
}

// marca d'água: uma única logo do VTG, em diagonal, ocupando quase a folha toda; bem clara para não atrapalhar a leitura
function marcaDagua(c, img) {
  c.save(); c.globalAlpha = 0.06; c.translate(L / 2, A / 2); c.rotate(-Math.atan2(A, L));
  const w = 1520;
  if (img) { const h = w * img.naturalHeight / img.naturalWidth; c.drawImage(img, -w / 2, -h / 2, w, h); }
  else { c.fillStyle = TINTA; c.textAlign = "center"; c.textBaseline = "middle"; c.font = "800 520px -apple-system, \"Segoe UI\", Roboto, Helvetica, Arial, sans-serif"; c.fillText("VTG", 0, 0, w); }
  c.restore();
}

export function desenharRecibo(d, canvas) {
  canvas.width = L; canvas.height = A;
  const c = canvas.getContext("2d"), reais = (n) => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  c.fillStyle = "#fff"; c.fillRect(0, 0, L, A);
  c.textBaseline = "alphabetic";
  const fonte = (tam, peso = 400) => (c.font = `${peso} ${tam}px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`);
  const texto = (t, x, y, cor = TINTA, alinhar = "left") => { c.fillStyle = cor; c.textAlign = alinhar; c.fillText(t, x, y); };
  const risco = (y, cor = "#e4e8ef", esp = 1) => { c.strokeStyle = cor; c.lineWidth = esp; c.beginPath(); c.moveTo(M, y); c.lineTo(L - M, y); c.stroke(); };
  const bloco = (t, x, y, largura, altura, cor = TINTA, max = 9) => {
    const ls = cortar(c, t, largura, max);
    ls.forEach((l, i) => texto(l, x, y + i * altura, cor));
    return y + ls.length * altura;
  };
  const caixa = (x, y, largura, altura, cor, raio = 14) => { c.fillStyle = cor; c.beginPath(); if (c.roundRect) c.roundRect(x, y, largura, altura, raio); else c.rect(x, y, largura, altura); c.fill(); };
  const logo = (img, x, y, altura) => {
    if (!img) return false;
    c.drawImage(img, x, y, altura * img.naturalWidth / img.naturalHeight, altura);
    return true;
  };
  const e = d.emissor || {}, r = d.responsavel || {}, logos = d.logos || {};

  const azul = c.createLinearGradient(M, 0, L - M, 0);
  azul.addColorStop(0, "#008ffd"); azul.addColorStop(1, "#00b9ff");

  // topo: a logo (ou as iniciais) de quem emite; o VTG fica no rodapé
  const marca = logos.emissor;
  if (marca) {
    const k = Math.min(320 / marca.naturalWidth, 104 / marca.naturalHeight), w = marca.naturalWidth * k, h = marca.naturalHeight * k;
    c.drawImage(fundoEscuro(marca) ? emChumbo(marca) : marca, M, 123 - h / 2, w, h);
  } else {
    caixa(M, 76, 94, 94, "#008ffd", 18);
    fonte(40, 800); texto(iniciais(e.nome || r.nome), M + 47, 137, "#fff", "center");
  }
  fonte(32, 800); texto("RECIBO DE PAGAMENTO", L - M, 116, TINTA, "right");
  fonte(21); texto(`Nº ${d.numero}  ·  Emitido em ${d.emissao}`, L - M, 156, SUAVE, "right");
  caixa(M, 196, L - 2 * M, 6, azul, 3);

  // emitente e valor
  caixa(L - M - 390, 232, 390, 138, FUNDO);
  fonte(18, 700); texto("VALOR RECEBIDO", L - M - 195, 274, SUAVE, "center");
  fonte(46, 800); texto(reais(d.total), L - M - 195, 338, TINTA, "center");
  fonte(18, 700); texto("EMITENTE", M, 256, SUAVE);
  fonte(30, 700);
  let y = bloco(e.nome || r.nome || "Despachante", M, 294, 650, 36, TINTA, 2);
  fonte(21);
  y = bloco([e.telefone ? "Tel. " + e.telefone : "", [e.cidade, e.uf].filter(Boolean).join("/")].filter(Boolean).join("  ·  "), M, y - 4, 650, 30, SUAVE, 1);
  // nome e CPF numa linha; se não couber, o CPF desce inteiro para a linha de baixo
  const quem = [r.nome, r.cpf ? "CPF " + r.cpf : ""].filter(Boolean), junto = quem.join("  ·  ");
  for (const linha of c.measureText(junto).width <= 650 ? [junto] : quem) y = bloco(linha, M, y, 650, 30, SUAVE, 1);

  fonte(27);
  y = bloco(`Recebi de ${d.vendedor || "—"}${d.vendedorCpf ? ", CPF " + d.vendedorCpf + "," : ""} a quantia de ${reais(d.total)} (${extenso(d.total)}), referente a serviços de despachante, conforme abaixo:`, M, Math.max(y, 384) + 44, L - 2 * M, 42);

  // itens
  const col = { data: M + 16, veiculo: M + 166, servico: M + 436, forma: M + 756, valor: L - M - 16 };
  y += 8;
  caixa(M, y, L - 2 * M, 46, FUNDO, 8);
  fonte(19, 700);
  for (const [t, x] of [["Recebido em", col.data], ["Veículo", col.veiculo], ["Serviço", col.servico], ["Forma", col.forma]]) texto(t, x, y + 30, SUAVE);
  texto("Valor", col.valor, y + 30, SUAVE, "right");
  y += 80;
  // com muitos itens a linha fica mais baixa, para sobrar o espaço da assinatura
  const apertado = d.itens.length > 8, passo = apertado ? 24 : 27;
  const porDescricao = apertado ? 2 : Math.min(5, Math.max(2, Math.floor((540 / d.itens.length - 8) / 27)));
  for (const it of d.itens) {
    fonte(21);
    texto(it.data, col.data, y);
    const desc = cortar(c, it.descricao, 300, porDescricao);
    desc.forEach((l, i) => texto(l, col.servico, y + i * passo));
    cortar(c, it.veiculo, 250, 1).forEach((l) => texto(l, col.veiculo, y));
    texto(it.forma || "—", col.forma, y);
    texto(reais(it.valor), col.valor, y, TINTA, "right");
    fonte(21, 700); texto(it.placa || "", col.veiculo, y + passo);
    y += Math.max(2, desc.length) * passo + (apertado ? 6 : 8);
    risco(y - (apertado ? 25 : 30));
  }
  d.fim = y;
  fonte(30, 800); texto(reais(d.total), col.valor, y + 14, TINTA, "right");
  texto("Total", col.valor - c.measureText(reais(d.total)).width - 36, y + 14, TINTA, "right");

  // quitação e assinatura: a linha fica embaixo, à esquerda, com um vão livre acima para o carimbo da assinatura gov.br
  const base = Math.max(y + 62, 1280), linha = Math.max(1534, base + 252), meio = M + 310;
  fonte(25); texto("Pelo que firmo o presente, dando quitação dos valores acima.", M, base);
  texto([[e.cidade, e.uf].filter(Boolean).join("/"), d.hoje].filter(Boolean).join(", ") + ".", M, base + 40);
  c.strokeStyle = TINTA; c.lineWidth = 2; c.beginPath(); c.moveTo(M, linha); c.lineTo(M + 620, linha); c.stroke();
  fonte(25, 700); texto(r.nome || e.nome || "Despachante", meio, linha + 32, TINTA, "center");
  fonte(21); texto([r.cpf ? "CPF " + r.cpf : "", e.nome].filter(Boolean).join("  ·  "), meio, linha + 60, SUAVE, "center");
  d.vao = linha - (base + 52);   // altura livre para assinar

  // rodapé claro com a logo do VTG
  risco(A - 92, BORDA, 2);
  if (!logo(logos.vtg, M, A - 74, 34)) { fonte(28, 800); texto("VTG", M, A - 46); }
  fonte(19); texto("Gerado pelo portal VTG  ·  vtgmotors.com.br  ·  Este recibo não substitui nota fiscal.", L - M, A - 49, SUAVE, "right");

  marcaDagua(c, logos.vtg);

  // conferência: o QR Code vai por cima da marca d'água, em fundo branco, para o celular ler sem falha
  if (d.conferencia) {
    const m = qr(d.conferencia.endereco), lado = 6, tam = m.length * lado, x0 = L - M - tam - 30, y0 = linha + 2 - tam;
    c.fillStyle = "#fff"; c.fillRect(x0 - 24, y0 - 24, tam + 48, tam + 48);
    c.fillStyle = "#000";
    m.forEach((l, i) => l.forEach((escuro, j) => { if (escuro) c.fillRect(x0 + j * lado, y0 + i * lado, lado, lado); }));
    fonte(19, 700); texto("Confira este recibo e o valor", x0 + tam / 2, linha + 46, TINTA, "center");
    fonte(18); texto(d.conferencia.codigo, x0 + tam / 2, linha + 72, SUAVE, "center");
  }
  return canvas;
}

// PDF de uma folha A4 com a imagem JPEG do recibo
export function pdfDeJpeg(jpeg, largura = L, altura = A) {
  const enc = new TextEncoder(), partes = [], posicoes = [];
  let tamanho = 0;
  const por = (x) => { const b = typeof x === "string" ? enc.encode(x) : x; partes.push(b); tamanho += b.length; };
  const obj = (n, corpo, fluxo) => {
    posicoes[n] = tamanho;
    por(`${n} 0 obj\n${corpo}\n`);
    if (fluxo) { por("stream\n"); por(fluxo); por("\nendstream\n"); }
    por("endobj\n");
  };
  const desenho = enc.encode("q 595.28 0 0 841.89 0 0 cm /Im0 Do Q");
  por("%PDF-1.4\n"); por(new Uint8Array([37, 226, 227, 207, 211, 10]));
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  obj(3, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>");
  obj(4, `<< /Type /XObject /Subtype /Image /Width ${largura} /Height ${altura} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`, jpeg);
  obj(5, `<< /Length ${desenho.length} >>`, desenho);
  const inicio = tamanho;
  por("xref\n0 6\n0000000000 65535 f \n");
  for (let n = 1; n <= 5; n++) por(String(posicoes[n]).padStart(10, "0") + " 00000 n \n");
  por(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${inicio}\n%%EOF\n`);
  const saida = new Uint8Array(tamanho);
  let p = 0;
  for (const b of partes) { saida.set(b, p); p += b.length; }
  return saida;
}
