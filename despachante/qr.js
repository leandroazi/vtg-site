// QR Code feito no próprio navegador, sem biblioteca: modo byte, correção M, versões 1 a 6 (até 106 bytes).
// Devolve a grade de módulos: qr(texto)[linha][coluna] === true é um módulo escuro.

const VERSOES = [null, [16, 10, 1], [28, 16, 1], [44, 26, 1], [64, 18, 2], [86, 24, 2], [108, 16, 4]];  // [dados, correção por bloco, blocos]
const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
const vezes = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

// Reed-Solomon
function correcao(dados, n) {
  let g = [1];
  for (let i = 0; i < n; i++) {
    const p = new Array(g.length + 1).fill(0);
    g.forEach((c, j) => { p[j] ^= c; p[j + 1] ^= vezes(c, EXP[i]); });
    g = p;
  }
  const r = new Array(n).fill(0);
  for (const d of dados) {
    const f = d ^ r.shift();
    r.push(0);
    for (let j = 0; j < n; j++) r[j] ^= vezes(g[j + 1], f);
  }
  return r;
}

function codigos(texto) {
  const bytes = new TextEncoder().encode(texto);
  const v = VERSOES.findIndex((x) => x && bytes.length <= x[0] - 2);
  if (v < 0) throw new Error("texto longo demais para o QR Code");
  const [total, porBloco, blocos] = VERSOES[v], bits = [];
  const por = (valor, n) => { for (let i = n - 1; i >= 0; i--) bits.push((valor >>> i) & 1); };
  por(4, 4); por(bytes.length, 8); bytes.forEach((b) => por(b, 8));
  por(0, Math.min(4, total * 8 - bits.length));
  por(0, (8 - (bits.length % 8)) % 8);
  const dados = [];
  for (let i = 0; i < bits.length; i += 8) dados.push(bits.slice(i, i + 8).reduce((s, b) => s * 2 + b, 0));
  for (let i = 0; dados.length < total; i++) dados.push(i % 2 ? 0x11 : 0xec);
  const tam = total / blocos;
  const partes = Array.from({ length: blocos }, (_, i) => dados.slice(i * tam, (i + 1) * tam));
  const extras = partes.map((p) => correcao(p, porBloco)), saida = [];
  for (let i = 0; i < tam; i++) for (const p of partes) saida.push(p[i]);
  for (let i = 0; i < porBloco; i++) for (const e of extras) saida.push(e[i]);
  return { v, saida };
}

const MASCARAS = [
  (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

// penalidade das regras do padrão: quanto menor, mais fácil de ler
function penalidade(m) {
  const n = m.length;
  let p = 0, escuros = 0;
  for (const linha of [...m, ...m.map((_, x) => m.map((l) => l[x]))]) {
    const s = linha.map((c) => (c ? "1" : "0")).join("");
    for (const [run] of s.matchAll(/0{5,}|1{5,}/g)) p += run.length - 2;
    const com = "0000" + s + "0000";
    for (const alvo of ["00001011101", "10111010000"]) for (let i = com.indexOf(alvo); i >= 0; i = com.indexOf(alvo, i + 1)) p += 40;
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (m[y][x]) escuros++;
    if (x < n - 1 && y < n - 1 && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) p += 3;
  }
  return p + Math.floor(Math.abs((escuros * 100) / (n * n) - 50) / 5) * 10;
}

export function qr(texto) {
  const { v, saida } = codigos(texto), n = 17 + 4 * v;
  const base = Array.from({ length: n }, () => new Array(n).fill(false));
  const fixo = Array.from({ length: n }, () => new Array(n).fill(false));
  const por = (x, y, escuro) => { base[y][x] = !!escuro; fixo[y][x] = true; };
  // três cantos de localização, com a margem clara em volta
  for (const [cx, cy] of [[0, 0], [n - 7, 0], [0, n - 7]])
    for (let dy = -1; dy <= 7; dy++) for (let dx = -1; dx <= 7; dx++) {
      const x = cx + dx, y = cy + dy;
      if (x < 0 || y < 0 || x >= n || y >= n) continue;
      const dentro = dx >= 0 && dx <= 6 && dy >= 0 && dy <= 6;
      por(x, y, dentro && (dx === 0 || dx === 6 || dy === 0 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4)));
    }
  for (let i = 8; i < n - 8; i++) { por(i, 6, i % 2 === 0); por(6, i, i % 2 === 0); }
  if (v > 1) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) por(n - 7 + dx, n - 7 + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  // formato (correção M = 00) + máscara, nas duas cópias
  const formato = (grade, mascara) => {
    let resto = mascara;
    for (let i = 0; i < 10; i++) resto = (resto << 1) ^ ((resto >>> 9) * 0x537);
    const bits = ((mascara << 10) | resto) ^ 0x5412, bit = (i) => ((bits >>> i) & 1) === 1;
    const p = (x, y, e) => { grade[y][x] = e; fixo[y][x] = true; };
    for (let i = 0; i <= 5; i++) p(8, i, bit(i));
    p(8, 7, bit(6)); p(8, 8, bit(7)); p(7, 8, bit(8));
    for (let i = 9; i < 15; i++) p(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) p(n - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) p(8, n - 15 + i, bit(i));
    p(8, n - 8, true);
  };
  formato(base, 0);   // só para reservar o lugar antes dos dados
  // dados em ziguezague, de baixo para cima, pulando a coluna 6
  let i = 0;
  for (let direita = n - 1; direita >= 1; direita -= 2) {
    if (direita === 6) direita = 5;
    for (let passo = 0; passo < n; passo++) for (let j = 0; j < 2; j++) {
      const x = direita - j, y = ((direita + 1) & 2) === 0 ? n - 1 - passo : passo;
      if (fixo[y][x]) continue;
      base[y][x] = i < saida.length * 8 && ((saida[i >>> 3] >>> (7 - (i & 7))) & 1) === 1;
      i++;
    }
  }
  let melhor = null, menor = Infinity;
  MASCARAS.forEach((mascara, k) => {
    const grade = base.map((l, y) => l.map((c, x) => (fixo[y][x] ? c : c !== mascara(x, y))));
    formato(grade, k);
    const p = penalidade(grade);
    if (p < menor) { menor = p; melhor = grade; }
  });
  return melhor;
}
