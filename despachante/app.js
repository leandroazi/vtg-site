// VTG · portal web. Todas as permissões são verificadas no banco (RLS + funções); a tela só reflete o resultado.
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm";

// Endereço e chave pública do projeto (não são segredos)
const BASE = "https://qcvjxcxqnqolsmgrbias.supabase.co";
const KEY = "sb_publishable_dUZj4gs7kospzW1nrtmAIQ_Y-Y3tflh";
const sb = createClient(BASE, KEY, { auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });

const $ = (s, r = document) => r.querySelector(s);
const root = $("#root");
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const dt = (iso, o = { dateStyle: "short", timeStyle: "short" }) => { try { return new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Bahia", ...o }); } catch { return iso || ""; } };
const dia = (iso) => dt(iso, { dateStyle: "short" });
const brl = (n) => (typeof n === "number" && n > 0) ? n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "";
const kv = (pairs) => '<dl class="kv">' + pairs.filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== "")
  .map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("") + "</dl>";

// ---------- ícones (traço simples) ----------
const ICON = {
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>', box: '<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
  refresh: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/><path d="M3 21v-5h5"/>',
  alert: '<path d="M12 3l10 18H2L12 3z"/><path d="M12 10v5"/><path d="M12 18h.01"/>', check: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
  card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>', users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-4 3-6 7-6s7 2 7 6"/><path d="M17 4.5a3.5 3.5 0 0 1 0 7"/><path d="M19 14c2 .7 3 2.4 3 5"/>',
  file: '<path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6"/>', chart: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-8"/><path d="M22 20H2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.5 3.5-7 8-7s8 2.5 8 7"/>', bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 21a2 2 0 0 0 4 0"/>',
  car: '<path d="M5 17h14M4 17v-5l2-5h12l2 5v5"/><circle cx="8" cy="17" r="1.6"/><circle cx="16" cy="17" r="1.6"/>', folder: '<path d="M3 6h7l2 2h9v11H3z"/>',
};
const ico = (n, s = 20) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[n] || ""}</svg>`;

// ---------- tema ----------
const getTema = () => { try { return localStorage.getItem("giro_tema") || "escuro"; } catch { return "escuro"; } };
const setTema = (t) => { document.documentElement.dataset.tema = t; try { localStorage.setItem("giro_tema", t); } catch {} };
setTema(getTema());
const alternarTema = () => { setTema(getTema() === "escuro" ? "claro" : "escuro"); rotear(); };

// Chave de teste: entrar sem login (precisa também da chave no servidor). LIGADA durante os testes; desligar antes de divulgar.
const ACESSO_ABERTO = false;

// ---------- estado ----------
let user = null, papeis = [], escritorio = null, identidade = null;
const STATUS = [["recebido", "Recebido", "Documentos recebidos"], ["conferido", "Conferido", "Documentos conferidos"], ["vistoria", "Vistoria", "Vistoria"],
  ["protocolado", "Protocolo", "Protocolado"], ["concluido", "Concluído", "Transferência concluída"]];
const stRot = (s) => (STATUS.find((x) => x[0] === s) || [0, 0, "Enviado"])[2];
const stCor = (s) => ({ concluido: "b-ok", protocolado: "b-ok", vistoria: "b-warn", conferido: "b-ok", recebido: "b-gray" }[s] || "b-gray");

async function carregarPerfil() {
  let { data: { session } } = await sb.auth.getSession();
  // com o acesso aberto desligado, sessão anônima antiga (de testes) é encerrada: o portal pede login
  if (!ACESSO_ABERTO && session?.user?.is_anonymous) { await sb.auth.signOut(); session = null; }
  user = session?.user || null; papeis = []; escritorio = null;
  if (!user) return null;
  const { data } = await sb.from("papeis").select("papel");
  papeis = (data || []).map((r) => r.papel);
  if (papeis.includes("despachante")) { const { data: e } = await sb.from("escritorios").select("*").maybeSingle(); escritorio = e; }
  return user;
}
const nomeUsuario = () => escritorio?.nome || (user?.email || "").split("@")[0] || "Usuário";

function msg(el, texto, tipo = "err") { el.innerHTML = texto ? `<div class="msg ${tipo === "ok" ? "okm" : "err"}">${esc(texto)}</div>` : ""; }
function modal(html) {
  const d = document.createElement("dialog");
  d.style.cssText = "border:1px solid var(--stroke);border-radius:14px;background:var(--card);color:var(--txt);max-width:520px;width:92vw;padding:18px";
  d.innerHTML = html + '<div style="margin-top:14px;text-align:right"><button class="sec sm" id="mx">Fechar</button></div>';
  document.body.appendChild(d); d.showModal(); $("#mx", d).onclick = () => { d.close(); d.remove(); };
}

// ====================== páginas públicas (QR e link antigo) ======================
async function api(qs) {
  const r = await fetch(`${BASE}/functions/v1/web-publica?${qs}`, { headers: { apikey: KEY, Authorization: "Bearer " + KEY } });
  let j = null; try { j = await r.json(); } catch {} return j || { estado: "indisponivel" };
}
const pubShell = (sub, corpo, rodape = "") => { root.innerHTML = `<div class="cab-pub"><img src="logo.png" alt="VTG"><span>${esc(sub)}</span></div><div class="pub-main">${corpo}<p class="muted small" style="margin-top:14px">${esc(rodape)}</p></div>`; };
const ESTADOS = {
  autentico: ["b-ok", "Autêntico", "Documento emitido pelo VTG, com registro correspondente localizado."],
  substituido: ["b-warn", "Substituído", "Existe uma versão posterior deste documento. Peça a mais recente ao emissor."],
  cancelado: ["b-bad", "Cancelado", "Esta emissão foi invalidada pelo emissor."],
  nao_localizado: ["b-gray", "Não localizado", "Nenhum documento com este ID foi encontrado. Confira o código ou desconfie do documento."],
  indisponivel: ["b-gray", "Indisponível", "O sistema de validação está temporariamente inacessível. Tente de novo em instantes."],
};
async function pubLaudo(id) {
  pubShell("Verificação de laudo", '<div class="cartao muted">Verificando…</div>');
  const j = await api("laudo=" + encodeURIComponent(id));
  const [cls, titulo, texto] = ESTADOS[j.estado] || ESTADOS.indisponivel;
  let h = `<div class="cartao" style="margin-bottom:14px"><span class="badge-st ${cls}">${titulo}</span><h1 style="margin-top:12px">Laudo cautelar veicular</h1><p class="muted">${texto}</p></div>`;
  if (j.id) h += `<div class="cartao"><h2>Dados da emissão</h2>${kv([["ID do documento", j.id], ["Placa", j.placa], ["Veículo", j.veiculo], ["Emitido em", dt(j.emitidoEm)], ["Responsável pela emissão", j.emissor], ["Versão", j.versao], ["Substituído por", j.substituidoPor], ["Verificado em", dt(j.verificadoEm)]])}</div>`;
  pubShell("Verificação de laudo", h, "A validação comprova que o documento foi emitido pelo VTG e confere com o registro de emissão. Ela não atesta a ausência de defeitos ou restrições do veículo. Por privacidade, a placa é exibida parcialmente.");
}
const MSG_ENVIO = { expirado: "Este link expirou. Peça um novo link ao vendedor.", revogado: "Este link foi cancelado pelo vendedor.", nao_localizado: "Link não encontrado. Confira o endereço recebido.", indisponivel: "Sistema temporariamente indisponível. Tente novamente." };
const vPairs = (f) => { const v = f.veiculo || {}; return [["Placa", v.placa], ["Marca / modelo", [v.marca, v.modelo].filter(Boolean).join(" ")], ["Versão", v.versao], ["Ano", v.ano], ["Cor", v.cor], ["Combustível", v.combustivel], ["Câmbio", v.cambio], ["Quilometragem", v.km ? Number(v.km).toLocaleString("pt-BR") + " km" : ""], ["Chassi", v.chassi], ["Renavam", v.renavam], ["Motor", v.motor], ["Município / UF", v.municipio]]; };
const oPairs = (f) => { const o = f.proprietario || {}; return [["Nome", o.nome], ["CPF", o.cpf], ["Telefone", o.telefone], ["Cidade / UF", o.cidade]]; };
const cPairs = (f) => { const c = f.comprador || {}; return [["Nome", c.nome], ["CPF", c.cpf], ["Telefone", c.telefone]]; };
const nPairs = (f) => { const n = f.negocio || {}; return [["Valor", brl(n.valor)], ["Data", n.data ? dt(n.data) : ""], ["Forma de pagamento", n.pagamento], ["Despachante", n.despachante]]; };
const fichaCards = (f) => `<div class="grid2"><div class="cartao"><h2>Veículo</h2>${kv(vPairs(f))}</div><div><div class="cartao" style="margin-bottom:14px"><h2>Proprietário atual (vendedor)</h2>${kv(oPairs(f)) || '<p class="muted">Não informado.</p>'}</div><div class="cartao"><h2>Comprador</h2>${kv(cPairs(f)) || '<p class="muted">Ainda não informado.</p>'}</div></div></div><div class="cartao" style="margin-bottom:14px"><h2>Negócio</h2>${kv(nPairs(f)) || '<p class="muted">Ainda não informado.</p>'}</div>`;
const fichaTexto = (f) => { const L = []; const add = (t, p) => { L.push(t.toUpperCase()); p.forEach(([k, v]) => v && L.push(`${k}: ${v}`)); L.push(""); }; add("Veículo", vPairs(f)); add("Proprietário atual (vendedor)", oPairs(f)); add("Comprador", cPairs(f)); add("Negócio", nPairs(f)); return L.join("\n"); };
async function pubFicha(token) {
  pubShell("Ficha de transferência", '<div class="cartao muted">Carregando…</div>');
  const j = await api("envio=" + encodeURIComponent(token));
  if (j.estado !== "ok") { pubShell("Ficha de transferência", `<div class="cartao"><h1>Ficha indisponível</h1><p class="muted">${esc(MSG_ENVIO[j.estado] || MSG_ENVIO.indisponivel)}</p></div>`); return; }
  const f = j.ficha || {}, v = f.veiculo || {};
  const fotos = (j.fotos || []).map((u, i) => `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="Foto ${i + 1}" loading="lazy"></a>`).join("");
  pubShell("Ficha de transferência", `<div class="cartao" style="margin-bottom:14px"><h1>${esc([v.marca, v.modelo].filter(Boolean).join(" ") || "Veículo")} · ${esc(v.placa || "")}</h1>
    <p class="muted">Enviada por ${esc((f.emissor || {}).nome || "vendedor")}${(f.emissor || {}).telefone ? " · " + esc(f.emissor.telefone) : ""}. Link válido até ${dt(j.expiraEm)}.</p>
    <div class="acoes noprint" style="display:flex;gap:8px;margin-top:10px"><button id="pr">Imprimir / salvar em PDF</button><button class="sec" id="cp">Copiar dados</button><a class="btn sec" id="rcv" href="#/despachante/fila">Sou despachante: receber no meu painel</a></div></div>
    ${fichaCards(f)}${fotos ? `<div class="cartao"><h2>Fotos</h2><div class="fotos">${fotos}</div></div>` : ""}`,
    "Documento de uso restrito ao despachante contratado, para a finalidade de transferência do veículo. Contém dados pessoais (LGPD): não compartilhe nem guarde além do necessário. O link expira e pode ser cancelado pelo vendedor.");
  $("#pr").onclick = () => window.print();
  $("#rcv").onclick = () => { try { sessionStorage.setItem("giro_pacote", token); } catch {} history.replaceState(null, "", location.pathname); };
  $("#cp").onclick = async (e) => { try { await navigator.clipboard.writeText(fichaTexto(f)); e.target.textContent = "Copiado!"; } catch { e.target.textContent = "Não foi possível copiar"; } };
}

// ====================== entrada e login ======================
function landing() {
  root.innerHTML = `<div class="centro"><img class="logo" src="logo.png" alt="VTG">
    <div class="hero"><h1>Sua operação automotiva, em um só lugar.</h1><p>Consulte veículos, gerencie negócios e acompanhe transferências com uma plataforma feita para quem vive do mercado automotivo.</p></div>
    <div class="escolhas">
      <div class="escolha"><div class="ico">${ico("car", 32)}</div><h2>Sou vendedor</h2><p>Controle seu estoque, consulte placas, anuncie veículos, registre vendas e acompanhe seus resultados.</p><a class="btn" href="#/entrar/vendedor">Acessar como vendedor</a></div>
      <div class="escolha"><div class="ico">${ico("folder", 32)}</div><h2>Sou despachante</h2><p>Receba documentos, acompanhe transferências, gerencie pendências e organize seus clientes.</p><a class="btn" href="#/entrar/despachante">Acessar como despachante</a></div>
    </div>
    <div class="rodape-pub">Validar um laudo? Escaneie o QR Code do PDF com a câmera do celular.<br><button class="linkbtn" id="tm">Alternar tema claro/escuro</button></div></div>`;
  $("#tm").onclick = alternarTema;
}

function telaLogin(papel, modo = "entrar") {
  const nomePapel = papel === "despachante" ? "despachante" : "vendedor";
  const cad = modo === "cadastrar";
  root.innerHTML = `<div class="centro"><img class="logo" src="logo.png" alt="VTG">
    <div class="caixa"><h1>${cad ? (papel === "despachante" ? "Cadastrar escritório" : "Criar conta") : "Acesso do " + nomePapel}</h1>
    <p class="muted small">${cad ? "Informe seus dados para criar o acesso." : "Entre com seu e-mail e senha."}</p>
    <form id="f">
      ${cad ? `<label>${papel === "despachante" ? "Nome do escritório" : "Seu nome"}</label><input name="nome" required maxlength="80" autocomplete="organization">` : ""}
      <label>E-mail</label><input name="email" type="email" required autocomplete="email">
      <label>Senha</label><input name="senha" type="password" required minlength="8" autocomplete="${cad ? "new-password" : "current-password"}" placeholder="${cad ? "Mínimo de 8 caracteres" : ""}">
      <div style="margin-top:16px;display:grid;gap:8px"><button type="submit" id="ok">${cad ? "Cadastrar" : "Entrar"}</button></div>
      <div id="aviso"></div>
    </form>
    <div class="linha-links">${cad ? '<button class="linkbtn" id="alt">Já tenho conta</button>' : `<button class="linkbtn" id="esq">Esqueci minha senha</button><button class="linkbtn" id="alt">${papel === "despachante" ? "Cadastrar escritório" : "Criar conta"}</button>`}
      <a href="#/">Voltar</a></div></div></div>`;
  const aviso = $("#aviso");
  $("#alt").onclick = () => telaLogin(papel, cad ? "entrar" : "cadastrar");
  if ($("#esq")) $("#esq").onclick = async () => {
    const email = $("#f").email.value.trim(); if (!email) return msg(aviso, "Digite seu e-mail acima e toque de novo.");
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    msg(aviso, error ? "Não foi possível enviar agora. Tente de novo em instantes." : "Se o e-mail existir, enviamos um link para redefinir a senha.", error ? "err" : "ok");
  };
  $("#f").onsubmit = async (ev) => {
    ev.preventDefault(); const f = ev.target; const btn = $("#ok"); btn.disabled = true; msg(aviso, "");
    const email = f.email.value.trim(), senha = f.senha.value;
    try {
      if (cad) {
        const { data, error } = await sb.auth.signUp({ email, password: senha, options: { data: { papel, escritorio: f.nome.value.trim() }, emailRedirectTo: location.origin + location.pathname } });
        if (error) throw error;
        if (!data.session) { msg(aviso, "Enviamos um e-mail de confirmação. Abra o link para ativar a conta e depois entre.", "ok"); btn.disabled = false; return; }
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password: senha });
        if (error) throw error;
      }
      await entrarNoPortal(papel);
    } catch (e) {
      const m = String(e?.message || "");
      msg(aviso, /Invalid login/i.test(m) ? "E-mail ou senha incorretos." : /already registered/i.test(m) ? "Este e-mail já tem cadastro. Use Entrar." : /confirm/i.test(m) ? "Confirme o e-mail antes de entrar." : /rate|limit/i.test(m) ? "Muitas tentativas. Aguarde alguns minutos." : "Não foi possível concluir. Confira os dados e tente de novo.");
      btn.disabled = false;
    }
  };
}

async function acessoDireto(papel) {
  root.innerHTML = '<div class="centro"><p class="muted">Entrando…</p></div>';
  await carregarPerfil();
  if (!user) {
    const { error } = await sb.auth.signInAnonymously();
    if (error) return telaLogin(papel);
    await carregarPerfil();
  }
  if (!user) return telaLogin(papel);
  if (!papeis.includes(papel)) {
    const { error } = await sb.from("papeis").insert({ papel });
    if (error) return telaLogin(papel);
    if (papel === "despachante") await sb.from("escritorios").upsert({ nome: "Despachante Bahia" });
  }
  if (papel === "despachante" && (!escritorio || escritorio.nome === "Meu escritório")) {
    await sb.from("escritorios").upsert({ nome: "Despachante Bahia" }); await carregarPerfil();
  }
  await entrarNoPortal(papel);
}

async function entrarNoPortal(papelPedido) {
  await carregarPerfil();
  if (!user) return (location.hash = "#/");
  if (papeis.includes(papelPedido)) return (location.hash = papelPedido === "despachante" ? "#/despachante/painel" : "#/vendedor");
  // conta sem este perfil: oferece ativar (o servidor só reconhece o perfil que a conta realmente tem)
  root.innerHTML = `<div class="centro"><img class="logo" src="logo.png" alt="VTG"><div class="caixa"><h1>Perfil não ativo</h1>
    <p class="muted">Esta conta ainda não tem o perfil de ${papelPedido}. Deseja ativá-lo agora?</p>
    ${papelPedido === "despachante" ? '<label>Nome do escritório</label><input id="nm" maxlength="80">' : ""}
    <div style="margin-top:14px;display:grid;gap:8px"><button id="at">Ativar perfil de ${papelPedido}</button><button class="sec" id="sa">Sair</button></div><div id="aviso"></div></div></div>`;
  $("#sa").onclick = sair;
  $("#at").onclick = async () => {
    const { error } = await sb.from("papeis").insert({ papel: papelPedido });
    if (error) return msg($("#aviso"), "Não foi possível ativar o perfil agora.");
    if (papelPedido === "despachante") await sb.from("escritorios").upsert({ nome: ($("#nm").value || "").trim() || "Meu escritório" });
    await entrarNoPortal(papelPedido);
  };
}
async function sair() { await sb.auth.signOut(); user = null; papeis = []; escritorio = null; location.hash = "#/"; rotear(); }

// ====================== estrutura do portal ======================
function portal({ perfil, nav, ativo, titulo, sub, corpo }) {
  const nome = nomeUsuario(), ini = (nome[0] || "U").toUpperCase();
  const link = ([id, rot, ic, soon, badge]) => `<a href="#/${perfil}/${id}" class="${ativo === id ? "ativo" : ""} ${soon ? "soon" : ""}">${ico(ic)}<span>${rot}</span>${badge ? `<span class="badge">${badge}</span>` : ""}</a>`;
  const outro = papeis.length > 1 ? `<a href="#/${perfil === "despachante" ? "vendedor" : "despachante/painel"}">${ico("refresh")}<span>Alternar para ${perfil === "despachante" ? "vendedor" : "despachante"}</span></a>` : "";
  root.innerHTML = `<div class="shell"><aside class="side"><img class="logo" src="logo.png" alt="VTG"><div class="perfil">${ico("user", 18)} ${perfil === "despachante" ? "Despachante" : "Vendedor"}</div>
    <nav class="nav">${nav.map(link).join("")}${outro}</nav></aside>
    <div class="main"><div class="topo"><div class="tit"><h1>${esc(titulo)}</h1><p>${esc(sub || "")}</p></div>
      <div class="tools"><button class="icobtn" id="tm" title="Alternar tema">${getTema() === "escuro" ? "☀" : "☾"}</button><span class="usuario"><span class="avatar">${esc(ini)}</span><span class="nome">Olá, ${esc(nome)}</span></span><button class="sec sm" id="sair">Sair</button></div></div>
      <div class="conteudo">${corpo}</div></div></div>
    <nav class="tabbar">${nav.filter((n) => ["painel", "fila", "solicitacoes", "clientes", "perfil", "inicio"].includes(n[0])).map(([id, rot, ic]) => `<a href="#/${perfil}/${id}" class="${ativo === id ? "ativo" : ""}"><span class="i">${ico(ic, 20)}</span>${rot.split(" ")[0]}</a>`).join("")}</nav>`;
  $("#tm").onclick = alternarTema; $("#sair").onclick = sair;
}

// ====================== portal do vendedor (próxima etapa) ======================
function vendedor() {
  portal({ perfil: "vendedor", ativo: "inicio", titulo: "Portal do vendedor", sub: "Em construção",
    nav: [["inicio", "Início", "home"]],
    corpo: `<div class="cartao"><h2>Em breve</h2><p class="muted">O portal do vendedor (consulta de placas, estoque, anúncios, financeiro e vendas) está na próxima etapa.<br>Por enquanto, use o aplicativo VTG no iPhone. Os pacotes enviados ao despachante já podem ser recebidos pelo portal do despachante.</p></div>` });
}

// ====================== portal do despachante ======================
const NAV_D = [["painel", "Painel", "home"], ["fila", "Fila de pacotes", "box"], ["andamento", "Em andamento", "refresh"], ["pendencias", "Pendências", "alert"],
  ["concluidas", "Transferências concluídas", "check"], ["solicitacoes", "Solicitações", "bell"], ["clientes", "Clientes", "users"], ["cobrancas", "Cobranças", "card", true],
  ["documentos", "Documentos", "file", true], ["relatorios", "Relatórios", "chart", true], ["perfil", "Perfil e configurações", "user"]];
let pacotes = [], fotoUrl = {}, vincs = [];

// Vínculos com vendedores (o vendedor pede pelo código; o despachante aprova aqui). Tudo é decidido no banco.
async function carregarVinculos() {
  const { data, error } = await sb.rpc("meus_vinculos");
  vincs = error ? [] : (data || []).filter((v) => v.minha_funcao === "despachante");
  return !error;
}
const pendentesVinc = () => vincs.filter((v) => v.status === "pendente");
const ativosVinc = () => vincs.filter((v) => v.status === "ativo");
const erroVinc = (e) => { const m = (e && e.message) || ""; return /nao_encontrado/.test(m) ? "Este pedido já foi tratado ou cancelado." : /sem_permissao/.test(m) ? "Esta conta não tem perfil de despachante." : "Não foi possível agora. Tente de novo."; };

// Cartão com o código único do despachante (é o que o vendedor digita no app).
function cartaoCodigo() {
  const c = escritorio?.codigo || "";
  return `<div class="cartao" style="margin-bottom:16px"><div class="cab"><h2>Seu código de despachante</h2></div>
    <p class="muted small" style="margin-top:0">Passe este código ao vendedor. Ele digita no app do VTG, você aprova o pedido em “Solicitações” e abre um canal exclusivo entre vocês: pacotes direto no seu painel e chat.</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><code id="cod" style="font-size:26px;font-weight:800;letter-spacing:3px;padding:8px 14px;border:1px dashed var(--stroke);border-radius:10px;user-select:all">${esc(c || "—")}</code>
      <button class="sec sm" id="ccod">Copiar</button><button class="sec sm" id="rcod">Gerar novo código</button></div>
    <p class="muted small" style="margin-bottom:0">Se o código vazar, gere outro: o antigo deixa de funcionar na hora e os vínculos já aprovados continuam.</p><div id="avcod"></div></div>`;
}
function ligarCodigo() {
  const c = $("#ccod"); if (!c) return;
  c.onclick = async () => { try { await navigator.clipboard.writeText(escritorio?.codigo || ""); c.textContent = "Copiado!"; } catch { c.textContent = "Selecione e copie"; } };
  $("#rcod").onclick = async () => {
    if (!confirm("Gerar um novo código? O código atual deixa de funcionar. Vínculos já aprovados não são afetados.")) return;
    const { data, error } = await sb.rpc("regenerar_meu_codigo");
    if (error || !data) return msg($("#avcod"), "Não foi possível gerar o código agora.");
    await carregarPerfil(); rotear();
  };
}

async function carregarPacotes() {
  try { await sb.rpc("receber_do_escritorio"); } catch {}
  const { data, error } = await sb.from("envios_despachante")
    .select("token, ficha, fotos, criado_em, expira_em, status, recebido_em, prazo, concluido_em, historico, pendencias, docs_despachante")
    .eq("despachante_id", user.id).order("recebido_em", { ascending: false });
  pacotes = error ? [] : data || [];
  const paths = pacotes.map((p) => (p.fotos || [])[0]).filter((x) => x && !fotoUrl[x]);
  if (paths.length) { const { data: u } = await sb.storage.from("perfil").createSignedUrls(paths, 3600); (u || []).forEach((x) => { if (x.signedUrl) fotoUrl[x.path] = x.signedUrl; }); }
  return !error;
}
const abertas = (p) => (p.pendencias || []).filter((x) => x.aberta);
const titPacote = (p) => [p.ficha?.veiculo?.marca, p.ficha?.veiculo?.modelo].filter(Boolean).join(" ") || "Veículo";
const mesmoDia = (iso) => iso && new Date(iso).toDateString() === new Date().toDateString();

function etapas(status) {
  const i = STATUS.findIndex((s) => s[0] === status);
  return `<div class="etapas">${STATUS.map((s, k) => `<div class="etapa ${k < i || status === "concluido" ? "feito" : k === i ? "atual" : ""}"><span class="c">${k < i || status === "concluido" ? "✓" : ""}</span>${s[1]}</div>`).join("")}</div>`;
}
function cartaoPacote(p) {
  const v = p.ficha?.veiculo || {}, c = p.ficha?.comprador || {}, f = (p.fotos || [])[0];
  const pend = abertas(p).length;
  return `<div class="pacote"><div class="corpo"><div class="foto">${f && fotoUrl[f] ? `<img src="${esc(fotoUrl[f])}" alt="">` : "Sem foto"}</div>
    <div class="info"><b>${esc(titPacote(p))}</b><div>${esc(v.placa || "")}</div><div class="muted">Vendedor: ${esc(p.ficha?.emissor?.nome || "—")}</div><div class="muted">Comprador: ${esc(c.nome || "—")}</div>
    <div style="margin-top:6px"><span class="badge-st ${stCor(p.status)}" style="font-size:12px;padding:3px 10px">${stRot(p.status)}</span></div>
    <div class="muted" style="margin-top:4px">Prazo: ${p.prazo ? dia(p.prazo) : "não definido"}</div></div></div>
    <div class="acoes"><a class="btn sec sm" href="#/despachante/pacote/${p.token}">Abrir pacote</a><a class="btn sec sm" href="#/despachante/pacote/${p.token}">Pendências${pend ? " (" + pend + ")" : ""}</a></div></div>`;
}

// ---------- identificação do responsável (nome completo + CPF + aceite do termo), obrigatória no 1º acesso ----------
// O servidor também bloqueia (servidor/26_identidade_despachante.sql): esta tela só deixa o caminho claro. Depois de enviada, só o VTG corrige.
const cpfDigitos = (v) => String(v || "").replace(/\D/g, "").slice(0, 11);
const cpfFmt = (v) => { const d = cpfDigitos(v); let s = d.slice(0, 3); if (d.length > 3) s += "." + d.slice(3, 6); if (d.length > 6) s += "." + d.slice(6, 9); if (d.length > 9) s += "-" + d.slice(9, 11); return s; };
const cpfOk = (v) => {
  const d = cpfDigitos(v);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dv = (n) => { let s = 0; for (let i = 0; i < n; i++) s += +d[i] * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  return dv(9) === +d[9] && dv(10) === +d[10];
};
const ERROS_IDENT = {
  cpf_invalido: "CPF inválido. Confira os números.",
  nome_invalido: "Informe o nome completo (nome e sobrenome, só letras).",
  aceite_obrigatorio: "Para continuar é preciso aceitar o termo.",
  cpf_indisponivel: "Não foi possível usar este CPF. Fale com o administrador do VTG.",
  sem_termo: "Termo indisponível no momento. Tente novamente mais tarde.",
};
function telaIdentificacao(info) {
  const t = (info && info.termo) || {};
  const r = { nome: "", cpf: "" };
  const caixa = (corpo) => { root.innerHTML = `<div class="centro"><img class="logo" src="logo.png" alt="VTG"><div class="caixa" style="width:min(560px,100%)">${corpo}</div></div>`; };
  const formulario = () => {
    caixa(`<h1>Identificação do responsável</h1>
      <p class="muted">Para o controle e a responsabilidade pelo uso desta conta, informe o <b>nome completo</b> e o <b>CPF</b> da pessoa responsável. Depois de enviados, só o VTG pode corrigir.</p>
      <form id="f" autocomplete="off"><label>Nome completo</label><input name="nome" required maxlength="120" autocomplete="name" value="${esc(r.nome)}">
      <label>CPF</label><input name="cpf" required inputmode="numeric" maxlength="14" autocomplete="off" placeholder="000.000.000-00" value="${esc(r.cpf)}">
      <label>${esc(t.titulo || "Termo de responsabilidade")}${t.versao ? ` (versão ${esc(t.versao)})` : ""}</label>
      <div style="max-height:220px;overflow:auto;white-space:pre-wrap;font-size:13px;line-height:1.45;border:1px solid var(--stroke);border-radius:10px;padding:10px 12px;background:var(--card2)" tabindex="0">${esc(t.texto || "")}</div>
      <label style="display:flex;gap:8px;align-items:flex-start;color:var(--txt);margin-top:12px"><input type="checkbox" name="ok" style="width:auto;margin-top:3px"><span>Li e aceito o termo acima e declaro que os dados informados são verdadeiros.</span></label>
      <div style="margin-top:14px;display:grid;gap:8px"><button type="submit">Continuar</button><button type="button" class="sec" id="sa">Sair</button></div><div id="aviso"></div></form>`);
    const f = $("#f");
    f.cpf.oninput = () => { f.cpf.value = cpfFmt(f.cpf.value); };
    $("#sa").onclick = sair;
    f.onsubmit = (ev) => {
      ev.preventDefault();
      r.nome = f.nome.value.replace(/\s+/g, " ").trim(); r.cpf = cpfFmt(f.cpf.value);
      if (r.nome.length < 5 || !/\S+\s+\S+/.test(r.nome)) return msg($("#aviso"), ERROS_IDENT.nome_invalido);
      if (!cpfOk(r.cpf)) return msg($("#aviso"), ERROS_IDENT.cpf_invalido);
      if (!f.ok.checked) return msg($("#aviso"), ERROS_IDENT.aceite_obrigatorio);
      revisar();
    };
  };
  const revisar = () => {
    caixa(`<h1>Confira seus dados</h1><p class="muted">Depois de confirmar não será possível alterar por aqui. Só o VTG corrige.</p>
      <p><span class="muted">Nome completo</span><br><b>${esc(r.nome)}</b></p><p><span class="muted">CPF</span><br><b>${esc(r.cpf)}</b></p>
      <div style="margin-top:14px;display:grid;gap:8px"><button id="cf">Confirmar e continuar</button><button class="sec" id="vl">Voltar e corrigir</button></div><div id="aviso"></div>`);
    $("#vl").onclick = formulario;
    $("#cf").onclick = async (ev) => {
      const b = ev.currentTarget; b.disabled = true; msg($("#aviso"), "");
      const { error } = await sb.rpc("despachante_identificar", { p_nome: r.nome, p_cpf: r.cpf, p_aceite: true });
      if (error) {
        const m = String(error.message || "");
        if (m.includes("ja_identificado")) return rotear();
        b.disabled = false;
        const achou = Object.keys(ERROS_IDENT).find((k) => m.includes(k));
        return msg($("#aviso"), achou ? ERROS_IDENT[achou] : "Não foi possível salvar agora. Tente novamente.");
      }
      identidade = null; rotear();
    };
  };
  formulario();
}

async function despachante(sub, arg) {
  if (!papeis.includes("despachante")) return entrarNoPortal("despachante");
  // sem identificação (nome + CPF + termo) o painel não abre; o servidor também recusa receber pacotes e aceitar vínculos
  const { data: ident, error: eIdent } = await sb.rpc("despachante_identificacao");
  if (eIdent) {
    root.innerHTML = `<div class="centro"><img class="logo" src="logo.png" alt="VTG"><div class="caixa"><h1>Não foi possível continuar</h1><p class="muted">Não conseguimos verificar a identificação da sua conta agora. Tente novamente.</p>
      <div style="margin-top:14px;display:grid;gap:8px"><button id="tn">Tentar novamente</button><button class="sec" id="sa">Sair</button></div></div></div>`;
    $("#tn").onclick = rotear; $("#sa").onclick = sair; return;
  }
  if (!ident?.identificado) return telaIdentificacao(ident);
  identidade = ident;
  await Promise.all([carregarPacotes(), carregarVinculos()]);
  const emAnd = pacotes.filter((p) => p.status !== "concluido"), conc = pacotes.filter((p) => p.status === "concluido");
  const pendAll = pacotes.flatMap((p) => abertas(p).map((x) => ({ ...x, p })));
  const nav = NAV_D.map((n) => { const m = [...n]; if (n[0] === "fila") m[4] = pacotes.length || ""; if (n[0] === "pendencias") m[4] = pendAll.length || ""; if (n[0] === "solicitacoes") m[4] = pendentesVinc().length || ""; return m; });
  const P = (o) => portal({ perfil: "despachante", nav, ...o });
  if (sub === "painel") {
    const hoje = pacotes.filter((p) => mesmoDia(p.recebido_em)), hojeOk = hoje.filter((p) => p.status === "concluido").length;
    const mes = conc.filter((p) => p.concluido_em && new Date(p.concluido_em).getMonth() === new Date().getMonth() && new Date(p.concluido_em).getFullYear() === new Date().getFullYear());
    const urg = pendAll.filter((x) => x.urgente).length, aguard = pacotes.filter((p) => p.status === "recebido").length;
    pendAll.sort((a, b) => new Date(b.em) - new Date(a.em));
    P({ ativo: "painel", titulo: "Painel do despachante", sub: "Acompanhe transferências, pacotes e pendências.", corpo: `
      ${pendentesVinc().length ? `<div class="banner" style="border-color:var(--warn)"><span class="ico">${ico("bell", 34)}</span><div class="t"><b>${pendentesVinc().length} solicitação(ões) de vínculo</b><span class="muted">Vendedores pedindo para trabalhar com você.</span></div><a class="btn" href="#/despachante/solicitacoes">Analisar</a></div>` : ""}
      ${cartaoCodigo()}
      <div class="banner"><span class="ico">${ico("box", 34)}</span><div class="t"><b>Fila de pacotes</b><span class="muted">Pacotes recebidos e documentação pendente.</span></div><a class="btn" href="#/despachante/fila">Ver fila completa</a></div>
      <div class="kpis">
        <div class="kpi"><div class="l">Pacotes hoje</div><div class="v">${hoje.length}</div><div class="s ok">${hojeOk} completos</div></div>
        <div class="kpi"><div class="l">Em andamento</div><div class="v">${emAnd.length}</div><div class="s">${aguard} aguardando conferência</div></div>
        <div class="kpi"><div class="l">Pendências</div><div class="v">${pendAll.length}</div><div class="s ${urg ? "bad" : ""}">${urg} urgentes</div></div>
        <div class="kpi"><div class="l">Concluídas no mês</div><div class="v">${mes.length}</div><div class="s">${conc.length} no total</div></div></div>
      <div class="cards3">
        <div class="cartao"><div class="cab"><h2>Pendências recentes</h2><a href="#/despachante/pendencias">Ver todas →</a></div>${pendAll.slice(0, 4).map((x) => `<a class="item" style="color:inherit;text-decoration:none" href="#/despachante/pacote/${x.p.token}"><span class="dot ${x.urgente ? "r" : "a"}"></span><b>${esc(titPacote(x.p))}</b><span class="muted" style="flex:1">${esc(x.texto)}</span><span class="muted small">${dt(x.em, { timeStyle: "short" })}</span></a>`).join("") || '<p class="muted">Nenhuma pendência aberta.</p>'}</div>
        <div class="cartao"><div class="cab"><h2>Nova cobrança</h2></div><p class="muted">Gerar cobrança de serviço e taxas.</p><button class="sec" disabled>Em breve</button></div>
        <div class="cartao"><div class="cab"><h2>Checklist</h2></div><p class="muted">Conferir documentos e etapas da transferência.</p><button class="sec" id="ck">Abrir checklist</button></div></div>
      <div class="cartao"><div class="cab"><h2>Pacotes em andamento <span class="pill">${emAnd.length} processos</span></h2><a href="#/despachante/andamento">Ver todos →</a></div>
        <div class="pacotes">${emAnd.slice(0, 3).map(cartaoPacote).join("") || '<p class="muted">Nenhum pacote em andamento. Em “Fila de pacotes”, cole o link recebido do vendedor.</p>'}</div></div>
      <div class="cartao" style="margin-top:16px"><div style="display:flex;align-items:center;gap:20px;flex-wrap:wrap"><h2 style="margin:0">Etapas da transferência</h2>${etapas("conferido")}</div></div>` });
    ligarCodigo();
    $("#ck").onclick = () => modal(`<h2>Checklist da transferência</h2><ul style="line-height:1.9;padding-left:18px"><li>CNH do vendedor e do comprador</li><li>Comprovante de endereço do comprador</li><li>CRV / ATPV-e assinado</li><li>Dados do veículo conferidos (placa, chassi, Renavam)</li><li>Débitos e multas verificados</li><li>Vistoria, quando exigida</li><li>Taxas e comprovantes de pagamento</li><li>Protocolo registrado</li></ul>`);
    return;
  }
  if (sub === "fila" || sub === "andamento" || sub === "concluidas") {
    const lista = sub === "fila" ? pacotes : sub === "andamento" ? emAnd : conc;
    const tit = { fila: "Fila de pacotes", andamento: "Em andamento", concluidas: "Transferências concluídas" }[sub];
    P({ ativo: sub, titulo: tit, sub: `${lista.length} pacote(s)`, corpo: `
      ${sub === "fila" ? `<div class="cartao" style="margin-bottom:16px"><h2>Receber pacote</h2><p class="muted small">Cole o link ou o código enviado pelo vendedor.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><input id="lk" style="flex:1;min-width:220px" placeholder="https://…?d=… ou código"><button id="rc">Receber</button></div><div id="aviso"></div></div>` : ""}
      <div class="pacotes">${lista.map(cartaoPacote).join("") || '<div class="cartao muted">Nada por aqui ainda.</div>'}</div>` });
    if (sub === "fila") { $("#rc").onclick = () => receber($("#lk").value); try { const t = sessionStorage.getItem("giro_pacote"); if (t) { $("#lk").value = t; sessionStorage.removeItem("giro_pacote"); } } catch {} }
    return;
  }
  if (sub === "pendencias") {
    pendAll.sort((a, b) => new Date(b.em) - new Date(a.em));
    P({ ativo: "pendencias", titulo: "Pendências", sub: `${pendAll.length} em aberto`, corpo: `<div class="cartao">${pendAll.map((x) => `<a class="item" style="color:inherit;text-decoration:none" href="#/despachante/pacote/${x.p.token}"><span class="dot ${x.urgente ? "r" : "a"}"></span><b>${esc(titPacote(x.p))}</b><span class="muted">${esc(x.p.ficha?.veiculo?.placa || "")}</span><span style="flex:1">${esc(x.texto)}</span><span class="muted small">${dt(x.em)}</span></a>`).join("") || '<p class="muted">Nenhuma pendência aberta.</p>'}</div>` });
    return;
  }
  if (sub === "solicitacoes") return paginaSolicitacoes(P);
  if (sub === "clientes") return paginaClientes(P);
  if (sub === "chat") return paginaChat(arg, P);
  if (sub === "pacote") return paginaPacote(arg, P);
  if (sub === "perfil") return paginaPerfil(P);
  const t = (NAV_D.find((n) => n[0] === sub) || [0, "Em breve"])[1];
  P({ ativo: sub, titulo: t, sub: "Em breve", corpo: '<div class="cartao"><h2>Em breve</h2><p class="muted">Esta área entra nas próximas etapas.</p></div>' });
}

async function receber(texto) {
  const aviso = $("#aviso"); const m = String(texto || "").match(/[0-9a-f]{32}/i);
  if (!m) return msg(aviso, "Não encontrei o código do pacote. Cole o link completo recebido.");
  const { error } = await sb.rpc("receber_pacote", { p_token: m[0] });
  if (error) {
    const e = error.message || "";
    return msg(aviso, /expirado/.test(e) ? "O link expirou. Peça um novo ao vendedor." : /revogado/.test(e) ? "O vendedor cancelou este link." : /ja_recebido/.test(e) ? "Este pacote já foi recebido por outro despachante." : /nao_encontrado/.test(e) ? "Pacote não encontrado." : /sem_permissao/.test(e) ? "Esta conta não tem perfil de despachante." : "Não foi possível receber agora.");
  }
  location.hash = "#/despachante/pacote/" + m[0].toLowerCase(); rotear();
}

async function paginaPacote(token, P) {
  const p = pacotes.find((x) => x.token === token);
  if (!p) return P({ ativo: "fila", titulo: "Pacote", sub: "", corpo: '<div class="cartao"><h2>Pacote não encontrado</h2><p class="muted">Ele pode ter sido cancelado pelo vendedor.</p><a class="btn" href="#/despachante/fila">Voltar à fila</a></div>' });
  let fotos = [], docs = [];
  if ((p.fotos || []).length) {
    const { data } = await sb.storage.from("perfil").createSignedUrls(p.fotos, 3600);
    const url = {}; (data || []).forEach((x) => { if (x.signedUrl) url[x.path] = x.signedUrl; });
    fotos = p.fotos.filter((c) => !c.includes("/docs/")).map((c) => url[c]).filter(Boolean);
    docs = ((p.ficha || {}).documentos || []).map((d) => ({ nome: d.nome, tipo: d.tipo, url: url[d.arquivo] })).filter((d) => d.url);
  }
  const meusDocs = p.docs_despachante || [], urlMeus = {};
  if (meusDocs.length) { const { data } = await sb.storage.from("perfil").createSignedUrls(meusDocs.map((d) => d.arquivo), 3600); (data || []).forEach((x) => { if (x.signedUrl) urlMeus[x.path] = x.signedUrl; }); }
  const f = p.ficha || {}, pend = p.pendencias || [], idx = STATUS.findIndex((s) => s[0] === p.status), prox = STATUS[idx + 1];
  P({ ativo: "fila", titulo: `${titPacote(p)} · ${f.veiculo?.placa || ""}`, sub: `Recebido em ${dt(p.recebido_em)} · vendedor ${f.emissor?.nome || "—"}`, corpo: `
    <div class="cartao" style="margin-bottom:14px"><div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap"><span class="badge-st ${stCor(p.status)}">${stRot(p.status)}</span>${etapas(p.status)}</div>
      <div class="acoes" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px;align-items:end">
        <div style="flex:1;min-width:200px"><label style="margin-top:0">Observação (opcional)</label><input id="nota" maxlength="200" placeholder="Ex.: documentos conferidos"></div>
        ${prox ? `<button id="av">Avançar para: ${prox[2]}</button>` : ""}
        <div><label style="margin-top:0">Prazo</label><input id="prazo" type="date" value="${p.prazo || ""}"></div><button class="sec" id="spz">Salvar prazo</button>
        <button class="sec noprint" id="pr">Imprimir</button><button class="sec noprint" id="cp">Copiar dados</button></div><div id="aviso"></div></div>
    <div class="cartao" style="margin-bottom:14px"><div class="cab"><h2>Pendências (${abertas(p).length} em aberto)</h2></div>
      ${pend.map((x) => `<div class="item"><span class="dot ${x.aberta ? (x.urgente ? "r" : "a") : "g"}"></span><span style="flex:1;${x.aberta ? "" : "text-decoration:line-through;opacity:.6"}">${esc(x.texto)}</span><span class="muted small">${dt(x.em)}</span>${x.aberta ? `<button class="ok sm" data-res="${esc(x.id)}">Resolver</button>` : ""}</div>`).join("") || '<p class="muted">Nenhuma pendência.</p>'}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><input id="pt" style="flex:1;min-width:200px" maxlength="300" placeholder="Nova pendência (ex.: comprador sem comprovante de endereço)"><label style="display:flex;align-items:center;gap:6px;margin:0"><input type="checkbox" id="pu" style="width:auto"> urgente</label><button id="pa">Adicionar</button></div></div>
    <div class="cartao" style="margin-bottom:14px"><div class="cab"><h2>Documentos do despachante</h2></div>
      <p class="muted small" style="margin-top:0">Anexe aqui o que o vendedor precisa receber, como o CRLV novo. Ele baixa pelo app do VTG.</p>
      ${meusDocs.map((d) => `<div class="item"><span class="dot g"></span><span style="flex:1">${esc(d.nome)} <span class="muted small">${esc((d.tipo || "").toUpperCase())} · ${dt(d.em)}</span></span>${urlMeus[d.arquivo] ? `<a class="btn sec sm" href="${esc(urlMeus[d.arquivo])}" target="_blank" rel="noopener">Abrir</a>` : ""}<button class="sec sm" data-rdoc="${esc(d.id)}">Remover</button></div>`).join("") || '<p class="muted">Nenhum documento anexado.</p>'}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;align-items:end">
        <div><label style="margin-top:0">Tipo</label><select id="dt"><option>CRLV</option><option>CRV / ATPV-e</option><option>Comprovante de pagamento</option><option>Vistoria</option><option>Protocolo</option><option>Outro</option></select></div>
        <div style="flex:1;min-width:200px"><label style="margin-top:0">Arquivo (PDF, JPG ou PNG, até 10 MB)</label><input id="df" type="file" accept="application/pdf,image/jpeg,image/png"></div>
        <button id="da">Anexar</button></div></div>
    ${fichaCards(f)}
    ${(f.documentos || []).length ? `<div class="cartao" style="margin-bottom:14px"><h2>Documentos do comprador</h2>${(f.documentos || []).map((d) => { const x = docs.find((y) => y.nome === d.nome); return `<div class="item"><span class="dot ${x ? "g" : "a"}"></span><span style="flex:1">${esc(d.nome)}</span>${x ? `<a class="btn sec sm" href="${esc(x.url)}" target="_blank" rel="noopener">Abrir ${esc((d.tipo || "").toUpperCase())}</a>` : '<span class="muted small">arquivo indisponível</span>'}</div>`; }).join("")}</div>` : ""}
    ${fotos.length ? `<div class="cartao" style="margin-bottom:14px"><h2>Fotos</h2><div class="fotos">${fotos.map((u, i) => `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="Foto ${i + 1}" loading="lazy"></a>`).join("")}</div></div>` : ""}
    <div class="cartao"><h2>Histórico</h2>${[...(p.historico || [])].reverse().map((h) => `<div class="item"><span class="dot g"></span><b>${esc(stRot(h.status))}</b><span style="flex:1" class="muted">${esc(h.nota || "")}</span><span class="muted small">${dt(h.em)} · ${esc(h.por || "")}</span></div>`).join("") || '<p class="muted">Sem registros.</p>'}</div>` });
  const rec = async (fn, args) => { const { error } = await sb.rpc(fn, { p_token: token, ...args }); if (error) return msg($("#aviso"), "Não foi possível salvar agora."); rotear(); };
  if ($("#av")) $("#av").onclick = () => rec("atualizar_pacote", { p_status: prox[0], p_nota: $("#nota").value || null });
  $("#spz").onclick = () => $("#prazo").value ? rec("atualizar_pacote", { p_prazo: $("#prazo").value }) : msg($("#aviso"), "Escolha uma data.");
  $("#pa").onclick = () => $("#pt").value.trim() ? rec("adicionar_pendencia", { p_texto: $("#pt").value, p_urgente: $("#pu").checked }) : msg($("#aviso"), "Descreva a pendência.");
  $("#da").onclick = async () => {
    const arq = $("#df").files[0];
    if (!arq) return msg($("#aviso"), "Escolha o arquivo.");
    const ext = (arq.name.split(".").pop() || "").toLowerCase();
    if (!["pdf", "jpg", "jpeg", "png"].includes(ext)) return msg($("#aviso"), "Use PDF, JPG ou PNG.");
    if (arq.size > 10 * 1024 * 1024) return msg($("#aviso"), "O arquivo passa de 10 MB.");
    const caminho = `${user.id}/despachante/${token}/${Date.now()}.${ext}`;
    const { error: eu } = await sb.storage.from("perfil").upload(caminho, arq, { contentType: arq.type || (ext === "pdf" ? "application/pdf" : "image/jpeg") });
    if (eu) return msg($("#aviso"), "Não foi possível enviar o arquivo agora.");
    const { error } = await sb.rpc("adicionar_documento_pacote", { p_token: token, p_nome: $("#dt").value, p_arquivo: caminho, p_tipo: ext });
    if (error) { await sb.storage.from("perfil").remove([caminho]); return msg($("#aviso"), "Não foi possível registrar o documento."); }
    rotear();
  };
  document.querySelectorAll("[data-rdoc]").forEach((b) => (b.onclick = () => rec("remover_documento_pacote", { p_id: b.dataset.rdoc })));
  document.querySelectorAll("[data-res]").forEach((b) => (b.onclick = () => rec("resolver_pendencia", { p_id: b.dataset.res })));
  $("#pr").onclick = () => window.print();
  $("#cp").onclick = async (e) => { try { await navigator.clipboard.writeText(fichaTexto(f)); e.target.textContent = "Copiado!"; } catch { e.target.textContent = "Não foi possível copiar"; } };
}

function paginaPerfil(P) {
  const e = escritorio || {};
  const resp = identidade ? `<div class="cartao" style="max-width:520px;margin-bottom:16px"><h2>Responsável pela conta</h2>
    <p><span class="muted">Nome completo</span><br><b>${esc(identidade.nome || "")}</b></p><p><span class="muted">CPF</span><br><b>${esc(identidade.cpf_mascarado || "")}</b></p>
    <p class="muted small">Informado${identidade.aceite_em ? " em " + esc(dt(identidade.aceite_em)) : ""}, com o aceite do termo de responsabilidade. Para corrigir, fale com o VTG.</p></div>` : "";
  P({ ativo: "perfil", titulo: "Perfil e configurações", sub: user.email || "", corpo: `<div style="max-width:520px">${cartaoCodigo()}</div>${resp}<div class="cartao" style="max-width:520px"><h2>Escritório</h2>
    <form id="pf"><label>Nome do escritório</label><input name="nome" required maxlength="80" value="${esc(e.nome || "")}"><label>Telefone</label><input name="tel" maxlength="30" value="${esc(e.telefone || "")}">
    <div style="display:grid;grid-template-columns:1fr 90px;gap:10px"><div><label>Cidade</label><input name="cid" maxlength="60" value="${esc(e.cidade || "")}"></div><div><label>UF</label><input name="uf" maxlength="2" value="${esc(e.uf || "")}"></div></div>
    <div style="margin-top:14px"><button type="submit">Salvar</button></div><div id="aviso"></div></form>
    <h2 style="margin-top:22px">Aparência</h2><button class="sec" id="tm2">Alternar tema claro/escuro</button></div>` });
  $("#tm2").onclick = alternarTema; ligarCodigo();
  $("#pf").onsubmit = async (ev) => { ev.preventDefault(); const f = ev.target;
    const { error } = await sb.from("escritorios").upsert({ nome: f.nome.value.trim(), telefone: f.tel.value.trim(), cidade: f.cid.value.trim(), uf: f.uf.value.trim().toUpperCase() });
    if (error) return msg($("#aviso"), "Não foi possível salvar agora.");
    await carregarPerfil(); msg($("#aviso"), "Salvo.", "ok"); };
}

// ====================== vínculos: solicitações, clientes e chat exclusivo ======================
const quando = (iso) => (iso ? dt(iso) : "");

function paginaSolicitacoes(P) {
  const pend = pendentesVinc();
  const encerradas = vincs.filter((v) => v.status === "recusado").slice(0, 10);
  P({ ativo: "solicitacoes", titulo: "Solicitações de vínculo", sub: `${pend.length} aguardando sua aprovação`, corpo: `
    <div class="cartao" style="margin-bottom:16px"><p class="muted small" style="margin:0">Estes vendedores digitaram o seu código no app. Confira se você conhece a pessoa pelo nome, loja, telefone e mensagem. Ao aprovar, ele passa a enviar pacotes direto para o seu painel e vocês ganham um chat exclusivo. Você pode encerrar o vínculo quando quiser.</p></div>
    <div class="cartao">${pend.map((v) => `<div class="item" style="align-items:flex-start;flex-wrap:wrap"><span class="dot a" style="margin-top:6px"></span>
      <div style="flex:1;min-width:220px"><b>${esc(v.outro_nome)}</b><div class="muted small">${esc(v.outro_telefone || "Sem telefone no perfil")} · pedido em ${esc(quando(v.solicitado_em))}</div>${v.mensagem ? `<div style="margin-top:4px">“${esc(v.mensagem)}”</div>` : ""}</div>
      <button class="ok sm" data-ac="${esc(v.id)}">Aprovar</button><button class="sec sm" data-rc="${esc(v.id)}">Recusar</button></div>`).join("") || '<p class="muted">Nenhuma solicitação no momento.</p>'}<div id="aviso"></div></div>
    ${encerradas.length ? `<div class="cartao" style="margin-top:16px"><h2>Recusadas recentemente</h2>${encerradas.map((v) => `<div class="item"><span class="dot g"></span><span style="flex:1">${esc(v.outro_nome)}</span><span class="muted small">${esc(quando(v.decidido_em))}</span></div>`).join("")}</div>` : ""}` });
  const resp = async (id, aceitar) => {
    const { error } = await sb.rpc("responder_vinculo", { p_id: id, p_aceitar: aceitar });
    if (error) return msg($("#aviso"), erroVinc(error));
    rotear();
  };
  document.querySelectorAll("[data-ac]").forEach((b) => (b.onclick = () => resp(b.dataset.ac, true)));
  document.querySelectorAll("[data-rc]").forEach((b) => (b.onclick = () => { if (confirm("Recusar este pedido? Ele só poderá pedir de novo depois de 24 horas.")) resp(b.dataset.rc, false); }));
}

function paginaClientes(P) {
  const at = ativosVinc(), enc = vincs.filter((v) => v.status === "revogado").slice(0, 20);
  P({ ativo: "clientes", titulo: "Meus clientes", sub: `${at.length} vendedor(es) vinculado(s)`, corpo: `
    <div class="cartao">${at.map((v) => `<div class="item" style="flex-wrap:wrap"><span class="dot g"></span>
      <div style="flex:1;min-width:220px"><b>${esc(v.outro_nome)}</b><div class="muted small">${esc(v.outro_telefone || "Sem telefone")} · vínculo desde ${esc(quando(v.decidido_em || v.solicitado_em))}</div></div>
      <a class="btn sm" href="#/despachante/chat/${esc(v.id)}">Conversar</a><button class="sec sm" data-rv="${esc(v.id)}">Encerrar vínculo</button></div>`).join("") || '<p class="muted">Nenhum vendedor vinculado ainda. Passe o seu código para ele pedir o vínculo no app.</p>'}<div id="aviso"></div></div>
    ${enc.length ? `<div class="cartao" style="margin-top:16px"><h2>Vínculos encerrados</h2>${enc.map((v) => `<div class="item"><span class="dot g"></span><span style="flex:1">${esc(v.outro_nome)}</span>${v.conversa_id ? `<a class="btn sec sm" href="#/despachante/chat/${esc(v.id)}">Ver conversa</a>` : ""}<span class="muted small">${esc(quando(v.decidido_em))}</span></div>`).join("")}</div>` : ""}` });
  document.querySelectorAll("[data-rv]").forEach((b) => (b.onclick = async () => {
    if (!confirm("Encerrar este vínculo? O vendedor deixa de enviar pacotes para você, os pacotes em andamento enviados por ele são revogados e o chat fica só para leitura.")) return;
    const { error } = await sb.rpc("revogar_vinculo", { p_id: b.dataset.rv });
    if (error) return msg($("#aviso"), erroVinc(error));
    rotear();
  }));
}

let chatTimer = null;
window.addEventListener("hashchange", () => { clearInterval(chatTimer); chatTimer = null; });

async function paginaChat(vid, P) {
  const v = vincs.find((x) => x.id === vid);
  if (!v) return P({ ativo: "clientes", titulo: "Conversa", sub: "", corpo: '<div class="cartao"><h2>Conversa não encontrada</h2><a class="btn" href="#/despachante/clientes">Voltar</a></div>' });
  let conv = v.conversa_id;
  if (!conv && v.status === "ativo") { const { data } = await sb.rpc("chat_iniciar_despachante", { p_vinculo: vid }); conv = data; }
  const leitura = v.status !== "ativo";
  P({ ativo: "clientes", titulo: v.outro_nome, sub: leitura ? "Vínculo encerrado: conversa somente para leitura" : "Canal exclusivo com o vendedor (só texto)", corpo: `
    <div class="cartao"><div id="msgs" style="height:52vh;overflow:auto;display:flex;flex-direction:column;gap:8px;padding:4px"><p class="muted">${conv ? "Carregando…" : "Nenhuma mensagem."}</p></div>
      ${leitura ? "" : `<form id="env" style="display:flex;gap:8px;margin-top:12px"><input name="t" maxlength="1000" autocomplete="off" placeholder="Escreva uma mensagem" style="flex:1" required><button type="submit">Enviar</button></form>`}<div id="aviso"></div></div>
    <p><a href="#/despachante/clientes">← Meus clientes</a></p>` });
  if (!conv) return;
  const lista = $("#msgs");
  const desenhar = async () => {
    const { data, error } = await sb.from("chat_mensagens").select("id, de, texto, criado_em, lida_em").eq("conversa_id", conv).order("id", { ascending: false }).limit(200);
    if (error || !lista.isConnected) return;
    const ms = (data || []).reverse(), fim = lista.scrollTop + lista.clientHeight >= lista.scrollHeight - 40;
    lista.innerHTML = ms.map((m) => { const minha = m.de === user.id, t = String(m.texto || "").split("\n§")[0];
      return `<div style="align-self:${minha ? "flex-end" : "flex-start"};max-width:78%;background:${minha ? "var(--azul)" : "var(--card2)"};color:${minha ? "#fff" : "inherit"};padding:8px 12px;border-radius:12px;white-space:pre-wrap;word-break:break-word">${esc(t)}<div style="font-size:11px;opacity:.7;margin-top:2px;text-align:right">${esc(dt(m.criado_em, { timeStyle: "short" }))}</div></div>`; }).join("") || '<p class="muted">Nenhuma mensagem ainda.</p>';
    if (fim || ms.length) lista.scrollTop = lista.scrollHeight;
    if (ms.some((m) => m.de !== user.id && !m.lida_em)) await sb.rpc("chat_marcar_lida", { p_conversa: conv });
  };
  await desenhar();
  clearInterval(chatTimer); chatTimer = setInterval(() => { if (document.visibilityState === "visible") desenhar(); }, 5000);
  if (!leitura) $("#env").onsubmit = async (e) => {
    e.preventDefault(); const f = e.target, t = f.t.value.trim(); if (!t) return;
    const { data, error } = await sb.from("chat_mensagens").insert({ conversa_id: conv, texto: t }).select("id").single();
    if (error) return msg($("#aviso"), /limite_mensagens/.test(error.message || "") ? "Muitas mensagens seguidas. Aguarde um instante." : "Não foi possível enviar (o vínculo pode ter sido encerrado).");
    f.t.value = ""; msg($("#aviso"), "");
    if (data?.id) sb.functions.invoke("enviar-push", { body: { mensagem_id: data.id } }).catch(() => {});
    desenhar();
  };
}

// ====================== roteador ======================
async function rotear() {
  const q = new URLSearchParams(location.search);
  if (q.get("token_hash") && q.get("type") === "recovery") return abrirLinkDeSenha(q.get("token_hash"));
  if (q.get("l")) return pubLaudo(q.get("l").trim().toUpperCase());
  if (q.get("d")) return pubFicha(q.get("d").trim());
  const h = (location.hash || "#/").replace(/^#\/?/, "").split("?")[0].split("/");
  await carregarPerfil();
  // Acesso aberto (sessão anônima, sem e-mail/senha): DESLIGADO. O servidor também recusa despachante anônimo
  // (servidor/11_fechar_despachante_anonimo.sql). Para reabrir em testes: ACESSO_ABERTO = true aqui E a chave
  // permitir_anonimo_despachante = true em app_config.
  const perfilPedido = h[1] === "despachante" ? "despachante" : "vendedor";
  if (h[0] === "login") return telaLogin(perfilPedido);
  if (h[0] === "entrar") return ACESSO_ABERTO ? acessoDireto(perfilPedido) : (user && papeis.includes(perfilPedido) ? entrarNoPortal(perfilPedido) : telaLogin(perfilPedido));
  if (h[0] === "vendedor") return user ? (papeis.includes("vendedor") ? vendedor() : entrarNoPortal("vendedor")) : (location.hash = "#/entrar/vendedor");
  if (h[0] === "despachante") return user ? despachante(h[1] || "painel", h[2]) : (location.hash = "#/entrar/despachante");
  if (user && papeis.length === 1) return (location.hash = papeis[0] === "despachante" ? "#/despachante/painel" : "#/vendedor");
  landing();
}
window.addEventListener("hashchange", rotear);
// Link de "definir senha" gerado pelo painel de administração (o e-mail padrão do Supabase só chega a quem é da equipe):
// troca o código de uso único por uma sessão e pede a nova senha. O código sai da barra de endereço antes de qualquer outra coisa.
async function abrirLinkDeSenha(codigo) {
  history.replaceState(null, "", location.pathname + "#/");
  const { error } = await sb.auth.verifyOtp({ token_hash: codigo, type: "recovery" });
  if (error) { root.innerHTML = `<div class="centro"><img class="logo" src="logo.png" alt="VTG"><div class="caixa"><h1>Link inválido</h1><p class="muted">Este link já foi usado ou venceu. Peça um novo ao administrador do VTG.</p></div></div>`; return; }
  novaSenha();
}
sb.auth.onAuthStateChange((ev) => { if (ev === "PASSWORD_RECOVERY") novaSenha(); });
function novaSenha() {
  root.innerHTML = `<div class="centro"><img class="logo" src="logo.png" alt="VTG"><div class="caixa"><h1>Nova senha</h1><form id="f"><label>Nova senha</label><input name="s" type="password" minlength="8" required autocomplete="new-password"><div style="margin-top:14px"><button type="submit">Salvar senha</button></div><div id="aviso"></div></form></div></div>`;
  $("#f").onsubmit = async (e) => { e.preventDefault(); const { error } = await sb.auth.updateUser({ password: e.target.s.value }); if (error) return msg($("#aviso"), "Não foi possível alterar a senha."); history.replaceState(null, "", location.pathname + "#/"); rotear(); };
}
if (new URLSearchParams(location.search).get("code")) { /* retorno do e-mail: o supabase-js troca o código; depois limpamos a URL */
  setTimeout(() => { if (!document.querySelector(".caixa")) history.replaceState(null, "", location.pathname + (location.hash || "#/")); }, 1500);
}
rotear();
