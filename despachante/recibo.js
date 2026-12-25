// Recibo do despachante: número, valor por extenso, desenho da folha A4 e PDF, tudo no próprio navegador.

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
const L = 1240, A = 1754, M = 90;   // A4 a 150 pontos por polegada

// no máximo "max" linhas; o que não couber termina em "…"
function cortar(c, texto, largura, max) {
  const ls = linhas(c, texto, largura);
  if (ls.length <= max) return ls;
  let fim = ls[max - 1];
  while (fim && c.measureText(fim + "…").width > largura) fim = fim.slice(0, -1);
  return [...ls.slice(0, max - 1), fim + "…"];
}
function linhas(c, texto, largura) {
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

export function desenharRecibo(d, canvas) {
  canvas.width = L; canvas.height = A;
  const c = canvas.getContext("2d"), reais = (n) => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  c.fillStyle = "#fff"; c.fillRect(0, 0, L, A);
  c.textBaseline = "alphabetic";
  const fonte = (tam, peso = 400) => (c.font = `${peso} ${tam}px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`);
  const texto = (t, x, y, cor = "#111", alinhar = "left") => { c.fillStyle = cor; c.textAlign = alinhar; c.fillText(t, x, y); };
  const risco = (y, cor = "#c9ced8", esp = 2) => { c.strokeStyle = cor; c.lineWidth = esp; c.beginPath(); c.moveTo(M, y); c.lineTo(L - M, y); c.stroke(); };
  const bloco = (t, x, y, largura, altura, cor = "#111", max = 9) => {
    const ls = linhas(c, t, largura).slice(0, max);
    ls.forEach((l, i) => texto(l, x, y + i * altura, cor));
    return y + ls.length * altura;
  };
  const e = d.emissor || {};
  fonte(40, 700);
  let y = bloco(e.nome || d.responsavel?.nome || "Despachante", M, 140, 640, 48, "#111", 2);
  fonte(24);
  y = bloco([e.telefone ? "Tel. " + e.telefone : "", [e.cidade, e.uf].filter(Boolean).join("/")].filter(Boolean).join("  ·  "), M, y, 640, 32, "#555", 2);
  fonte(52, 800); texto("RECIBO", L - M, 140, "#0b3a75", "right");
  fonte(24); texto("Nº " + d.numero, L - M, 178, "#555", "right");
  fonte(46, 700); texto(reais(d.total), L - M, 244, "#111", "right");
  y = Math.max(y, 276) + 8;
  risco(y, "#0b3a75", 4);

  fonte(29);
  y = bloco(`Recebi de ${d.vendedor || "—"} a quantia de ${reais(d.total)} (${extenso(d.total)}), referente a serviços de despachante, conforme abaixo:`, M, y + 70, L - 2 * M, 44);

  const col = { data: M, veiculo: M + 150, servico: M + 420, forma: M + 740, valor: L - M };
  y += 40;
  fonte(22, 700);
  for (const [t, x] of [["Recebido em", col.data], ["Veículo", col.veiculo], ["Serviço", col.servico], ["Forma", col.forma]]) texto(t, x, y, "#555");
  texto("Valor", col.valor, y, "#555", "right");
  risco(y + 16);
  y += 54;
  const porDescricao = Math.min(5, Math.max(2, Math.floor((680 / d.itens.length - 12) / 28)));
  for (const it of d.itens) {
    fonte(22);
    texto(it.data, col.data, y);
    const desc = cortar(c, it.descricao, 300, porDescricao);
    desc.forEach((l, i) => texto(l, col.servico, y + i * 28));
    cortar(c, it.veiculo, 250, 1).forEach((l) => texto(l, col.veiculo, y));
    texto(it.forma || "—", col.forma, y);
    texto(reais(it.valor), col.valor, y, "#111", "right");
    fonte(22, 700); texto(it.placa || "", col.veiculo, y + 28);
    y += Math.max(2, desc.length) * 28 + 10;
    risco(y - 30, "#e4e7ee", 1);
  }
  d.fim = y;
  fonte(30, 700); texto(reais(d.total), col.valor, y + 16, "#111", "right");
  texto("Total", col.valor - c.measureText(reais(d.total)).width - 36, y + 16, "#111", "right");

  const rodapeY = Math.max(y + 100, 1400);
  fonte(27); texto("Pelo que firmo o presente, dando quitação dos valores acima.", M, rodapeY);
  texto([[e.cidade, e.uf].filter(Boolean).join("/"), d.hoje].filter(Boolean).join(", ") + ".", M, rodapeY + 50);
  c.strokeStyle = "#111"; c.lineWidth = 2; c.beginPath(); c.moveTo(L / 2 - 300, rodapeY + 160); c.lineTo(L / 2 + 300, rodapeY + 160); c.stroke();
  fonte(26, 700); texto(d.responsavel?.nome || e.nome || "Despachante", L / 2, rodapeY + 196, "#111", "center");
  fonte(22); texto([d.responsavel?.cpf ? "CPF " + d.responsavel.cpf : "", e.nome].filter(Boolean).join("  ·  "), L / 2, rodapeY + 230, "#555", "center");
  fonte(19); texto("Emitido pelo despachante no portal VTG. Este recibo não substitui nota fiscal.", L / 2, A - 50, "#777", "center");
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
