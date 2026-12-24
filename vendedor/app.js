// VTG · portal do vendedor (www.vtgmotors.com.br/vendedor). Só entra conta com perfil de vendedor.
// O acesso do despachante fica em outra pasta do site (/despachante). Os dois portais têm sessão separada neste navegador.
// Todas as permissões são verificadas no banco (RLS + funções); a tela só reflete o resultado.
// Esta versão é de CONSULTA: estoque, financeiro e vendas vêm do que o aplicativo sincronizou (o app grava por cima, então
// a web não edita veículos, despesas nem vendas). As ações da web são só: consultar placa, pedir/encerrar vínculo com
// despachante e conversar.
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm";

// Endereço e chave pública do projeto (não são segredos)
const BASE = "https://qcvjxcxqnqolsmgrbias.supabase.co";
const KEY = "sb_publishable_dUZj4gs7kospzW1nrtmAIQ_Y-Y3tflh";
// storageKey própria: entrar aqui não derruba nem troca a sessão do portal do despachante (mesmo domínio, outra pasta)
const sb = createClient(BASE, KEY, { auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: "vtg-vendedor-auth" } });

// Retorno de link de e-mail. Com "?code=" a biblioteca só avisa "entrou"; quando o pedido foi de senha nova ela guarda
// essa marca no navegador. Tem de ser lida aqui, antes de a biblioteca trocar o código e apagar a marca.
const URL_INICIAL = new URLSearchParams(location.search);
const ERRO_LINK = URL_INICIAL.get("error_code") || new URLSearchParams(location.hash.slice(1)).get("error_code");
const PEDIU_SENHA_NOVA = URL_INICIAL.has("code") && (() => {
  try { return String(localStorage.getItem(sb.auth.storageKey + "-code-verifier") || "").includes("/PASSWORD_RECOVERY"); } catch { return false; }
})();

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = $("#root");
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ICON = {
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.5 3.5-7 8-7s8 2.5 8 7"/>',
  car: '<path d="M3 16v-3l2-5h14l2 5v3"/><path d="M3 16h18"/><circle cx="7.5" cy="17.5" r="1.8"/><circle cx="16.5" cy="17.5" r="1.8"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  mega: '<path d="M3 11v2a1 1 0 0 0 1 1h3l7 4V6L7 10H4a1 1 0 0 0-1 1z"/><path d="M17 9a4 4 0 0 1 0 6"/>',
  doc: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
};
const ico = (n, s = 20) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[n] || ""}</svg>`;

// ---------- formatos (pt-BR) ----------
const brl = (n) => (Number(n) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const inteiro = (n) => (Number(n) || 0).toLocaleString("pt-BR");
const dataBR = (v) => { const d = v ? new Date(v) : null; return d && !isNaN(d) ? d.toLocaleDateString("pt-BR") : "—"; };
const diaPuro = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || "")); return m ? `${m[3]}/${m[2]}/${m[1]}` : "—"; }; // coluna "date": não passa por fuso horário
const dataHora = (v) => { const d = v ? new Date(v) : null; return d && !isNaN(d) ? d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—"; };
const mesRot = (chave) => { const [a, m] = chave.split("-").map(Number); const t = new Date(a, m - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" }); return t.charAt(0).toUpperCase() + t.slice(1); };
const cpfMascara = (c) => { const d = String(c || "").replace(/\D/g, ""); return d.length === 11 ? `***.***.***-${d.slice(9)}` : d ? "•••••••••••" : "—"; };
const cpfCompleto = (c) => { const d = String(c || "").replace(/\D/g, ""); return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : String(c || "—"); };
const semAnexo = (t) => String(t ?? "").split("\n§")[0]; // o chat do app guarda anexos como "resumo\n§{json}"; a web mostra só o resumo

// ---------- tema (o mesmo valor do portal do despachante; é só preferência visual) ----------
const getTema = () => { try { return localStorage.getItem("giro_tema") || "escuro"; } catch { return "escuro"; } };
const setTema = (t) => { document.documentElement.dataset.tema = t; try { localStorage.setItem("giro_tema", t); } catch {} };
setTema(getTema());
const alternarTema = () => { setTema(getTema() === "escuro" ? "claro" : "escuro"); rotear(); };
// Logo: no tema claro as letras V e T ficam em chumbo escuro (logo-claro.png); sobre fundo sempre escuro
// (barra lateral e cabeçalho público) vale a prata (logo.png).
const logoSrc = () => (getTema() === "claro" ? "logo-claro.png" : "logo.png");

// ---------- estado ----------
let user = null, papeis = [], avisoLogin = "", perfilDe = null;
async function carregarPerfil(forcar = false) {
  let { data: { session } } = await sb.auth.getSession();
  // sessão anônima (de testes antigos) não entra: o portal pede login
  if (session?.user?.is_anonymous) { await sb.auth.signOut(); session = null; }
  user = session?.user || null;
  if (!user) { papeis = []; perfilDe = null; limparCache(); sessaoConsultas = []; escolhas = {}; return null; }
  if (!forcar && perfilDe === user.id) return user; // o perfil só é lido de novo quando a conta muda
  avisoLogin = ""; // entrou de novo: o aviso de inatividade já cumpriu o papel
  const { data } = await sb.from("papeis").select("papel");
  papeis = (data || []).map((r) => r.papel);
  perfilDe = user.id;
  return user;
}
const nomeUsuario = () => (user?.email || "").split("@")[0] || "Usuário";
function msg(el, texto, tipo = "err") { el.innerHTML = texto ? `<div class="msg ${tipo === "ok" ? "okm" : "err"}">${esc(texto)}</div>` : ""; }

// Mensagens do login: dizem a causa sem revelar se um e-mail tem conta.
function erroAuth(e, padrao) {
  const cod = e?.code || "", st = e?.status, txt = String(e?.message || "");
  if (e?.name === "AuthRetryableFetchError" || /failed to fetch|network/i.test(txt)) return "Sem conexão com o servidor. Confira a internet e tente de novo.";
  if (cod === "over_email_send_rate_limit") return "Um e-mail foi pedido há pouco. Aguarde um minuto e tente de novo.";
  if (st === 429 || /rate_limit/.test(cod)) return "Muitas tentativas. Aguarde alguns minutos.";
  const fixas = {
    email_address_not_authorized: "O envio de e-mail ainda não está liberado para este endereço. Fale com o suporte do VTG.",
    email_address_invalid: "Este endereço de e-mail não é aceito. Confira e tente de novo.",
    invalid_credentials: "E-mail ou senha incorretos.",
    email_not_confirmed: "Confirme o e-mail antes de entrar. Procure a mensagem também no spam.",
    user_already_exists: "Este e-mail já tem cadastro. Use Entrar.",
    email_exists: "Este e-mail já tem cadastro. Use Entrar.",
    weak_password: "Senha fraca. Use ao menos 8 caracteres, misturando letras e números.",
    same_password: "A nova senha precisa ser diferente da atual.",
    user_banned: "Esta conta está bloqueada. Fale com o suporte do VTG.",
    signup_disabled: "O cadastro está desativado no momento.",
  };
  if (fixas[cod]) return fixas[cod];
  if (/sending .*(e-?mail|mail)/i.test(txt)) return "Não conseguimos enviar o e-mail agora. Tente mais tarde.";
  return padrao + (cod || st ? ` (código ${cod || st})` : "");
}
// trava o "Esqueci minha senha" pelo mesmo minuto que o servidor exige entre dois pedidos
function travar(btn, seg = 60) {
  btn.disabled = true;
  const t = setInterval(() => {
    if (!btn.isConnected || --seg <= 0) { clearInterval(t); btn.disabled = false; btn.textContent = "Esqueci minha senha"; return; }
    btn.textContent = `Pedir de novo em ${seg} s`;
  }, 1000);
}

// ====================== entrada e login ======================
function telaLogin(modo = "entrar") {
  const cad = modo === "cadastrar";
  root.innerHTML = `<div class="centro"><img class="logo" src="${logoSrc()}" alt="VTG">
    <div class="caixa"><h1>${cad ? "Criar conta de vendedor" : "Acesso do vendedor"}</h1>
    <p class="muted small">${cad ? "Informe seus dados para criar o acesso." : "Entre com seu e-mail e senha."}</p>
    <form id="f">
      ${cad ? '<label>Seu nome</label><input name="nome" required maxlength="80" autocomplete="name">' : ""}
      <label>E-mail</label><input name="email" type="email" required autocomplete="email">
      <label>Senha</label><input name="senha" type="password" required minlength="8" autocomplete="${cad ? "new-password" : "current-password"}" placeholder="${cad ? "Mínimo de 8 caracteres" : ""}">
      <div style="margin-top:16px;display:grid;gap:8px"><button type="submit" id="ok">${cad ? "Criar conta" : "Entrar"}</button></div>
      <div id="aviso"></div>
    </form>
    <div class="linha-links">${cad ? '<button class="linkbtn" id="alt">Já tenho conta</button>' : '<button class="linkbtn" id="esq">Esqueci minha senha</button><button class="linkbtn" id="alt">Criar conta</button>'}
      <button class="linkbtn" id="tm">Tema claro/escuro</button></div>
    </div></div>`;
  const aviso = $("#aviso");
  if (avisoLogin) msg(aviso, avisoLogin); // ex.: desconectado por inatividade (some quando alguém entra de novo)
  $("#alt").onclick = () => telaLogin(cad ? "entrar" : "cadastrar");
  $("#tm").onclick = alternarTema;
  if ($("#esq")) $("#esq").onclick = async () => {
    const email = $("#f").email.value.trim(); if (!email) return msg(aviso, "Digite seu e-mail acima e toque de novo.");
    const b = $("#esq"); b.disabled = true; msg(aviso, "");
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    if (error) { msg(aviso, erroAuth(error, "Não foi possível enviar agora. Tente de novo mais tarde.")); if (error.code === "over_email_send_rate_limit") travar(b); else b.disabled = false; return; }
    msg(aviso, "Se houver conta com este e-mail, enviamos um link para criar uma nova senha. Abra o link neste mesmo navegador e confira também o spam.", "ok");
    travar(b);
  };
  $("#f").onsubmit = async (ev) => {
    ev.preventDefault(); const f = ev.target; const btn = $("#ok"); btn.disabled = true; msg(aviso, "");
    const email = f.email.value.trim(), senha = f.senha.value;
    try {
      if (cad) {
        const { data, error } = await sb.auth.signUp({ email, password: senha, options: { data: { papel: "vendedor", nome: f.nome.value.trim() }, emailRedirectTo: location.origin + location.pathname } });
        if (error) throw error;
        if (!data.session) { msg(aviso, "Se este e-mail ainda não tem cadastro, enviamos um link de confirmação (confira também o spam). Se já tem, toque em “Já tenho conta”.", "ok"); btn.disabled = false; return; }
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password: senha });
        if (error) throw error;
      }
      await entrarNoPortal();
    } catch (e) {
      msg(aviso, erroAuth(e, "Não foi possível concluir. Confira os dados e tente de novo."));
      btn.disabled = false;
    }
  };
}

async function entrarNoPortal() {
  await carregarPerfil(true);
  if (!user) return (location.hash = "#/");
  if (papeis.includes("vendedor")) { if (!rotaConhecida()) location.hash = "#/inicio"; else rotear(); return; }
  // conta de despachante (sem perfil de vendedor): não entra por aqui; o acesso dela é no portal do despachante
  if (papeis.includes("despachante")) {
    root.innerHTML = `<div class="centro"><img class="logo" src="${logoSrc()}" alt="VTG"><div class="caixa"><h1>Esta conta é de despachante</h1>
      <p class="muted">Este portal é só para vendedores. Para entrar como despachante, use o portal do despachante.</p>
      <div style="margin-top:14px;display:grid;gap:8px"><a class="btn" href="/despachante/">Ir para o portal do despachante</a><button class="sec" id="sa">Sair</button></div></div></div>`;
    $("#sa").onclick = sair; return;
  }
  // conta sem nenhum perfil: oferece ativar o de vendedor (o servidor só aceita o perfil de vendedor por autoatribuição)
  root.innerHTML = `<div class="centro"><img class="logo" src="${logoSrc()}" alt="VTG"><div class="caixa"><h1>Perfil não ativo</h1>
    <p class="muted">Esta conta ainda não tem o perfil de vendedor. Deseja ativá-lo agora?</p>
    <div style="margin-top:14px;display:grid;gap:8px"><button id="at">Ativar perfil de vendedor</button><button class="sec" id="sa">Sair</button></div><div id="aviso"></div></div></div>`;
  $("#sa").onclick = sair;
  $("#at").onclick = async () => {
    const { error } = await sb.from("papeis").insert({ papel: "vendedor" });
    if (error) return msg($("#aviso"), "Não foi possível ativar o perfil agora.");
    await entrarNoPortal();
  };
}
async function sair() { await sb.auth.signOut(); user = null; papeis = []; perfilDe = null; limparCache(); location.hash = "#/"; rotear(); }

// ====================== dados ======================
const cache = { veic: null, tVeic: 0, envios: null, tEnv: 0, chat: null, tChat: 0 };
function limparCache() { cache.veic = cache.envios = cache.chat = null; cache.tVeic = cache.tEnv = cache.tChat = 0; cacheVinc = { t: 0, v: null }; }
const FRESCO = 60 * 1000;

// Um veículo como o app grava em public.veiculos.dados (datas ISO 8601; status em inglês; despesas e venda dentro do JSON).
function normVeic(r) {
  const d = r.dados || {};
  const desp = (d.expenses || []).map((e) => ({ cat: e.category || "Outros", det: e.detail || "", val: Number(e.value) || 0, data: e.date || null }));
  const despTotal = desp.reduce((s, e) => s + e.val, 0);
  const compra = Number(d.purchase) || 0, investido = compra + despTotal;
  const s = d.sale;
  const venda = s ? { preco: Number(s.price) || 0, data: s.date || null, comprador: s.buyerName || "", cpf: s.buyerCPF || "", tel: s.buyerPhone || "", pagamento: s.payment || "", escritorio: s.office || "" } : null;
  const vendido = d.status === "sold";
  const ini = d.createdAt ? new Date(d.createdAt) : null, fim = venda?.data ? new Date(venda.data) : new Date();
  const titulo = [d.brand, d.model].filter(Boolean).join(" ") || "Veículo";
  return {
    id: String(r.id).toLowerCase(), idApp: String(d.id || r.id).toUpperCase(), // o app grava as fotos numa pasta com o UUID em MAIÚSCULAS
    placa: d.plate || "", marca: d.brand || "", modelo: d.model || "", versao: d.version || "", ano: d.year || "", comb: d.fuel || "",
    cambio: d.gearbox || "", cor: d.color || "", km: Number(d.km) || 0, fipe: Number(d.fipe) || 0, fipeRef: d.fipeRef || "",
    compra, pedido: Number(d.asking) || 0, status: d.status || "noAd", vendido, criado: d.createdAt || null, atualizado: r.atualizado_em || d.updatedAt || null,
    desp, despTotal, investido, venda, lucro: vendido && venda ? venda.preco - investido : null,
    dono: d.owner || null, fotos: Number(r.num_fotos ?? d.photoCount) || 0, rede: d.publicarNaRede ?? null,
    dias: ini && !isNaN(ini) ? Math.max(0, Math.floor((fim - ini) / 864e5)) : 0, titulo,
  };
}
async function veiculos(forcar = false) {
  if (!forcar && cache.veic && Date.now() - cache.tVeic < FRESCO) return cache.veic;
  const { data, error } = await sb.from("veiculos").select("id,dados,num_fotos,atualizado_em").order("atualizado_em", { ascending: false }).limit(1000);
  if (error) throw error;
  cache.veic = (data || []).map(normVeic); cache.tVeic = Date.now();
  return cache.veic;
}
async function envios(forcar = false) {
  if (!forcar && cache.envios && Date.now() - cache.tEnv < FRESCO) return cache.envios;
  const base = "veiculo_id,criado_em,expira_em,revogado,vezes_visto,status,prazo,recebido_em,historico,pendencias";
  const ficha = "veiculo:ficha->veiculo,comprador:ficha->comprador";
  let r = await sb.from("envios_despachante").select(`${base},docs_despachante,${ficha}`).order("criado_em", { ascending: false }).limit(200);
  if (r.error) r = await sb.from("envios_despachante").select(`${base},${ficha}`).order("criado_em", { ascending: false }).limit(200); // servidor ainda sem a coluna dos documentos
  if (r.error) throw r.error;
  cache.envios = r.data || []; cache.tEnv = Date.now();
  return cache.envios;
}
async function conversas(forcar = false) {
  if (!forcar && cache.chat && Date.now() - cache.tChat < 15000) return cache.chat;
  const { data, error } = await sb.rpc("chat_listar");
  if (error) throw error;
  cache.chat = data || []; cache.tChat = Date.now();
  return cache.chat;
}
const abertas = (e) => (e.pendencias || []).filter((p) => p.aberta);
async function urlsAssinadas(bucket, paths) {
  if (!paths.length) return {};
  const { data, error } = await sb.storage.from(bucket).createSignedUrls(paths, 3600);
  if (error || !data) return {};
  const m = {}; for (const x of data) if (x.signedUrl) m[x.path] = x.signedUrl;
  return m;
}
const caminhoFoto = (v, n) => `${user.id}/veiculos/${v.idApp}/${n}.jpg`;
const fotoWgiro = (p) => `${BASE}/storage/v1/object/public/wgiro/${String(p).split("/").map(encodeURIComponent).join("/")}`;
async function miniaturas(box, lista) {
  const alvo = lista.filter((v) => v.fotos > 0);
  const urls = await urlsAssinadas("perfil", alvo.map((v) => caminhoFoto(v, 0)));
  for (const v of alvo) {
    const u = urls[caminhoFoto(v, 0)], el = box.querySelector(`[data-foto="${v.id}"]`);
    if (u && el) el.innerHTML = `<img src="${esc(u)}" alt="" loading="lazy">`;
  }
}

// ====================== estrutura da tela ======================
const NAV = [["inicio", "Início", "home"], ["estoque", "Estoque", "car"], ["vendas", "Vendas", "chart"], ["placa", "Placa", "search"],
  ["wvtg", "W-VTG", "mega"], ["despachante", "Despachante", "doc"], ["mensagens", "Mensagens", "chat"]];
const rotaAtual = () => { const [rota, arg] = location.hash.replace(/^#\/?/, "").split("/"); return { rota: rota || "", arg: arg || "" }; };
const rotaConhecida = () => NAV.some((n) => n[0] === rotaAtual().rota);

let gen = 0, timers = [];
const limparTimers = () => { timers.forEach(clearInterval); timers = []; };

function casca(rota, titulo, subtitulo, acoes = "") {
  const nome = nomeUsuario(), ini = (nome[0] || "U").toUpperCase();
  const links = NAV.map((n) => `<a href="#/${n[0]}" class="${n[0] === rota ? "ativo" : ""}" data-rota="${n[0]}">${ico(n[2])}<span>${esc(n[1])}</span><b class="badge hide"></b></a>`).join("");
  const abas = NAV.map((n) => `<a href="#/${n[0]}" class="${n[0] === rota ? "ativo" : ""}" data-rota="${n[0]}"><span class="i">${ico(n[2], 20)}</span>${esc(n[1])}<b class="badge hide"></b></a>`).join("");
  root.innerHTML = `<div class="shell"><aside class="side"><img class="logo" src="logo.png" alt="VTG"><div class="perfil">${ico("user", 18)} Vendedor</div><nav class="nav">${links}</nav></aside>
    <div class="main"><div class="topo"><div class="tit"><h1>${esc(titulo)}</h1><p>${esc(subtitulo)}</p></div>
      <div class="tools">${acoes}<button class="icobtn" id="tm" title="Alternar tema">${getTema() === "escuro" ? "☀" : "☾"}</button><span class="usuario"><span class="avatar">${esc(ini)}</span><span class="nome">Olá, ${esc(nome)}</span></span><button class="sec sm" id="sair">Sair</button></div></div>
      <div class="conteudo" id="cont"><p class="muted">Carregando…</p></div></div></div>
    <nav class="tabbar">${abas}</nav>`;
  $("#tm").onclick = alternarTema; $("#sair").onclick = sair;
  const ativa = $(".tabbar a.ativo"); if (ativa?.scrollIntoView) ativa.scrollIntoView({ inline: "center", block: "nearest" });
  pintarBadges();
  return $("#cont");
}
// Selos do menu (mensagens não lidas, pendências do despachante): vêm do cache e se atualizam sozinhos, sem travar a tela.
async function pintarBadges() {
  const minha = gen;
  const [c, e, v] = await Promise.allSettled([conversas(), envios(), vinculos()]);
  if (minha !== gen) return;
  const nl = c.status === "fulfilled" ? c.value.reduce((s, x) => s + (Number(x.nao_lidas) || 0), 0) : 0;
  const pend = (e.status === "fulfilled" ? e.value.filter((x) => !x.revogado).reduce((s, x) => s + abertas(x).length, 0) : 0);
  const sol = v.status === "fulfilled" ? v.value.filter((x) => x.minha_funcao === "vendedor" && x.status === "pendente").length : 0;
  selo("mensagens", nl); selo("despachante", pend + sol);
}
function selo(rota, n) {
  for (const a of $$(`[data-rota="${rota}"]`)) {
    const b = $(".badge", a); if (!b) continue;
    b.textContent = n > 99 ? "99+" : String(n); b.classList.toggle("hide", !n);
  }
}
function erroTela(box, e, refazer) {
  console.error(e);
  box.innerHTML = `<div class="cartao"><h2>Não foi possível carregar</h2><p class="muted">Confira sua conexão e tente de novo.</p><button id="de-novo">Tentar de novo</button></div>`;
  $("#de-novo").onclick = refazer;
}
const vazio = (txt) => `<p class="muted">${esc(txt)}</p>`;
const kpi = (l, v, s = "", cor = "") => `<div class="kpi"><div class="l">${esc(l)}</div><div class="v">${v}</div><div class="s ${cor}">${s}</div></div>`;
const kv = (pares) => `<dl class="kv">${pares.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>`;
const corLucro = (n) => (n == null ? "" : n >= 0 ? "ok" : "bad");

const ST_VEIC = { advertised: ["Anunciado", "b-ok"], reserved: ["Reservado", "b-warn"], noAd: ["Sem anúncio", "b-gray"], sold: ["Vendido", "b-gray"] };
const stVeic = (s) => ST_VEIC[s] || ["—", "b-gray"];
const emEstoque = (l) => l.filter((v) => !v.vendido);

// ====================== início ======================
async function vInicio() {
  const minha = gen, box = casca("inicio", "Portal do vendedor", "Resumo do seu estoque e das suas vendas", '<button class="sec sm" id="atu">Atualizar</button>');
  $("#atu").onclick = () => { limparCache(); rotear(); };
  try {
    const [vs, ev, ch, vi] = await Promise.allSettled([veiculos(), envios(), conversas(), vinculos()]);
    if (minha !== gen) return;
    if (vs.status !== "fulfilled") throw vs.reason;
    const lista = vs.value, est = emEstoque(lista), agora = new Date();
    const doMes = lista.filter((v) => v.venda?.data && mesmoMes(v.venda.data, agora));
    const recMes = doMes.reduce((s, v) => s + v.venda.preco, 0), lucMes = doMes.reduce((s, v) => s + (v.lucro || 0), 0);
    const nAn = est.filter((v) => v.status === "advertised").length, nRes = est.filter((v) => v.status === "reserved").length, nSem = est.length - nAn - nRes;
    const investido = est.reduce((s, v) => s + v.investido, 0), pedido = est.reduce((s, v) => s + v.pedido, 0);
    const parados = [...est].sort((a, b) => b.dias - a.dias).slice(0, 5);
    const ultimas = lista.filter((v) => v.venda?.data).sort((a, b) => new Date(b.venda.data) - new Date(a.venda.data)).slice(0, 5);
    const pend = ev.status === "fulfilled" ? ev.value.filter((x) => !x.revogado).flatMap((x) => abertas(x).map((p) => ({ p, e: x }))) : [];
    const naoLidas = ch.status === "fulfilled" ? ch.value.reduce((s, x) => s + (Number(x.nao_lidas) || 0), 0) : 0;
    const pedidos = vi.status === "fulfilled" ? vi.value.filter((x) => x.minha_funcao === "vendedor" && x.status === "pendente").length : 0;
    const atencao = [];
    if (pend.length) atencao.push(`<a class="item" href="#/despachante"><span class="dot r"></span>${inteiro(pend.length)} pendência${pend.length > 1 ? "s" : ""} aberta${pend.length > 1 ? "s" : ""} no despachante</a>`);
    if (pedidos) atencao.push(`<a class="item" href="#/despachante"><span class="dot a"></span>${inteiro(pedidos)} pedido${pedidos > 1 ? "s" : ""} de vínculo aguardando o despachante</a>`);
    if (naoLidas) atencao.push(`<a class="item" href="#/mensagens"><span class="dot a"></span>${inteiro(naoLidas)} mensage${naoLidas > 1 ? "ns" : "m"} não lida${naoLidas > 1 ? "s" : ""}</a>`);
    const linhaV = (v) => `<a class="item" href="#/estoque/${v.id}"><span style="flex:1;min-width:0"><b>${esc(v.titulo)}</b> <span class="muted small">${esc(v.placa)}</span></span><span class="muted small">${inteiro(v.dias)} d</span></a>`;
    const linhaS = (v) => `<a class="item" href="#/estoque/${v.id}"><span style="flex:1;min-width:0"><b>${esc(v.titulo)}</b> <span class="muted small">${dataBR(v.venda.data)}</span></span><span>${brl(v.venda.preco)}</span></a>`;
    box.innerHTML = `<div class="kpis">
        ${kpi("Em estoque", inteiro(est.length), `${nAn} anunciados · ${nRes} reservados · ${nSem} sem anúncio`)}
        ${kpi("Capital no estoque", brl(investido), `Valor pedido: ${brl(pedido)}`)}
        ${kpi("Vendas do mês", brl(recMes), `${inteiro(doMes.length)} veículo${doMes.length === 1 ? "" : "s"} vendido${doMes.length === 1 ? "" : "s"}`)}
        ${kpi("Lucro do mês", brl(lucMes), "Das vendas, após custo do veículo", corLucro(doMes.length ? lucMes : null))}</div>
      ${atencao.length ? `<div class="cartao" style="margin-bottom:16px"><div class="cab"><h2>Precisa de atenção</h2></div>${atencao.join("")}</div>` : ""}
      <div class="grid2">
        <div class="cartao"><div class="cab"><h2>Parados há mais tempo</h2><a href="#/estoque" class="small">Ver estoque</a></div>${parados.length ? parados.map(linhaV).join("") : vazio("Nenhum veículo em estoque.")}</div>
        <div class="cartao"><div class="cab"><h2>Últimas vendas</h2><a href="#/vendas" class="small">Ver vendas</a></div>${ultimas.length ? ultimas.map(linhaS).join("") : vazio("Nenhuma venda registrada ainda.")}</div>
      </div>
      <p class="muted small">Os dados são os do aplicativo VTG, depois que ele sincroniza. Aqui você consulta; para cadastrar ou alterar veículos, despesas e vendas, use o aplicativo.</p>`;
  } catch (e) { if (minha === gen) erroTela(box, e, rotear); }
}
const mesmoMes = (v, ref) => { const d = new Date(v); return d.getFullYear() === ref.getFullYear() && d.getMonth() === ref.getMonth(); };

// ====================== estoque ======================
const FILTROS = [["estoque", "Em estoque"], ["advertised", "Anunciados"], ["reserved", "Reservados"], ["noAd", "Sem anúncio"], ["sold", "Vendidos"], ["todos", "Todos"]];
const f = { filtro: "estoque", busca: "", ordem: "recentes", mostrar: 24 };
const ORDENS = { recentes: "Mais recentes", antigos: "Mais tempo em estoque", preco: "Maior preço pedido", invest: "Maior valor investido" };
function aplicarFiltro(lista) {
  let l = lista.filter((v) => f.filtro === "todos" ? true : f.filtro === "estoque" ? !v.vendido : v.status === f.filtro);
  const q = f.busca.trim().toLowerCase();
  if (q) l = l.filter((v) => [v.placa, v.marca, v.modelo, v.versao, v.ano, v.cor].join(" ").toLowerCase().includes(q));
  const ord = { recentes: (a, b) => new Date(b.criado || 0) - new Date(a.criado || 0), antigos: (a, b) => b.dias - a.dias, preco: (a, b) => b.pedido - a.pedido, invest: (a, b) => b.investido - a.investido }[f.ordem];
  return l.sort(ord);
}
function cartaoVeic(v) {
  const [rot, cor] = stVeic(v.status);
  return `<a class="pacote" href="#/estoque/${v.id}"><div class="corpo"><div class="foto" data-foto="${v.id}">${v.fotos ? "…" : "Sem foto"}</div>
    <div class="info"><b>${esc(v.titulo)}</b><span class="muted">${esc([v.placa, v.ano, v.km ? inteiro(v.km) + " km" : ""].filter(Boolean).join(" · "))}</span>
      <div style="margin-top:6px"><span class="badge-st ${cor}" style="font-size:12px;padding:3px 10px">${rot}</span></div></div></div>
    <div class="small"><div>Pedido <b>${brl(v.pedido)}</b>${v.fipe ? ` · FIPE ${brl(v.fipe)}` : ""}</div>
      <div class="muted">Investido ${brl(v.investido)} · ${inteiro(v.dias)} dia${v.dias === 1 ? "" : "s"}${v.vendido && v.lucro != null ? ` · lucro <span class="${v.lucro >= 0 ? "okt" : "badt"}">${brl(v.lucro)}</span>` : ""}</div></div></a>`;
}
async function vEstoque() {
  const minha = gen, box = casca("estoque", "Estoque", "Seus veículos, como estão no aplicativo", '<button class="sec sm" id="atu">Atualizar</button>');
  $("#atu").onclick = () => { limparCache(); rotear(); };
  try {
    const lista = await veiculos();
    if (minha !== gen) return;
    box.innerHTML = `<div class="barra"><div class="chips">${FILTROS.map(([k, r]) => `<button class="chip ${f.filtro === k ? "on" : ""}" data-f="${k}">${r}</button>`).join("")}</div>
      <div class="filtros"><input id="q" type="search" placeholder="Buscar por placa, marca ou modelo" value="${esc(f.busca)}" autocomplete="off">
      <select id="ord">${Object.entries(ORDENS).map(([k, r]) => `<option value="${k}" ${f.ordem === k ? "selected" : ""}>${r}</option>`).join("")}</select></div></div>
      <div id="res"></div>`;
    const desenhar = () => {
      const l = aplicarFiltro(lista), vis = l.slice(0, f.mostrar), res = $("#res");
      res.innerHTML = `<p class="muted small">${inteiro(l.length)} veículo${l.length === 1 ? "" : "s"}</p>${vis.length ? `<div class="pacotes">${vis.map(cartaoVeic).join("")}</div>` : `<div class="cartao">${vazio(lista.length ? "Nenhum veículo com esse filtro." : "Nenhum veículo sincronizado ainda. Cadastre no aplicativo VTG.")}</div>`}
        ${l.length > vis.length ? '<div style="margin:16px 0;text-align:center"><button class="sec" id="mais">Mostrar mais</button></div>' : ""}`;
      if ($("#mais")) $("#mais").onclick = () => { f.mostrar += 24; desenhar(); };
      miniaturas(res, vis);
    };
    for (const b of $$("[data-f]", box)) b.onclick = () => { f.filtro = b.dataset.f; f.mostrar = 24; $$("[data-f]", box).forEach((x) => x.classList.toggle("on", x === b)); desenhar(); };
    $("#q").oninput = (ev) => { f.busca = ev.target.value; f.mostrar = 24; desenhar(); };
    $("#ord").onchange = (ev) => { f.ordem = ev.target.value; desenhar(); };
    desenhar();
  } catch (e) { if (minha === gen) erroTela(box, e, rotear); }
}

async function vVeiculo(id) {
  const minha = gen, box = casca("estoque", "Veículo", "Detalhes sincronizados do aplicativo");
  if (!UUID.test(id)) { box.innerHTML = `<div class="cartao">${vazio("Veículo não encontrado.")}<a class="btn sec sm" href="#/estoque">Voltar ao estoque</a></div>`; return; }
  try {
    const [lista, ev] = await Promise.all([veiculos(), envios().catch(() => [])]);
    if (minha !== gen) return;
    const v = lista.find((x) => x.id === id.toLowerCase());
    if (!v) { box.innerHTML = `<div class="cartao">${vazio("Veículo não encontrado. Ele pode ter sido excluído no aplicativo.")}<a class="btn sec sm" href="#/estoque">Voltar ao estoque</a></div>`; return; }
    const [rot, cor] = stVeic(v.status);
    const dono = v.dono && (v.dono.name || v.dono.phone || v.dono.cpf) ? v.dono : null;
    const difFipe = v.fipe && v.pedido ? v.pedido - v.fipe : null;
    const meus = ev.filter((e) => e.veiculo_id && String(e.veiculo_id).toLowerCase() === v.id);
    $(".tit h1").textContent = v.titulo; $(".tit p").textContent = [v.placa, v.versao, v.ano].filter(Boolean).join(" · ") || "Detalhes";
    box.innerHTML = `<p><a href="#/estoque" class="small">← Voltar ao estoque</a> <span class="badge-st ${cor}" style="margin-left:8px;font-size:12px;padding:3px 10px">${rot}</span></p>
      ${v.fotos ? '<div class="cartao" style="margin-bottom:14px"><div class="fotos" id="gal"></div></div>' : ""}
      <div class="grid2">
        <div class="cartao"><h2>Dados do veículo</h2>${kv([["Placa", esc(v.placa || "—")], ["Marca / modelo", esc([v.marca, v.modelo].filter(Boolean).join(" ") || "—")], ["Versão", esc(v.versao || "—")], ["Ano", esc(v.ano || "—")],
          ["Combustível", esc(v.comb || "—")], ["Câmbio", esc(v.cambio || "—")], ["Cor", esc(v.cor || "—")], ["Quilometragem", v.km ? `${inteiro(v.km)} km` : "—"], ["Cadastrado em", dataBR(v.criado)],
          ["Na W-VTG", v.rede === true ? "Publicado" : v.rede === false ? "Só você vê" : "Não decidido"]])}</div>
        <div class="cartao"><h2>Financeiro</h2>${kv([["Compra", brl(v.compra)], ["Despesas", brl(v.despTotal)], ["Investido", `<b>${brl(v.investido)}</b>`], ["Valor pedido", brl(v.pedido)],
          ["FIPE" + (v.fipeRef ? ` (${esc(v.fipeRef)})` : ""), v.fipe ? brl(v.fipe) : "—"],
          ...(difFipe != null ? [["Pedido em relação à FIPE", `<span class="${difFipe <= 0 ? "okt" : ""}">${difFipe > 0 ? "+" : ""}${brl(difFipe)}</span>`]] : []),
          [v.vendido ? "Dias em estoque até a venda" : "Dias em estoque", inteiro(v.dias)],
          ...(v.vendido && v.venda ? [["Vendido por", `<b>${brl(v.venda.preco)}</b>`], ["Lucro da operação", `<b class="${v.lucro >= 0 ? "okt" : "badt"}">${brl(v.lucro)}</b>`]] : [])])}</div>
      </div>
      <div class="cartao" style="margin-bottom:14px"><h2>Despesas do veículo</h2>${v.desp.length ? `<div class="rolar"><table class="tabela"><thead><tr><th>Data</th><th>Categoria</th><th>Detalhe</th><th style="text-align:right">Valor</th></tr></thead><tbody>
        ${[...v.desp].sort((a, b) => new Date(b.data || 0) - new Date(a.data || 0)).map((d) => `<tr><td>${dataBR(d.data)}</td><td>${esc(d.cat)}</td><td>${esc(d.det || "—")}</td><td style="text-align:right">${brl(d.val)}</td></tr>`).join("")}
        <tr><td colspan="3"><b>Total</b></td><td style="text-align:right"><b>${brl(v.despTotal)}</b></td></tr></tbody></table></div>` : vazio("Nenhuma despesa lançada.")}</div>
      <div class="grid2">
        ${dono ? `<div class="cartao"><h2>Proprietário anterior</h2>${kv([["Nome", esc(dono.name || "—")], ["CPF", `<span data-cpf="${esc(cpfCompleto(dono.cpf))}">${cpfMascara(dono.cpf)}</span>`], ["Telefone", esc(dono.phone || "—")], ["Cidade / UF", esc([dono.city, dono.state].filter(Boolean).join(" / ") || "—")]])}${dono.notes ? `<p class="muted small">${esc(dono.notes)}</p>` : ""}<button class="sec sm" data-revelar>Mostrar CPF completo</button></div>` : ""}
        ${v.vendido && v.venda ? `<div class="cartao"><h2>Venda</h2>${kv([["Data", dataBR(v.venda.data)], ["Valor", brl(v.venda.preco)], ["Comprador", esc(v.venda.comprador || "—")], ["CPF do comprador", `<span data-cpf="${esc(cpfCompleto(v.venda.cpf))}">${cpfMascara(v.venda.cpf)}</span>`],
          ["Telefone", esc(v.venda.tel || "—")], ["Pagamento", esc(v.venda.pagamento || "—")], ["Despachante / escritório", esc(v.venda.escritorio || "—")]])}<button class="sec sm" data-revelar>Mostrar CPF completo</button></div>` : ""}
      </div>
      ${meus.length ? `<div class="cartao"><div class="cab"><h2>Envios ao despachante</h2><a href="#/despachante" class="small">Ver todos</a></div>${meus.map((e) => `<div class="item"><span class="dot ${abertas(e).length ? "r" : e.status === "concluido" ? "g" : "a"}"></span><span style="flex:1">${esc(e.revogado ? "Cancelado" : stRot(e.status))}${abertas(e).length ? ` · ${abertas(e).length} pendência(s)` : ""}</span><span class="muted small">${dataBR(e.criado_em)}</span></div>`).join("")}</div>` : ""}
      <p class="muted small">Os dados são lidos do aplicativo. Para alterar este veículo, use o aplicativo VTG.</p>`;
    for (const b of $$("[data-revelar]", box)) b.onclick = () => { const cartao = b.closest(".cartao"), mostrando = b.dataset.on === "1"; b.dataset.on = mostrando ? "" : "1"; b.textContent = mostrando ? "Mostrar CPF completo" : "Ocultar CPF"; for (const s of $$("[data-cpf]", cartao)) s.textContent = mostrando ? cpfMascara(s.dataset.cpf) : s.dataset.cpf; };
    if (v.fotos) {
      const paths = Array.from({ length: Math.min(v.fotos, 20) }, (_, n) => caminhoFoto(v, n));
      const urls = await urlsAssinadas("perfil", paths);
      if (minha !== gen) return;
      $("#gal").innerHTML = paths.map((p) => urls[p] ? `<a href="${esc(urls[p])}" target="_blank" rel="noopener"><img src="${esc(urls[p])}" alt="Foto do veículo" loading="lazy"></a>` : "").join("") || vazio("Não foi possível carregar as fotos.");
    }
  } catch (e) { if (minha === gen) erroTela(box, e, rotear); }
}

// ====================== vendas e financeiro ======================
const periodoDe = (k) => {
  const h = new Date();
  if (k === "mes") return [new Date(h.getFullYear(), h.getMonth(), 1), new Date(h.getFullYear(), h.getMonth() + 1, 1)];
  if (k === "30") return [new Date(h.getTime() - 30 * 864e5), new Date(h.getTime() + 1)];
  if (k === "ano") return [new Date(h.getFullYear(), 0, 1), new Date(h.getFullYear() + 1, 0, 1)];
  return [new Date(0), new Date(8.64e15)];
};
const PERIODOS = { mes: "Este mês", 30: "Últimos 30 dias", ano: "Este ano", tudo: "Tudo" };
let periodoSel = "mes";
// Mesmas contas do aplicativo: lucro = preço da venda − (compra + despesas do veículo).
function resumoPeriodo(lista, [ini, fim]) {
  const dentro = (v) => { if (!v) return false; const d = new Date(v); return d >= ini && d < fim; };
  const vendas = lista.filter((v) => v.venda && dentro(v.venda.data));
  return { vendas, qtd: vendas.length, receita: vendas.reduce((s, v) => s + v.venda.preco, 0), lucro: vendas.reduce((s, v) => s + (v.lucro || 0), 0), custo: vendas.reduce((s, v) => s + v.investido, 0),
    despesas: lista.reduce((s, v) => s + v.desp.filter((d) => dentro(d.data)).reduce((a, d) => a + d.val, 0), 0), compras: lista.filter((v) => dentro(v.criado)).reduce((s, v) => s + v.compra, 0) };
}
async function vVendas() {
  const minha = gen, box = casca("vendas", "Vendas e financeiro", "Resultado das vendas, calculado como no aplicativo", '<button class="sec sm" id="atu">Atualizar</button>');
  $("#atu").onclick = () => { limparCache(); rotear(); };
  try {
    const lista = await veiculos();
    if (minha !== gen) return;
    box.innerHTML = `<div class="barra"><div class="chips">${Object.entries(PERIODOS).map(([k, r]) => `<button class="chip ${periodoSel === k ? "on" : ""}" data-p="${k}">${r}</button>`).join("")}</div></div><div id="res"></div>`;
    const desenhar = () => {
      const r = resumoPeriodo(lista, periodoDe(periodoSel)), res = $("#res");
      const ordenadas = [...r.vendas].sort((a, b) => new Date(b.venda.data) - new Date(a.venda.data));
      const meses = {};
      for (const v of r.vendas) { const d = new Date(v.venda.data), k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; const m = (meses[k] ||= { n: 0, rec: 0, luc: 0 }); m.n++; m.rec += v.venda.preco; m.luc += v.lucro || 0; }
      const chaves = Object.keys(meses).sort().reverse();
      res.innerHTML = `<div class="kpis">${kpi("Vendas", brl(r.receita), `${inteiro(r.qtd)} veículo${r.qtd === 1 ? "" : "s"}`)}${kpi("Lucro das vendas", brl(r.lucro), r.receita ? `${(r.lucro / r.receita * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% do valor vendido` : "—", corLucro(r.qtd ? r.lucro : null))}
          ${kpi("Custo dos vendidos", brl(r.custo), "Compra + despesas")}${kpi("Despesas lançadas", brl(r.despesas), `Compras no período: ${brl(r.compras)}`)}</div>
        <div class="cartao" style="margin-bottom:14px"><h2>Por mês</h2>${chaves.length ? `<div class="rolar"><table class="tabela"><thead><tr><th>Mês</th><th style="text-align:right">Vendas</th><th style="text-align:right">Valor vendido</th><th style="text-align:right">Lucro</th></tr></thead><tbody>
          ${chaves.map((k) => `<tr><td>${esc(mesRot(k))}</td><td style="text-align:right">${meses[k].n}</td><td style="text-align:right">${brl(meses[k].rec)}</td><td style="text-align:right" class="${meses[k].luc >= 0 ? "okt" : "badt"}">${brl(meses[k].luc)}</td></tr>`).join("")}</tbody></table></div>` : vazio("Nenhuma venda no período.")}</div>
        <div class="cartao"><h2>Vendas do período</h2>${ordenadas.length ? `<div class="rolar"><table class="tabela"><thead><tr><th>Data</th><th>Veículo</th><th>Comprador</th><th style="text-align:right">Vendido</th><th style="text-align:right">Custo</th><th style="text-align:right">Lucro</th></tr></thead><tbody>
          ${ordenadas.map((v) => `<tr><td>${dataBR(v.venda.data)}</td><td><a href="#/estoque/${v.id}">${esc(v.titulo)}</a> <span class="muted small">${esc(v.placa)}</span></td><td>${esc(v.venda.comprador || "—")}</td><td style="text-align:right">${brl(v.venda.preco)}</td><td style="text-align:right">${brl(v.investido)}</td><td style="text-align:right" class="${v.lucro >= 0 ? "okt" : "badt"}">${brl(v.lucro)}</td></tr>`).join("")}</tbody></table></div>` : vazio("Nenhuma venda no período.")}</div>
        <p class="muted small">Despesas comuns da operação (aluguel, salários, marketing…) ficam só no aplicativo; por isso o lucro aqui é o das vendas, antes dessas despesas.</p>`;
    };
    for (const b of $$("[data-p]", box)) b.onclick = () => { periodoSel = b.dataset.p; $$("[data-p]", box).forEach((x) => x.classList.toggle("on", x === b)); desenhar(); };
    desenhar();
  } catch (e) { if (minha === gen) erroTela(box, e, rotear); }
}

// ====================== consulta de placa ======================
const PLACA = /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/;
let sessaoConsultas = [];
let escolhas = {}; // placa → "media" ou o código FIPE confirmado; vale enquanto o portal está aberto
// Aceita a resposta da função consultar-placa e o resultado que o app salva em consultas_salvas.
function normPlaca(x) {
  if (!x) return null;
  const fp = typeof x.fipe === "object" && x.fipe ? x.fipe : null;
  // Duas ou mais versões possíveis: a lista do servidor, a guardada pelo app ou, sem valor nenhum, os candidatos da tabela.
  const novas = x.fipe_versoes || (x.fipe == null ? (x.fipe_candidatos || []).filter((c) => c.codigo) : []);
  const versoes = novas.length > 1 ? novas : x.fipeVersoes || [];
  return { placa: x.placa || x.plate || "", marca: x.marca || x.brand || "", modelo: x.modelo || x.model || "", ano: x.ano || x.year || "", cor: x.cor || x.color || "", comb: x.combustivel || x.fuel || "",
    cidade: x.municipio || x.city || "", uf: x.uf || "", fipe: fp ? fp.valor : x.fipe, fipeRef: fp ? fp.referencia : x.fipeRef, fipeAnt: fp?.anterior?.valor ?? x.fipeAnteriorValor, fipeAntMes: fp?.anterior?.mes ?? x.fipeAnteriorMes,
    desatualizada: x.fipe_desatualizada ?? x.fipeDesatualizada, candidatos: x.fipe_candidatos || x.fipeCandidatos || [],
    anoModelo: x.ano_modelo || x.anoModelo, motor: x.motor, potencia: x.potencia, cilindradas: x.cilindradas, tipo: x.tipo || x.tipoVeiculo, carroceria: x.carroceria, origem: x.origem, lotacao: x.lotacao,
    placaAntiga: x.placa_antiga || x.placaAntiga, finalChassi: x.final_chassi || x.finalChassi,
    versoes: versoes.length > 1 ? versoes : null, criterio: x.fipe_criterio || x.fipeCriterio || "", usaMedia: x.fipeSource === "media", escolha: x.fipeEscolha || null,
    dosCandidatos: !x.fipe_versoes && novas.length > 1 };
}
const mediaDe = (v) => Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100;
const menorMaior = (l) => `Menor ${brl(Math.min(...l.map((v) => v.valor)))} · Maior ${brl(Math.max(...l.map((v) => v.valor)))}`;
// Mesmas regras do aplicativo: até a confirmação vale a média; a comparação com o mês anterior só se todas as versões tiverem o valor.
function comEscolha(p, c) {
  const v = p.versoes.find((x) => x.codigo === c);
  const ant = p.versoes.map((x) => x.anterior).filter(Boolean), todas = ant.length === p.versoes.length;
  return { ...p, escolha: v || c === "media" ? c : null, usaMedia: !v, trocando: false,
    fipe: v ? v.valor : mediaDe(p.versoes.map((x) => x.valor)),
    fipeRef: v ? v.referencia : p.versoes.find((x) => x.referencia)?.referencia,
    fipeAnt: v ? v.anterior?.valor : todas ? mediaDe(ant.map((a) => a.valor)) : null,
    fipeAntMes: v ? v.anterior?.mes : todas ? ant[0].mes : null };
}
// Confirmação da versão: só na consulta feita aqui. A consulta salva é do aplicativo e a web não a altera.
function blocoVersoes(p) {
  if (!p.consulta || !p.versoes) return "";
  if (p.escolha && !p.trocando) {
    const v = p.versoes.find((x) => x.codigo === p.escolha);
    return `<div class="item" style="margin-top:12px"><span style="flex:1">${v ? `Versão confirmada: <b>${esc(v.modelo)}</b> (${esc(v.codigo)})` : "Usando a média das versões."}</span><button type="button" class="sec sm" data-trocar>Trocar versão</button></div>`;
  }
  const linha = (v) => `<button type="button" class="sec" data-escolha="${esc(v.codigo)}" style="width:100%;justify-content:space-between;text-align:left;margin-top:8px"><span>${esc(v.modelo)}<br><span class="muted small">FIPE ${esc(v.codigo)}${v.referencia ? " · " + esc(v.referencia) : ""}</span></span><span style="white-space:nowrap">${p.escolha === v.codigo ? "✓ " : ""}${brl(v.valor)}</span></button>`;
  return `<h3 style="margin-top:14px">Confirme a versão</h3>
    <p class="muted small">O cadastro da placa não identifica a versão exata. ${p.versoes.length} versões da Tabela FIPE combinam com este veículo.</p>
    <button type="button" data-escolha="media" style="width:100%;flex-direction:column;gap:2px;padding:14px">Inserir a média<span style="font-size:24px">${brl(mediaDe(p.versoes.map((v) => v.valor)))}</span><span class="small">${menorMaior(p.versoes)}</span></button>
    <p class="muted small" style="margin:12px 0 0">Ou escolha a versão</p>${p.versoes.map(linha).join("")}`;
}
function cartaoPlaca(p) {
  const par = (k, v) => (v ? [k, esc(v)] : null);
  const dif = p.fipe && p.fipeAnt ? p.fipe - p.fipeAnt : null;
  const media = p.usaMedia && p.versoes;
  const sobMedia = media ? `<br><span class="muted small">${menorMaior(p.versoes)}${p.escolha ? "" : p.consulta ? "<br>Versão a confirmar" : "<br>Versão a confirmar no aplicativo"}</span>` : "";
  return `<div class="cartao"><div class="cab"><h2>${esc(p.placa)} · ${esc([p.marca, p.modelo].filter(Boolean).join(" ") || "Veículo")}</h2></div>
    ${kv([par("Ano", [p.ano, p.anoModelo && p.anoModelo !== p.ano ? "/ " + p.anoModelo : ""].filter(Boolean).join(" ")), par("Cor", p.cor), par("Combustível", p.comb), par("Município / UF", [p.cidade, p.uf].filter(Boolean).join(" / ")),
      par("Motor", p.motor), par("Potência", p.potencia), par("Cilindradas", p.cilindradas), par("Tipo", p.tipo), par("Carroceria", p.carroceria), par("Origem", p.origem), par("Lotação", p.lotacao),
      par("Final do chassi", p.finalChassi), par("Placa anterior", p.placaAntiga),
      p.fipe ? [(media ? `Média FIPE de ${p.versoes.length} versões` : "Tabela FIPE") + (p.fipeRef ? ` (${esc(p.fipeRef)})` : ""), `<b>${brl(p.fipe)}</b>${dif != null ? ` <span class="${dif >= 0 ? "okt" : "badt"} small">${dif >= 0 ? "+" : ""}${brl(dif)} vs. ${esc(p.fipeAntMes || "mês anterior")}</span>` : ""}${sobMedia}`] : null].filter(Boolean))}
    ${blocoVersoes(p)}
    ${media ? `<p class="muted small" style="margin-top:12px">Média simples de ${p.versoes.length} versões da Tabela FIPE compatíveis com o cadastro: ${p.versoes.map((v) => `${esc(v.modelo)} (${esc(v.codigo)}) ${brl(v.valor)}`).join("; ")}. A placa não identifica a versão exata, e a média não é um valor publicado pela FIPE.${p.criterio ? " " + esc(p.criterio) : ""}</p>` : ""}
    ${p.consulta && p.versoes && p.dosCandidatos ? '<p class="muted small">Para fixar a versão deste modelo nas próximas consultas, escolha no aplicativo.</p>' : ""}
    ${!p.fipe && p.candidatos.length ? `<h3 style="margin-top:12px">Versões possíveis na FIPE</h3>${p.candidatos.map((c) => `<div class="item"><span style="flex:1">${esc(c.modelo)}</span><span>${brl(c.valor)}</span></div>`).join("")}<p class="muted small">Escolha a versão no aplicativo para fixar o valor.</p>` : ""}
    ${p.desatualizada ? '<p class="muted small">A tabela FIPE não respondeu agora; o valor é o da última consulta.</p>' : ""}</div>`;
}
async function vPlaca() {
  const minha = gen, box = casca("placa", "Consulta de placa", "Dados do veículo e valor na tabela FIPE");
  box.innerHTML = `<div class="grid2"><div class="cartao"><h2>Nova consulta</h2>
      <form id="fp"><label>Placa</label><input id="pl" name="placa" required maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABC1D23" style="text-transform:uppercase;letter-spacing:2px;font-weight:700">
      <div style="margin-top:12px"><button type="submit" id="go">Consultar</button></div><div id="aviso"></div></form>
      <p class="muted small" style="margin-top:12px">Consulta básica (dados do veículo e FIPE). Cada placa nova pode ter custo e há limite diário por usuário; placas já consultadas saem do cache. Chassi, Renavam e laudo cautelar continuam no aplicativo.</p></div>
      <div id="resultado"></div></div>
      <div class="cartao" style="margin-top:14px"><h2>Consultas salvas no aplicativo</h2><div id="salvas"><p class="muted">Carregando…</p></div></div>`;
  const resultado = $("#resultado"), aviso = $("#aviso");
  const mostrar = (p) => {
    resultado.innerHTML = cartaoPlaca(p);
    for (const b of $$("[data-escolha]", resultado)) b.onclick = () => {
      escolhas[p.placa] = b.dataset.escolha;
      const n = comEscolha(p, b.dataset.escolha);
      sessaoConsultas = sessaoConsultas.map((x) => (x.placa === n.placa ? n : x));
      mostrar(n);
    };
    const trocar = $("[data-trocar]", resultado); if (trocar) trocar.onclick = () => mostrar({ ...p, trocando: true });
  };
  if (sessaoConsultas[0]) mostrar(sessaoConsultas[0]);
  $("#pl").oninput = (ev) => { ev.target.value = ev.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""); };
  $("#fp").onsubmit = async (ev) => {
    ev.preventDefault(); const placa = $("#pl").value.trim().toUpperCase(), btn = $("#go"); msg(aviso, "");
    if (!PLACA.test(placa)) return msg(aviso, "Placa inválida. Use o formato ABC1D23 ou ABC1234.");
    btn.disabled = true; btn.textContent = "Consultando…";
    try {
      const { data, error } = await sb.functions.invoke("consultar-placa", { body: { placa } });
      if (error) {
        const st = error.context?.status;
        throw new Error(st === 400 ? "Placa inválida." : st === 404 ? "Placa não encontrada." : st === 429 ? "Limite diário de consultas atingido. Tente de novo amanhã." : st === 401 ? "Sua sessão expirou. Entre de novo." : "Consulta indisponível agora. Tente de novo em instantes.");
      }
      let p = normPlaca(data); if (!p || !p.placa) throw new Error("Consulta indisponível agora. Tente de novo em instantes.");
      p.consulta = true;
      if (p.versoes) p = comEscolha(p, escolhas[p.placa]); // sem escolha guardada (ou fora da lista): média, a confirmar
      sessaoConsultas = [p, ...sessaoConsultas.filter((x) => x.placa !== p.placa)].slice(0, 10);
      mostrar(p);
    } catch (e) { msg(aviso, e.message); }
    btn.disabled = false; btn.textContent = "Consultar";
  };
  try {
    const { data, error } = await sb.from("consultas_salvas").select("id,placa,resultado,consultado_em").order("consultado_em", { ascending: false }).limit(100);
    if (minha !== gen) return;
    if (error) throw error;
    const lista = (data || []).map((r) => ({ r, p: normPlaca(r.resultado) })).filter((x) => x.p);
    for (const { p } of lista) if (p.escolha) escolhas[p.placa] ??= p.escolha; // o que já foi confirmado no app vale aqui
    $("#salvas").innerHTML = lista.length ? `<div class="rolar"><table class="tabela"><thead><tr><th>Placa</th><th>Veículo</th><th>FIPE</th><th>Data</th><th></th></tr></thead><tbody>
        ${lista.map((x, i) => `<tr><td><b>${esc(x.r.placa)}</b></td><td>${esc([x.p.marca, x.p.modelo, x.p.ano].filter(Boolean).join(" "))}</td><td>${x.p.fipe ? brl(x.p.fipe) + (x.p.usaMedia ? ' <span class="muted small">média</span>' : "") : "—"}</td><td>${dataBR(x.r.consultado_em)}</td><td><button class="sec sm" data-v="${i}">Ver</button></td></tr>`).join("")}</tbody></table></div>` : vazio("Nenhuma consulta salva ainda.");
    for (const b of $$("[data-v]")) b.onclick = () => { mostrar(lista[Number(b.dataset.v)].p); resultado.scrollIntoView?.({ behavior: "smooth", block: "nearest" }); };
  } catch (e) { if (minha === gen) $("#salvas").innerHTML = vazio("Não foi possível carregar as consultas salvas."); }
}

// ====================== W-VTG ======================
async function vWvtg() {
  const minha = gen, box = casca("wvtg", "W-VTG", "Seus anúncios na vitrine e seus favoritos", '<button class="sec sm" id="atu">Atualizar</button>');
  $("#atu").onclick = () => rotear();
  box.innerHTML = `<div class="cartao" style="margin-bottom:14px"><h2>Meus anúncios</h2><div id="meus"><p class="muted">Carregando…</p></div></div><div class="cartao"><h2>Favoritos</h2><div id="favs"><p class="muted">Carregando…</p></div></div>
    <p class="muted small">Publicar, ocultar ou editar anúncios é feito no aplicativo.</p>`;
  const card = (a, dono) => {
    const foto = (a.fotos || [])[0];
    return `<div class="pacote"><div class="corpo"><div class="foto">${foto ? `<img src="${esc(fotoWgiro(foto))}" alt="" loading="lazy">` : "Sem foto"}</div>
      <div class="info"><b>${esc([a.marca, a.modelo].filter(Boolean).join(" ") || "Veículo")}</b><span class="muted">${esc([a.versao, a.ano, a.km ? inteiro(a.km) + " km" : ""].filter(Boolean).join(" · "))}</span>
      <div style="margin-top:6px">${dono ? `<span class="badge-st ${a.publicado ? "b-ok" : "b-gray"}" style="font-size:12px;padding:3px 10px">${a.publicado ? "Publicado" : "Oculto"}</span>` : `<span class="muted small">${esc([a.loja_nome, [a.cidade, a.uf].filter(Boolean).join("/")].filter(Boolean).join(" · "))}</span>`}</div></div></div>
      <div class="small"><b>${brl(a.preco)}</b>${a.fipe_valor ? ` <span class="muted">· FIPE ${brl(a.fipe_valor)}</span>` : ""}${dono && UUID.test(a.id) && (cache.veic || []).some((v) => v.id === String(a.id).toLowerCase()) ? ` · <a href="#/estoque/${esc(String(a.id).toLowerCase())}">Ver no estoque</a>` : ""}</div></div>`;
  };
  const cols = "id,marca,modelo,versao,ano,cor,combustivel,cambio,km,preco,fipe_valor,fipe_ref,fotos,publicado,criado_em,atualizado_em";
  const [m, fv] = await Promise.allSettled([
    sb.from("wgiro_anuncios").select(cols).eq("usuario_id", user.id).order("atualizado_em", { ascending: false }).limit(200),
    sb.rpc("wgiro_buscar", { p_so_favoritos: true, p_limite: 50, p_offset: 0 }),
    veiculos().catch(() => null),
  ]);
  if (minha !== gen) return;
  const meus = m.status === "fulfilled" && !m.value.error ? m.value.data || [] : null;
  $("#meus").innerHTML = meus === null ? vazio("Não foi possível carregar seus anúncios.") : meus.length ? `<div class="pacotes">${meus.map((a) => card(a, true)).join("")}</div>` : vazio("Você ainda não tem anúncios na W-VTG.");
  const favs = fv.status === "fulfilled" && !fv.value.error ? fv.value.data || [] : null;
  $("#favs").innerHTML = favs === null ? vazio("Não foi possível carregar seus favoritos.") : favs.length ? `<div class="pacotes">${favs.map((a) => card(a, false)).join("")}</div>` : vazio("Você ainda não favoritou anúncios.");
}

// ====================== despachante: vínculo e envios ======================
const STATUS = [["recebido", "Recebido"], ["conferido", "Conferido"], ["vistoria", "Vistoria"], ["protocolado", "Protocolo"], ["concluido", "Concluído"]];
const stRot = (s) => (STATUS.find((x) => x[0] === s) || [0, "Enviado"])[1];
const stCor = (s) => ({ concluido: "b-ok", protocolado: "b-ok", vistoria: "b-warn", conferido: "b-ok", recebido: "b-gray" }[s] || "b-gray");
const ST_VINC = { pendente: ["Aguardando aprovação", "b-warn"], ativo: ["Ativo", "b-ok"], recusado: ["Recusado", "b-bad"], revogado: ["Encerrado", "b-gray"] };
let cacheVinc = { t: 0, v: null };
async function vinculos(forcar = false) {
  if (!forcar && cacheVinc.v && Date.now() - cacheVinc.t < FRESCO) return cacheVinc.v;
  const { data, error } = await sb.rpc("meus_vinculos");
  if (error) throw error;
  cacheVinc = { t: Date.now(), v: data || [] };
  return cacheVinc.v;
}
function etapas(status) {
  const i = STATUS.findIndex((s) => s[0] === status);
  return `<div class="etapas">${STATUS.map((s, k) => `<div class="etapa ${k < i || status === "concluido" ? "feito" : k === i ? "atual" : ""}"><span class="c">${k < i || status === "concluido" ? "✓" : ""}</span>${s[1]}</div>`).join("")}</div>`;
}
const MSG_VINC = { codigo_invalido: "Código inválido. Confira com o despachante e tente de novo.", despachante_indisponivel: "Este despachante não está recebendo pedidos agora.",
  muitas_tentativas: "Muitos códigos errados. Aguarde 1 hora para tentar de novo.", limite_diario: "Limite de pedidos por dia atingido. Tente amanhã.", aguarde_24h: "Aguarde 24 horas para pedir de novo a este despachante.", sem_sessao: "Sua sessão expirou. Entre de novo." };
const motivo = (e) => { const t = String(e?.message || e || ""); return Object.keys(MSG_VINC).find((k) => t.includes(k)); };
async function vDespachante() {
  const minha = gen, box = casca("despachante", "Despachante", "Vínculo, envios e andamento das transferências", '<button class="sec sm" id="atu">Atualizar</button>');
  $("#atu").onclick = () => { limparCache(); rotear(); };
  box.innerHTML = `<div class="cartao" style="margin-bottom:14px"><h2>Vincular a um despachante</h2>
      <p class="muted small">Peça ao despachante o código dele (formato XXXXX-XXXXX). Quando ele aprovar, você envia pacotes direto para ele e conversa só com ele.</p>
      <form id="fv" class="linha-form"><div><label>Código do despachante</label><input id="cod" required maxlength="11" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXXX-XXXXX" style="text-transform:uppercase;letter-spacing:1px"></div>
      <div><label>Mensagem (opcional)</label><input id="mv" maxlength="200" placeholder="Quem é você, em poucas palavras"></div>
      <div style="align-self:end"><button type="submit" id="env">Enviar pedido</button></div></form><div id="avv"></div></div>
    <div class="cartao" style="margin-bottom:14px"><h2>Meus despachantes</h2><div id="vincs"><p class="muted">Carregando…</p></div></div>
    <div class="cartao"><h2>Envios de pacotes</h2><div id="envs"><p class="muted">Carregando…</p></div></div>
    <p class="muted small">Os pacotes (ficha de transferência, fotos e documentos) são criados no aplicativo; aqui você acompanha o andamento.</p>`;
  $("#cod").oninput = (ev) => {
    const s = ev.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
    ev.target.value = s.length > 5 ? s.slice(0, 5) + "-" + s.slice(5) : s;
  };
  $("#fv").onsubmit = async (ev) => {
    ev.preventDefault(); const btn = $("#env"), av = $("#avv"); btn.disabled = true; msg(av, "");
    const { data, error } = await sb.rpc("solicitar_vinculo", { p_codigo: $("#cod").value.trim(), p_mensagem: $("#mv").value.trim() });
    btn.disabled = false;
    if (error) return msg(av, MSG_VINC[motivo(error)] || "Não foi possível enviar o pedido agora.");
    if (!data?.ok) return msg(av, MSG_VINC[data?.erro] || "Não foi possível enviar o pedido.");
    msg(av, data.status === "ativo" ? `Você já está vinculado a ${data.despachante_nome || "este despachante"}.` : `Pedido enviado a ${data.despachante_nome || "o despachante"}. Aguarde a aprovação.`, "ok");
    $("#cod").value = ""; $("#mv").value = ""; cacheVinc = { t: 0, v: null }; cache.tEnv = 0;
    desenharVinculos();
  };
  async function desenharVinculos() {
    const el = $("#vincs"); if (!el) return;
    try {
      const lista = (await vinculos(true)).filter((x) => x.minha_funcao === "vendedor");
      if (minha !== gen) return;
      el.innerHTML = lista.length ? lista.map((x) => { const [rot, cor] = ST_VINC[x.status] || [x.status, "b-gray"];
        return `<div class="item" style="align-items:flex-start;flex-wrap:wrap"><div style="flex:1;min-width:200px"><b>${esc(x.outro_nome)}</b> <span class="badge-st ${cor}" style="font-size:11px;padding:2px 9px;margin-left:6px">${esc(rot)}</span>
          <div class="muted small">${esc([x.outro_local, x.outro_telefone].filter(Boolean).join(" · "))}${x.outro_local || x.outro_telefone ? " · " : ""}pedido em ${dataBR(x.solicitado_em)}${x.decidido_em ? `, decidido em ${dataBR(x.decidido_em)}` : ""}</div></div>
          <div class="acoes">${x.status === "ativo" ? `<button class="sm" data-chat="${esc(x.id)}">Conversar</button>` : ""}${x.status === "ativo" || x.status === "pendente" ? `<button class="bad sm" data-revogar="${esc(x.id)}">${x.status === "ativo" ? "Encerrar vínculo" : "Cancelar pedido"}</button>` : ""}</div></div>`; }).join("") : vazio("Você ainda não pediu vínculo com nenhum despachante.");
      for (const b of $$("[data-revogar]", el)) b.onclick = async () => {
        if (!confirm("Encerrar este vínculo? Pacotes em andamento enviados por ele deixam de valer e a conversa fica só para leitura.")) return;
        b.disabled = true; const { error } = await sb.rpc("revogar_vinculo", { p_id: b.dataset.revogar });
        if (error) { b.disabled = false; return msg($("#avv"), "Não foi possível encerrar agora."); }
        cacheVinc = { t: 0, v: null }; cache.tEnv = 0; rotear();
      };
      for (const b of $$("[data-chat]", el)) b.onclick = async () => {
        b.disabled = true; const x = lista.find((y) => y.id === b.dataset.chat);
        let c = x?.conversa_id;
        if (!c) { const { data, error } = await sb.rpc("chat_iniciar_despachante", { p_vinculo: b.dataset.chat }); if (error) { b.disabled = false; return msg($("#avv"), "Não foi possível abrir a conversa agora."); } c = data; }
        cache.tChat = 0; location.hash = `#/mensagens/${c}`;
      };
    } catch (e) { if (minha === gen) el.innerHTML = vazio("Não foi possível carregar seus vínculos."); }
  }
  desenharVinculos();
  try {
    const lista = await envios(true);
    if (minha !== gen) return;
    $("#envs").innerHTML = lista.length ? `<div class="pacotes">${lista.map((e) => {
      const ab = abertas(e), v = e.veiculo || {}, titulo = [v.marca, v.modelo].filter(Boolean).join(" ") || "Veículo", cancelado = e.revogado;
      return `<div class="pacote"><div class="info"><b>${esc(titulo)}</b><span class="muted">${esc([v.placa, v.ano, v.cor].filter(Boolean).join(" · "))}</span>
        ${e.comprador?.nome ? `<div class="small">Comprador: ${esc(e.comprador.nome)}</div>` : ""}</div>
        <div><span class="badge-st ${cancelado ? "b-bad" : stCor(e.status)}" style="font-size:12px;padding:3px 10px">${cancelado ? "Cancelado" : stRot(e.status)}</span>${e.prazo ? ` <span class="muted small">prazo ${diaPuro(e.prazo)}</span>` : ""}</div>
        ${cancelado ? "" : etapas(e.status)}
        ${ab.length ? `<div class="small"><b>Pendências abertas</b>${ab.map((p) => `<div class="item"><span class="dot ${p.urgente ? "r" : "a"}"></span>${esc(p.texto)}</div>`).join("")}</div>` : ""}
        ${(e.historico || []).length ? `<details class="small"><summary>Histórico</summary>${[...e.historico].reverse().map((h) => `<div class="item"><span style="flex:1">${esc(stRot(h.status))}${h.nota ? ` — ${esc(h.nota)}` : ""}</span><span class="muted">${dataHora(h.em)}</span></div>`).join("")}</details>` : ""}
        ${(e.docs_despachante || []).length ? `<div class="small"><b>Documentos do despachante</b>${e.docs_despachante.map((d) => `<div class="item"><span style="flex:1">${esc(d.nome)}</span><button class="sec sm" data-doc="${esc(d.arquivo)}">Abrir</button></div>`).join("")}</div>` : ""}
        <div class="muted small">Enviado em ${dataBR(e.criado_em)}${e.recebido_em ? ` · recebido em ${dataBR(e.recebido_em)}` : ""}</div></div>`;
    }).join("")}</div>` : vazio("Nenhum pacote enviado ao despachante ainda.");
    for (const b of $$("[data-doc]")) b.onclick = async () => {
      b.disabled = true; const { data } = await sb.storage.from("perfil").createSignedUrl(b.dataset.doc, 300); b.disabled = false;
      if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener"); else msg($("#avv"), "Não foi possível abrir o documento agora.");
    };
  } catch (e) { if (minha === gen) $("#envs").innerHTML = vazio("Não foi possível carregar os envios."); }
}

// ====================== mensagens ======================
async function vMensagens() {
  const minha = gen, box = casca("mensagens", "Mensagens", "Conversas com despachantes e outros vendedores", '<button class="sec sm" id="atu">Atualizar</button>');
  $("#atu").onclick = () => { cache.tChat = 0; rotear(); };
  try {
    const lista = [...(await conversas(true))].sort((a, b) => String(b.ultima_em).localeCompare(String(a.ultima_em)));
    if (minha !== gen) return;
    box.innerHTML = `<div class="cartao">${lista.length ? lista.map((c) => `<a class="item" href="#/mensagens/${esc(c.id)}" style="align-items:flex-start">
        <span style="flex:1;min-width:0"><b>${esc(c.outro_nome || "Conversa")}</b>${c.vinculo_id ? ' <span class="pill">Despachante</span>' : ""}${c.anuncio_titulo ? ` <span class="muted small">· ${esc(c.anuncio_titulo)}</span>` : ""}
        <div class="muted small" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(semAnexo(c.ultima_texto) || "Sem mensagens")}</div></span>
        <span style="text-align:right"><span class="muted small">${c.ultima_em ? dataBR(c.ultima_em) : ""}</span>${Number(c.nao_lidas) ? `<div><span class="pill" style="background:var(--azul);color:#fff;border-color:var(--azul)">${inteiro(c.nao_lidas)}</span></div>` : ""}</span></a>`).join("") : vazio("Nenhuma conversa ainda. Vincule-se a um despachante ou converse pela W-VTG no aplicativo.")}</div>`;
  } catch (e) { if (minha === gen) erroTela(box, e, rotear); }
}
async function vConversa(id) {
  const minha = gen, box = casca("mensagens", "Conversa", "Mensagens");
  if (!UUID.test(id)) { box.innerHTML = `<div class="cartao">${vazio("Conversa não encontrada.")}<a class="btn sec sm" href="#/mensagens">Voltar</a></div>`; return; }
  const cid = id.toLowerCase();
  try {
    const info = (await conversas(true)).find((c) => String(c.id).toLowerCase() === cid);
    if (minha !== gen) return;
    if (!info) { box.innerHTML = `<div class="cartao">${vazio("Conversa não encontrada.")}<a class="btn sec sm" href="#/mensagens">Voltar</a></div>`; return; }
    const somenteLeitura = !!info.somente_leitura;
    $(".tit h1").textContent = info.outro_nome || "Conversa"; $(".tit p").textContent = info.vinculo_id ? "Canal exclusivo com o despachante (só texto)" : (info.anuncio_titulo || "Conversa");
    box.innerHTML = `<p><a href="#/mensagens" class="small">← Voltar às mensagens</a></p>
      <div class="cartao"><div class="chat" id="chat"><p class="muted">Carregando…</p></div>
      ${somenteLeitura ? '<p class="muted small" style="margin-top:12px">Esta conversa está encerrada e fica só para leitura.</p>'
        : `<form id="fm" class="envio"><textarea id="tx" rows="2" maxlength="1000" placeholder="Escreva sua mensagem" required></textarea><button type="submit" id="en">Enviar</button></form><div id="avm"></div>`}</div>`;
    let ultimo = -1;
    const desenhar = async (forcarRolar = false) => {
      const { data, error } = await sb.from("chat_mensagens").select("id,conversa_id,de,texto,criado_em,lida_em").eq("conversa_id", cid).order("id", { ascending: false }).limit(200);
      if (minha !== gen || error) return;
      const ms = [...(data || [])].reverse(), fim = ms.length ? ms[ms.length - 1].id : 0;
      if (fim === ultimo && !forcarRolar) return;
      const el = $("#chat"); if (!el) return;
      const noFim = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
      ultimo = fim;
      el.innerHTML = ms.length ? ms.map((m) => { const eu = m.de === user.id, t = String(m.texto || ""), anexo = t.includes("\n§");
        return `<div class="bolha ${eu ? "eu" : ""}">${esc(semAnexo(t))}${anexo ? "<br><small>Anexo: abra no aplicativo para ver.</small>" : ""}<small>${dataHora(m.criado_em)}${eu && m.lida_em ? " · lida" : ""}</small></div>`; }).join("") : vazio("Nenhuma mensagem ainda.");
      if (noFim || forcarRolar) el.scrollTop = el.scrollHeight;
      if (ms.some((m) => m.de !== user.id && !m.lida_em)) { await sb.rpc("chat_marcar_lida", { p_conversa: cid }); cache.tChat = 0; pintarBadges(); }
    };
    await desenhar(true);
    timers.push(setInterval(() => { if (document.visibilityState === "visible") desenhar(); }, 8000));
    if (!somenteLeitura) {
      const enviar = async () => {
        const tx = $("#tx"), texto = tx.value.trim(), btn = $("#en"); if (!texto) return; btn.disabled = true; msg($("#avm"), "");
        const { data, error } = await sb.from("chat_mensagens").insert({ conversa_id: cid, texto }).select("id").single();
        btn.disabled = false;
        if (error) return msg($("#avm"), /limite_mensagens/.test(error.message) ? "Muitas mensagens seguidas. Aguarde um instante." : "Não foi possível enviar (a conversa pode ter sido encerrada ou bloqueada).");
        tx.value = ""; tx.focus();
        Promise.resolve(sb.functions.invoke("enviar-push", { body: { mensagem_id: data.id } })).catch(() => {}); // avisa o outro lado; se falhar, a mensagem já foi gravada
        desenhar(true);
      };
      $("#fm").onsubmit = (ev) => { ev.preventDefault(); enviar(); };
      $("#tx").onkeydown = (ev) => { if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)) { ev.preventDefault(); enviar(); } };
    }
  } catch (e) { if (minha === gen) erroTela(box, e, rotear); }
}

// ====================== roteador ======================
async function rotear() {
  const minha = ++gen; limparTimers();
  await carregarPerfil();
  if (minha !== gen) return;
  if (!user) return telaLogin();
  if (!papeis.includes("vendedor")) return entrarNoPortal();
  const { rota, arg } = rotaAtual();
  if (!NAV.some((n) => n[0] === rota)) return (location.hash = "#/inicio");
  window.scrollTo(0, 0);
  if (rota === "estoque" && arg) return vVeiculo(arg);
  if (rota === "mensagens" && arg) return vConversa(arg);
  return { inicio: vInicio, estoque: vEstoque, vendas: vVendas, placa: vPlaca, wvtg: vWvtg, despachante: vDespachante, mensagens: vMensagens }[rota]();
}
window.addEventListener("hashchange", rotear);
// Link com código de uso único (painel de administração ou modelo de e-mail com token_hash): vale em qualquer aparelho.
// O código sai da barra de endereço antes de qualquer outra coisa.
async function abrirLinkDeSenha(codigo) {
  history.replaceState(null, "", location.pathname + "#/");
  const { error } = await sb.auth.verifyOtp({ token_hash: codigo, type: "recovery" });
  if (error) return avisoLink("Link inválido", "Este link já foi usado ou venceu. Peça um novo em “Esqueci minha senha”.");
  novaSenha();
}
sb.auth.onAuthStateChange((ev) => { if (ev === "PASSWORD_RECOVERY") novaSenha(); });
function novaSenha() {
  root.innerHTML = `<div class="centro"><img class="logo" src="${logoSrc()}" alt="VTG"><div class="caixa"><h1>Nova senha</h1><form id="f"><label>Nova senha</label><input name="s" type="password" minlength="8" required autocomplete="new-password"><div style="margin-top:14px"><button type="submit">Salvar senha</button></div><div id="aviso"></div></form></div></div>`;
  $("#f").onsubmit = async (e) => { e.preventDefault(); const { error } = await sb.auth.updateUser({ password: e.target.s.value }); if (error) return msg($("#aviso"), erroAuth(error, "Não foi possível alterar a senha.")); history.replaceState(null, "", location.pathname + "#/"); rotear(); };
}

// ---------- sessão: desconecta após 2 horas sem uso (mesma regra do portal do despachante) ----------
// Agora o portal mostra dados de clientes, então a sessão não fica aberta para sempre num computador esquecido.
// Qualquer toque, tecla ou rolagem renova o prazo; o celular pausa os temporizadores em segundo plano,
// por isso a checagem também roda quando a aba volta a ficar visível.
const OCIOSO_MS = 2 * 60 * 60 * 1000;
let ultimoUso = Date.now();
for (const ev of ["pointerdown", "touchstart", "keydown", "scroll"]) addEventListener(ev, () => { ultimoUso = Date.now(); }, { passive: true, capture: true });
async function conferirOcioso() {
  if (!user || Date.now() - ultimoUso <= OCIOSO_MS) return;
  avisoLogin = "Você foi desconectado por inatividade (2 horas). Entre de novo.";
  await sair();
}
setInterval(conferirOcioso, 30000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") conferirOcioso(); });

// ---------- arranque: trata primeiro o que veio de um link de e-mail ----------
function avisoLink(titulo, texto) {
  root.innerHTML = `<div class="centro"><img class="logo" src="${logoSrc()}" alt="VTG"><div class="caixa"><h1>${esc(titulo)}</h1><p class="muted">${esc(texto)}</p><div style="margin-top:14px"><button id="ir">Continuar</button></div></div></div>`;
  $("#ir").onclick = () => { history.replaceState(null, "", location.pathname + "#/"); rotear(); };
}
async function iniciar() {
  if (URL_INICIAL.get("token_hash") && URL_INICIAL.get("type") === "recovery") return abrirLinkDeSenha(URL_INICIAL.get("token_hash"));
  if (ERRO_LINK) {
    history.replaceState(null, "", location.pathname);
    return avisoLink("Link inválido", "Este link venceu ou já foi usado. Peça um novo em “Esqueci minha senha”.");
  }
  if (URL_INICIAL.has("code")) {
    root.innerHTML = '<div class="centro"><p class="muted">Entrando…</p></div>';
    const { data } = await sb.auth.getSession(); // espera a biblioteca trocar o código
    const falhou = new URLSearchParams(location.search).has("code"); // quando a troca dá certo, ela tira o código do endereço
    history.replaceState(null, "", location.pathname + (location.hash || "#/"));
    if (falhou) return avisoLink("Não foi possível usar este link aqui", "Se você estava confirmando o e-mail, o cadastro já deve estar confirmado: é só entrar. Se estava trocando a senha, peça um novo link em “Esqueci minha senha” e abra-o neste mesmo navegador.");
    if (PEDIU_SENHA_NOVA && data.session) return novaSenha();
  }
  return rotear();
}
iniciar();
