/* Ícones extras da Área médica (traços simples, 24x24). Somam-se aos de admin-icons.js. */
(function () {
  var I = window.ALINE_ICONS = window.ALINE_ICONS || {};
  var add = {
    "funnel": '<path d="M4 5h16l-6 7v5l-4 2v-7z"/>',
    "book": '<path d="M3 19a9 9 0 0 1 9 0 9 9 0 0 1 9 0M3 6a9 9 0 0 1 9 0 9 9 0 0 1 9 0M3 6v13M12 6v13M21 6v13"/>',
    "external": '<path d="M12 6H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6M11 13l9-9M15 4h5v5"/>',
    "dashboard": '<path d="M4 4h6v8H4zM14 4h6v5h-6zM14 13h6v7h-6zM4 16h6v4H4z"/>',
    "chart-bar": '<path d="M3 21h18M6 21v-7M11 21V8M16 21V11M20.5 21v-4"/>',
    "chart-line": '<path d="M4 19V5M4 19h16M7 15l4-4 3 3 5-6"/>',
    "wallet": '<path d="M17 8V5a1 1 0 0 0-1-1H6a2 2 0 0 0 0 4h12a1 1 0 0 1 1 1v3M19 16v3a1 1 0 0 1-1 1H6a2 2 0 0 1-2-2V6"/><path d="M20 12v4h-4a2 2 0 0 1 0-4z"/>',
    "door": '<path d="M5 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M3 21h18M14 12v.01"/>',
    "play": '<path d="M7 4v16l13-8z"/>',
    "stop": '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    "stethoscope": '<path d="M6 4H5a2 2 0 0 0-2 2v3.5a5.5 5.5 0 0 0 11 0V6a2 2 0 0 0-2-2h-1M8 15a6 6 0 1 0 12 0v-3"/><circle cx="20" cy="10" r="2"/>',
    "printer": '<path d="M17 17h2a2 2 0 0 0 2-2v-4a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v4a2 2 0 0 0 2 2h2M17 9V5a2 2 0 0 0-2-2H9a2 2 0 0 0-2 2v4"/><rect x="7" y="13" width="10" height="8" rx="2"/>',
    "edit": '<path d="M7 7H6a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-1"/><path d="M20.4 5.6a2.1 2.1 0 0 0-3-3L9 11v3h3z"/>',
    "receipt": '<path d="M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17l-3-2-2 2-2-2-2 2-2-2z"/><path d="M9 7h6M9 11h6M9 15h4"/>',
    "cash": '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>',
    "filter": '<path d="M4 4h16v2.2a2 2 0 0 1-.6 1.4L15 12v7l-6 2v-9L4.6 7.6A2 2 0 0 1 4 6.2z"/>',
    "eye-off": '<path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.4 5.2A9.7 9.7 0 0 1 12 5c4 0 7.3 2.4 9.5 7a14 14 0 0 1-2.2 3.2M6.6 6.6A14 14 0 0 0 2.5 12C4.7 16.6 8 19 12 19a9.6 9.6 0 0 0 4-.9"/>',
    "user-circle": '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="10" r="3"/><path d="M6.2 18.5a6 6 0 0 1 11.6 0"/>',
    "bell": '<path d="M10 5a2 2 0 1 1 4 0 7 7 0 0 1 4 6v3a4 4 0 0 0 2 3H4a4 4 0 0 0 2-3v-3a7 7 0 0 1 4-6M9 17v1a3 3 0 0 0 6 0v-1"/>',
    "arrow-right": '<path d="M5 12h14M13 6l6 6-6 6"/>',
    "menu": '<path d="M4 6h16M4 12h16M4 18h16"/>',
    "trend-up": '<path d="M3 17l6-6 4 4 8-8M14 7h7v7"/>',
    "trend-down": '<path d="M3 7l6 6 4-4 8 8M14 17h7v-7"/>',
    "info": '<circle cx="12" cy="12" r="9"/><path d="M12 8h.01M11 12h1v4h1"/>',
    "clipboard": '<path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6M9 16h4"/>',
    "calendar-plus": '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M16 3v4M8 3v4M4 11h16M12 14v4M10 16h4"/>',
    "repeat": '<path d="M4 12V9a3 3 0 0 1 3-3h13M17 3l3 3-3 3M20 12v3a3 3 0 0 1-3 3H4M7 21l-3-3 3-3"/>',
    "download-csv": '<path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2M7 11l5 5 5-5M12 4v12"/>',
    "id-badge": '<rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="10" r="2"/><path d="M9 16h6"/>',
    "pill": '<path d="M4.5 12.5l8-8a4.2 4.2 0 0 1 6 6l-8 8a4.2 4.2 0 0 1-6-6zM8.5 8.5l6 6"/>',
    "upload": '<path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2M12 16V4M7.5 8.5 12 4l4.5 4.5"/>',
    "unlock": '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>',
    "hourglass": '<path d="M6.5 4h11M6.5 20h11M7 4v3a5 5 0 0 0 2 4l1 1-1 1a5 5 0 0 0-2 4v3M17 4v3a5 5 0 0 1-2 4l-1 1 1 1a5 5 0 0 1 2 4v3"/>'
  };
  Object.keys(add).forEach(function (k) { if (!I[k]) I[k] = add[k]; });
})();
