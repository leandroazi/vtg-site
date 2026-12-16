// VTG · portal do vendedor (www.vtgmotors.com.br/vendedor). Só entra conta com perfil de vendedor.
// O acesso do despachante fica em outra pasta do site (/despachante). Os dois portais têm sessão separada neste navegador.
// Todas as permissões são verificadas no banco (RLS + funções); a tela só reflete o resultado.
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm";

// Endereço e chave pública do projeto (não são segredos)
const BASE = "https://qcvjxcxqnqolsmgrbias.supabase.co";
const KEY = "sb_publishable_dUZj4gs7kospzW1nrtmAIQ_Y-Y3tflh";
// storageKey própria: entrar aqui não derruba nem troca a sessão do portal do despachante (mesmo domínio, outra pasta)
const sb = createClient(BASE, KEY, { auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: "vtg-vendedor-auth" } });

const $ = (s, r = document) => r.querySelector(s);
const root = $("#root");
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const ICON = { home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.5 3.5-7 8-7s8 2.5 8 7"/>' };
const ico = (n, s = 20) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[n] || ""}</svg>`;

// ---------- tema (o mesmo valor do portal do despachante; é só preferência visual) ----------
const getTema = () => { try { return localStorage.getItem("giro_tema") || "escuro"; } catch { return "escuro"; } };
const setTema = (t) => { document.documentElement.dataset.tema = t; try { localStorage.setItem("giro_tema", t); } catch {} };
setTema(getTema());
const alternarTema = () => { setTema(getTema() === "escuro" ? "claro" : "escuro"); rotear(); };
// Logo: no tema claro as letras V e T ficam em chumbo escuro (logo-claro.png); sobre fundo sempre escuro
// (barra lateral e cabeçalho público) vale a prata (logo.png).
const logoSrc = () => (getTema() === "claro" ? "logo-claro.png" : "logo.png");

// ---------- estado ----------
let user = null, papeis = [];
async function carregarPerfil() {
  let { data: { session } } = await sb.auth.getSession();
  // sessão anônima (de testes antigos) não entra: o portal pede login
  if (session?.user?.is_anonymous) { await sb.auth.signOut(); session = null; }
  user = session?.user || null; papeis = [];
  if (!user) return null;
  const { data } = await sb.from("papeis").select("papel");
  papeis = (data || []).map((r) => r.papel);
  return user;
}
const nomeUsuario = () => (user?.email || "").split("@")[0] || "Usuário";
function msg(el, texto, tipo = "err") { el.innerHTML = texto ? `<div class="msg ${tipo === "ok" ? "okm" : "err"}">${esc(texto)}</div>` : ""; }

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
  $("#alt").onclick = () => telaLogin(cad ? "entrar" : "cadastrar");
  $("#tm").onclick = alternarTema;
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
        const { data, error } = await sb.auth.signUp({ email, password: senha, options: { data: { papel: "vendedor", nome: f.nome.value.trim() }, emailRedirectTo: location.origin + location.pathname } });
        if (error) throw error;
        if (!data.session) { msg(aviso, "Enviamos um e-mail de confirmação. Abra o link para ativar a conta e depois entre.", "ok"); btn.disabled = false; return; }
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password: senha });
        if (error) throw error;
      }
      await entrarNoPortal();
    } catch (e) {
      const m = String(e?.message || "");
      msg(aviso, /Invalid login/i.test(m) ? "E-mail ou senha incorretos." : /already registered/i.test(m) ? "Este e-mail já tem cadastro. Use Entrar." : /confirm/i.test(m) ? "Confirme o e-mail antes de entrar." : /rate|limit/i.test(m) ? "Muitas tentativas. Aguarde alguns minutos." : "Não foi possível concluir. Confira os dados e tente de novo.");
      btn.disabled = false;
    }
  };
}

async function entrarNoPortal() {
  await carregarPerfil();
  if (!user) return (location.hash = "#/");
  if (papeis.includes("vendedor")) { if (!/^#\/inicio/.test(location.hash)) location.hash = "#/inicio"; else rotear(); return; }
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
async function sair() { await sb.auth.signOut(); user = null; papeis = []; location.hash = "#/"; rotear(); }

// ====================== área do vendedor (próxima etapa) ======================
function inicio() {
  const nome = nomeUsuario(), ini = (nome[0] || "U").toUpperCase();
  root.innerHTML = `<div class="shell"><aside class="side"><img class="logo" src="logo.png" alt="VTG"><div class="perfil">${ico("user", 18)} Vendedor</div>
    <nav class="nav"><a href="#/inicio" class="ativo">${ico("home")}<span>Início</span></a></nav></aside>
    <div class="main"><div class="topo"><div class="tit"><h1>Portal do vendedor</h1><p>Em construção</p></div>
      <div class="tools"><button class="icobtn" id="tm" title="Alternar tema">${getTema() === "escuro" ? "☀" : "☾"}</button><span class="usuario"><span class="avatar">${esc(ini)}</span><span class="nome">Olá, ${esc(nome)}</span></span><button class="sec sm" id="sair">Sair</button></div></div>
      <div class="conteudo"><div class="cartao"><h2>Em breve</h2><p class="muted">O portal do vendedor (consulta de placas, estoque, anúncios, financeiro e vendas) está na próxima etapa.<br>Por enquanto, use o aplicativo VTG no iPhone.</p></div></div></div></div>
    <nav class="tabbar"><a href="#/inicio" class="ativo"><span class="i">${ico("home", 20)}</span>Início</a></nav>`;
  $("#tm").onclick = alternarTema; $("#sair").onclick = sair;
}

// ====================== roteador ======================
async function rotear() {
  await carregarPerfil();
  if (!user) return telaLogin();
  if (!papeis.includes("vendedor")) return entrarNoPortal();
  if (!/^#\/inicio/.test(location.hash)) return (location.hash = "#/inicio");
  inicio();
}
window.addEventListener("hashchange", rotear);
// Link de "esqueci a senha" (e-mail): o supabase-js troca o código por uma sessão de recuperação; pedimos a nova senha.
sb.auth.onAuthStateChange((ev) => { if (ev === "PASSWORD_RECOVERY") novaSenha(); });
function novaSenha() {
  root.innerHTML = `<div class="centro"><img class="logo" src="${logoSrc()}" alt="VTG"><div class="caixa"><h1>Nova senha</h1><form id="f"><label>Nova senha</label><input name="s" type="password" minlength="8" required autocomplete="new-password"><div style="margin-top:14px"><button type="submit">Salvar senha</button></div><div id="aviso"></div></form></div></div>`;
  $("#f").onsubmit = async (e) => { e.preventDefault(); const { error } = await sb.auth.updateUser({ password: e.target.s.value }); if (error) return msg($("#aviso"), "Não foi possível alterar a senha."); history.replaceState(null, "", location.pathname + "#/"); rotear(); };
}
if (new URLSearchParams(location.search).get("code")) { /* retorno do e-mail: o supabase-js troca o código; depois limpamos a URL */
  setTimeout(() => { if (!document.querySelector(".caixa")) history.replaceState(null, "", location.pathname + (location.hash || "#/")); }, 1500);
}
rotear();
