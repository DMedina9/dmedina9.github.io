import { CustomControls } from "./custom-controls/src/custom-controls.js";

// OAuth client ID tipo Web, con el origen del sitio autorizado en Google Cloud.
const GOOGLE_OAUTH_CLIENT_ID = "626286530393-qbl53q0js14bh12vjeolk98974lp8hv1.apps.googleusercontent.com";
const SPREADSHEET_ID = "1FmdSxlDNlOFBzQJpTqlQyXuI5B2bxS7VuiLNP166Igs";
const SHEETS_API_URL = `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}`;
const SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets";
const ACCESS_TOKEN_STORAGE_KEY = "sheets.google.accessToken";
const REPORT_HEADERS = [
  "Nombre", "Tipo Publicador", "Grupo", "Mes", "Mes enviado",
  "Predicó en el mes", "Cursos bíblicos", "Horas", "Notas", "Horas S. S. (PR)"
];

let datos = null;
let periodoCargado = null;
let hayCambiosSinGuardar = false;
let guardando = false;
let accessToken = null;
let accessTokenExpiresAt = 0;
let interfazInicializada = false;
let backendMode = "iframe";
let fallbackWindow = null;
let fallbackOrigin = null;
let fallbackReady = false;

const grupoFijo = parseInt(paramGrupo() || 0, 10);
const whatsAppIcon = `
<svg xmlns="http://w3.org" viewBox="0 0 448 512" class="icono-inline">
    <path d="M380.9 97.1C339 55.1 283.2 32 223.9 32c-122.4 0-222 99.6-222 222 0 39.1 10.2 77.3 29.6 111L0 480l117.7-30.9c32.4 17.7 68.9 27 106.1 27h.1c122.3 0 224.1-99.6 224.1-222 0-59.3-25.2-115-67.1-157zm-157 341.6c-33.2 0-65.7-8.9-94-25.7l-6.7-4-69.8 18.3L72 359.2l-4.4-7c-18.5-29.4-28.2-63.3-28.2-98.2 0-101.7 82.8-184.5 184.6-184.5 49.3 0 95.6 19.2 130.4 54.1 34.8 34.9 56.2 81.2 56.1 130.5 0 101.8-84.9 184.6-186.6 184.6zm101.2-138.2c-5.5-2.8-32.8-16.2-37.9-18-5.1-1.9-8.8-2.8-12.5 2.8-3.7 5.6-14.3 18-17.6 21.8-3.2 3.7-6.5 4.2-12 1.4-32.6-16.3-54-29.1-75.5-66-5.7-9.8 5.7-9.1 16.3-30.3 1.8-3.7.9-6.9-.5-9.7-1.4-2.8-12.5-30.1-17.1-41.2-4.5-10.8-9.1-9.3-12.5-9.5-3.2-.2-6.9-.2-10.6-.2-3.7 0-9.7 1.4-14.8 6.9-5.1 5.6-19.4 19-19.4 46.3 0 27.3 19.9 53.7 22.6 57.4 2.8 3.7 39.1 59.7 94.8 83.8 35.2 15.2 49 16.5 66.6 13.9 10.7-1.6 32.8-13.4 37.4-26.4 4.6-13 4.6-24.1 3.2-26.4-1.3-2.5-5-3.9-10.5-6.6z"/>
</svg>
`;
const mesEl = document.getElementById("mes");
const grupoEl = document.getElementById("grupo");
const guardarBtn = document.getElementById("guardar");
const msgEl = document.getElementById("msg");
const msgGuardarEl = document.getElementById("msg-guardar");
const volverMesEl = document.getElementById("volver-mes");
const informesEl = document.getElementById("informes");
const loaderEl = document.querySelector("#contenido > .loader");
const gridRegulares = document.getElementById("grid-regulares");
const gridPublicadores = document.getElementById("grid-publicadores");
const reportGridListeners = new WeakSet();
const googleAuthWrap = document.getElementById("google-auth");
const googleAuthMenuButton = document.getElementById("google-auth-menu-button");
const googleAuthMenu = document.getElementById("google-auth-menu");
const googleAuthButton = document.getElementById("google-auth-button");
const googleSheetsBackend = document.getElementById("google-sheets-backend");

guardarBtn.disabled = true;
grupoEl.disabled = true;
mesEl.disabled = true;
volverMesEl.disabled = true;

mesEl.setValue(mesAnterior());

function paramGrupo() {
  let q = null;
  try {
    q = new URLSearchParams(window.location.search).get("grupo");
  } catch (e) {}
  if (q) return q;
  const m = (window.location.hash || "").match(/grupo=(\d+)/);
  return m ? m[1] : null;
}
function mesAnterior() {
  const d = new Date();
  d.setMonth(d.getMonth() - 1);
  const y = d.getFullYear(),
    m = String(d.getMonth() + 1).padStart(2, "0");
  return y + "-" + m;
}
function mesActual() {
  return mesEl.getValue();
}
function grupoActual() {
  return grupoFijo || Number(grupoEl.getValue()) || 1;
}
function showMsg(txt, ok) {
  const el = msgEl;
  el.textContent = txt;
  el.className = ok ? "ok" : "err";
}
function marcarCambios() {
  hayCambiosSinGuardar = true;
  msgGuardarEl.textContent = "Hay cambios sin guardar";
}
function cambiarPeriodo() {
  if (
    hayCambiosSinGuardar &&
    !window.confirm("Hay cambios sin guardar. Si continúas, se perderán. ¿Deseas cambiar el grupo o el mes?")
  ) {
    if (periodoCargado) {
      grupoEl.setValue(periodoCargado.grupo);
      mesEl.setValue(periodoCargado.mes);
    }
    return;
  }
  localStorage.setItem("grupo", grupoEl.getValue());
  hayCambiosSinGuardar = false;
  msgGuardarEl.textContent = "";

  actualizarHintMes();
  cargar();
}
function actualizarHintMes() {
  const rep = mesAnterior(),
    cur = mesActual();
  const hint = document.getElementById("mes-actual-hint");
  if (cur && cur !== rep) {
    document.getElementById("mes-actual-txt").textContent = nombreMes(rep);
    hint.style.display = "block";
  } else {
    hint.style.display = "none";
  }
}
function nombreMes(ym) {
  const p = ym.split("-");
  const meses = [
    "enero",
    "febrero",
    "marzo",
    "abril",
    "mayo",
    "junio",
    "julio",
    "agosto",
    "septiembre",
    "octubre",
    "noviembre",
    "diciembre",
  ];
  return meses[Number(p[1]) - 1] + " de " + p[0];
}
function whatsAppMessage(p) {
  return encodeURIComponent(`Hola hermano(a) ${p.nombre.split(" ")[0]}, buen día!
Me puede mandar su informe de ${nombreMes(mesActual())}, por favor?
Saludos!`);
}
function quoteSheetName(name) {
  return `'${String(name).replace(/'/g, "''")}'`;
}
async function sheetsRequest(path, { method = "GET", body } = {}) {
  if (!accessToken || Date.now() >= accessTokenExpiresAt) {
    clearStoredAccessToken();
    useSharedBackend();
    throw new Error("La sesión de Google expiró. Vuelve a conectar tu cuenta.");
  }

  const options = {
    method,
    headers: { Authorization: `Bearer ${accessToken}` }
  };
  if (body !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }

  const response = await fetch(`${SHEETS_API_URL}${path}`, options);
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error(`Google Sheets API devolvió una respuesta inválida (${response.status}).`);
  }
  if (!response.ok) {
    if (response.status === 401) {
      clearStoredAccessToken();
      useSharedBackend();
    }
    throw new Error(result.error?.message || `Google Sheets API respondió ${response.status}.`);
  }
  return result;
}
async function getSheetValues(range) {
  const params = new URLSearchParams({
    valueRenderOption: "UNFORMATTED_VALUE",
    dateTimeRenderOption: "SERIAL_NUMBER"
  });
  const result = await sheetsRequest(`/values/${encodeURIComponent(range)}?${params}`);
  return result.values || [];
}
async function getSpreadsheetSheets() {
  const params = new URLSearchParams({ fields: "sheets.properties(sheetId,title)" });
  const result = await sheetsRequest(`?${params}`);
  return (result.sheets || []).map(sheet => sheet.properties);
}
function sheetDateToISO(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    const date = new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * 86400000);
    const pad = part => String(part).padStart(2, "0");
    return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
  }
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)
    ? value.substring(0, 10)
    : "";
}
function sheetDateSerial(year, monthIndex, day) {
  return (Date.UTC(year, monthIndex, day) - Date.UTC(1899, 11, 30)) / 86400000;
}
function previousMonthSerialInMexico() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "numeric"
  }).formatToParts(new Date());
  const year = Number(parts.find(part => part.type === "year").value);
  const monthIndex = Number(parts.find(part => part.type === "month").value) - 2;
  return sheetDateSerial(year, monthIndex, 1);
}
function toNonNegativeInt(value) {
  const number = parseInt(value, 10);
  return Number.isNaN(number) || number < 0 ? 0 : number;
}
function isChecked(value) {
  return value === true || String(value).toUpperCase() === "TRUE";
}
async function getDataFromSheets(grupo, mes) {
  grupo = Number(grupo);
  if (!grupo || grupo < 1) throw new Error("Selecciona un grupo válido.");
  const mesNorm = String(mes || "").substring(0, 7) + "-01";
  if (!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(mesNorm)) throw new Error("Selecciona un mes válido.");

  const [publishersRows, groupValues, sheets] = await Promise.all([
    getSheetValues("DB!A2:E"),
    getSheetValues("Grupos!D1:D2"),
    getSpreadsheetSheets()
  ]);
  const cantGrupos = Number(groupValues[0]?.[0]) || 0;
  if (grupo > cantGrupos) throw new Error("El grupo seleccionado no existe en la hoja.");
  const monthSheet = sheets.find(sheet => sheet.title === mesNorm.substring(0, 7));
  const reportRows = monthSheet
    ? await getSheetValues(`${quoteSheetName(monthSheet.title)}!A2:J`)
    : [];
  const reports = new Map();
  reportRows.forEach(row => {
    const name = String(row[0] ?? "");
    if (name && sheetDateToISO(row[3]) === mesNorm) {
      reports.set(name, { values: row });
    }
  });

  const publishers = publishersRows
    .filter(row => String(row[0] ?? "").trim() && Number(row[1]) === grupo)
    .map(row => ({
      nombre: String(row[0]),
      tipo: String(row[2] || "Publicador"),
      movil: String(row[3] ?? ""),
      estatus: String(row[4] ?? "")
    }));
  const regulares = [];
  const publicadores = [];
  for (const publisher of publishers) {
    const existing = reports.get(publisher.nombre);
    const values = existing?.values;
    const tipoPublicador = values?.[1] ? String(values[1]) : publisher.tipo;
    const item = {
      nombre: publisher.nombre,
      tipoPublicador,
      yaRegistrado: !!existing,
      predico: existing ? isChecked(values[5]) : false,
      cursos: existing ? toNonNegativeInt(values[6]) : 0,
      horas: existing ? toNonNegativeInt(values[7]) : 0,
      notas: existing ? String(values[8] || "") : "",
      horasSS: existing ? toNonNegativeInt(values[9]) : 0,
      auxiliar: existing ? String(values[1]) === "Precursor auxiliar" : false,
      movil: publisher.movil,
      estatus: publisher.estatus
    };
    if (tipoPublicador === "Precursor regular") regulares.push(item);
    else publicadores.push(item);
  }
  return {
    grupo,
    mes: mesNorm,
    regulares,
    publicadores,
    cantGrupos,
    gruposReportados: groupValues[1]?.[0] ?? ""
  };
}
async function ensureReportSheet(month, sheets) {
  let sheet = sheets.find(item => item.title === month);
  if (!sheet) {
    const result = await sheetsRequest(":batchUpdate", {
      method: "POST",
      body: { requests: [{ addSheet: { properties: { title: month } } }] }
    });
    sheet = result.replies?.[0]?.addSheet?.properties;
  }
  if (!sheet?.sheetId) throw new Error(`No se pudo crear o localizar la pestaña ${month}.`);

  const header = await getSheetValues(`${quoteSheetName(month)}!A1:J1`);
  if (!header.length || !header[0]?.length) {
    const range = encodeURIComponent(`${quoteSheetName(month)}!A1:J1`);
    await sheetsRequest(`/values/${range}?valueInputOption=RAW`, {
      method: "PUT",
      body: { values: [REPORT_HEADERS] }
    });
  }
  await sheetsRequest(":batchUpdate", {
    method: "POST",
    body: {
      requests: [{
        repeatCell: {
          range: { sheetId: sheet.sheetId, startRowIndex: 1, startColumnIndex: 3, endColumnIndex: 5 },
          cell: { userEnteredFormat: { numberFormat: { type: "DATE", pattern: "yyyy-mm-dd" } } },
          fields: "userEnteredFormat.numberFormat"
        }
      }]
    }
  });
  return sheet;
}
async function saveDataToSheets(grupo, mes, items) {
  grupo = Number(grupo);
  if (!grupo || grupo < 1) throw new Error("Selecciona un grupo válido.");
  const mesNorm = String(mes || "").substring(0, 7) + "-01";
  if (!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(mesNorm)) throw new Error("Selecciona un mes válido.");
  if (!items.length) throw new Error("No hay informes para guardar.");

  const [publisherRows, sheets] = await Promise.all([
    getSheetValues("DB!A2:C"),
    getSpreadsheetSheets()
  ]);
  const publisherTypes = new Map();
  publisherRows.forEach(row => {
    if (String(row[0] ?? "").trim() && Number(row[1]) === grupo) {
      publisherTypes.set(String(row[0]), String(row[2] || "Publicador"));
    }
  });
  const month = mesNorm.substring(0, 7);
  const sheet = await ensureReportSheet(month, sheets);
  const reportRows = await getSheetValues(`${quoteSheetName(month)}!A2:J`);
  const existingRows = new Map();
  reportRows.forEach((row, index) => {
    const name = String(row[0] ?? "");
    if (name && sheetDateToISO(row[3]) === mesNorm) existingRows.set(name, index + 2);
  });

  const year = Number(month.substring(0, 4));
  const monthIndex = Number(month.substring(5, 7)) - 1;
  const reportDate = sheetDateSerial(year, monthIndex, 1);
  const sentDate = previousMonthSerialInMexico();
  const updates = [];
  const newRows = [];
  for (const item of items) {
    const name = String(item.nombre || "");
    if (!publisherTypes.has(name)) throw new Error(`${name || "Un publicador"} no pertenece al grupo ${grupo}.`);
    const isRegular = item.seccion === "regular" || publisherTypes.get(name) === "Precursor regular";
    const predico = !!item.predico;
    const auxiliary = !isRegular && !!item.auxiliar;
    const type = isRegular ? "Precursor regular" : (auxiliary ? "Precursor auxiliar" : "Publicador");
    const row = [
      name,
      type,
      grupo,
      reportDate,
      sentDate,
      predico,
      predico ? toNonNegativeInt(item.cursos) : 0,
      predico && (isRegular || auxiliary) ? toNonNegativeInt(item.horas) : 0,
      predico ? String(item.notas || "") : "",
      predico && isRegular ? toNonNegativeInt(item.horasSS) : 0
    ];
    const rowNumber = existingRows.get(name);
    if (rowNumber) {
      updates.push({
        range: `${quoteSheetName(month)}!A${rowNumber}:J${rowNumber}`,
        majorDimension: "ROWS",
        values: [row]
      });
    } else {
      newRows.push(row);
    }
  }

  if (updates.length) {
    await sheetsRequest("/values:batchUpdate", {
      method: "POST",
      body: { valueInputOption: "RAW", data: updates }
    });
  }
  if (newRows.length) {
    const range = encodeURIComponent(`${quoteSheetName(month)}!A:J`);
    const params = new URLSearchParams({ valueInputOption: "RAW", insertDataOption: "INSERT_ROWS" });
    await sheetsRequest(`/values/${range}:append?${params}`, {
      method: "POST",
      body: { majorDimension: "ROWS", values: newRows }
    });
  }
  return {
    mes: mesNorm,
    actualizados: updates.length,
    creados: newRows.length
  };
}
function render(d) {
  datos = d;
  const todos = d.regulares.concat(d.publicadores);
  const informaron = todos.filter(function (p) {
    return p.predico;
  }).length;
  const totalCursos = todos.reduce(function (suma, p) {
    return suma + (Number(p.cursos) || 0);
  }, 0);
  document.getElementById("resumen-grupo").innerHTML = `
        <div class="summary-item">
            <span class="summary-value">${todos.length}</span>
            <span class="summary-label">Publicadores</span>
        </div>
        <div class="summary-item">
            <span class="summary-value">${d.regulares.length}</span>
            <span class="summary-label">Precursores regulares</span>
        </div>
        <div class="summary-item">
            <span class="summary-value">${informaron}</span>
            <span class="summary-label">Informes</span>
        </div>
        <div class="summary-item">
            <span class="summary-value">${totalCursos}</span>
            <span class="summary-label">Cursos bíblicos</span>
        </div>
  `;
  document.getElementById("total-regulares").textContent = d.regulares.length;
  document.getElementById("total-publicadores").textContent = d.publicadores.length;
  document.getElementById("sin-regulares").hidden = d.regulares.length > 0;
  document.getElementById("sin-publicadores").hidden = d.publicadores.length > 0;

  configureReportGrid(gridRegulares, "regular", d.regulares);
  configureReportGrid(gridPublicadores, "publicador", d.publicadores);
  loaderEl.hidden = true;
  informesEl.hidden = false;
}
function configureReportGrid(grid, seccion, rows) {
  ensureReportGridStyles(grid);
  bindReportGrid(grid, seccion);
  grid.hidden = rows.length === 0;
  const predico = ({ row }) => Boolean(row.predico);
  const columns = [
    {
      field: "nombre",
      text: "Publicador",
      width: "200px",
      sortable: true,
      filterable: false,
      render: ({ row, rowElement }) => renderPublisherName(row, rowElement)
    },
    { field: "predico", text: "Predicó", type: "toggle", width: "90px", filterable: false },
    {
      field: "whatsapp",
      text: "WhatsApp",
      width: "115px",
      sortable: false,
      filterable: false,
      render: ({ row }) => renderWhatsAppLink(row),
      dependsOn: { field: "predico", visible: ({ row }) => !row.predico }
    }
  ];

  if (seccion === "regular") {
    columns.push(
      { field: "cursos", text: "Cursos", type: "number", min: 0, width: "100px", filterable: false, dependsOn: { field: "predico", visible: predico } },
      { field: "horas", text: "Horas", type: "number", min: 0, width: "100px", filterable: false, dependsOn: { field: "predico", visible: predico } },
      { field: "horasSS", text: `Horas S. S.`, type: "number", min: 0, width: "110px", filterable: false, dependsOn: { field: "predico", visible: predico },
        tooltip: `Asignaciones aprobadas: construcción, asambleas, labores de socorro, atención hospitalaria, Salones de Asambleas, reuniones en cárceles y colaboración con Betel en sus distintas modalidades (temporal, externa, a distancia, asesoría, diseño, construcción y mantenimiento).` },
      {
        field: "notas",
        text: "Notas",
        type: "textarea",
        width: "240px",
        filterable: false,
        dependsOn: { field: "predico", visible: predico }
      }
    );
  } else {
    columns.push(
      { field: "cursos", text: "Cursos", type: "number", min: 0, width: "100px", filterable: false, dependsOn: { field: "predico", visible: predico } },
      { field: "auxiliar", text: "Auxiliar", type: "toggle", width: "90px", filterable: false, dependsOn: { field: "predico", visible: predico } },
      {
        field: "horas",
        text: "Horas",
        type: "number",
        min: 0,
        width: "100px",
        filterable: false,
        dependsOn: {
          field: ["predico", "auxiliar"],
          visible: ({ row }) => Boolean(row.predico) && Boolean(row.auxiliar)
        }
      },
      { field: "notas", text: "Notas", type: "textarea", width: "240px", filterable: false, dependsOn: { field: "predico", visible: predico } }
    );
  }

  grid.setColumns(columns);
  grid.setValue(rows.map(row => ({
    ...row,
    predico: Boolean(Number(row.predico || 0)),
    auxiliar: Boolean(Number(row.auxiliar || 0)),
    seccion,
    _reportUpdated: false
  })));
}
function renderPublisherName(row, rowElement) {
  rowElement.classList.toggle("inactive", row.estatus === "Inactivo");
  const container = document.createElement("div");
  container.className = "publisher-cell";
  const name = document.createElement("span");
  name.className = "publisher-name";
  name.textContent = row.nombre || "";
  container.appendChild(name);
  if (row.yaRegistrado) {
    name.classList.add("ya-registrado");
  }
  return container;
}
function renderWhatsAppLink(row) {
  if (!row.movil) return null;
  const link = document.createElement("a");
  link.className = "btn-whatsapp-inline";
  link.rel = "noopener noreferrer";
  link.target = "_blank";
  link.href = `https://wa.me/${row.movil}?text=${whatsAppMessage(row)}`;
  const icon = document.createElement("span");
  icon.innerHTML = whatsAppIcon;
  link.appendChild(icon.firstElementChild);
  // link.appendChild(document.createTextNode(row.movil));
  return link;
}
function ensureReportGridStyles(grid) {
  if (grid.shadowRoot.getElementById("publisher-cell-styles")) return;
  const style = document.createElement("style");
  style.id = "publisher-cell-styles";
  style.textContent = `
    .publisher-cell { justify-content: start; align-items: left; justify-items: start; }
    .publisher-name { display: inline-flex; font-size: 14px; overflow-wrap: anywhere; text-align: left; }
    .publisher-name.ya-registrado::before {
        content: ' ✔ ';
        font-style: italic;
        color: var(--success-text);
        padding: 0 4px;
        border-radius: 50%;
        margin-right: 3px;
    }
    .grid-wrap tr.inactive { opacity:.5; }
    .badge {
      flex:none; padding:3px 9px; border:1px solid var(--success-border,#c7e5cc);
      border-radius:999px; background:var(--success-bg,#e8f5e9);
      color:var(--success-text,#246b35); font-size:.76rem; font-weight:600;
    }
    .btn-whatsapp-inline {
      display: inline-flex;
      width: -webkit-fill-available;
      height: 30pt;
      color: #25d366;
      justify-content: space-evenly;
    }
    .icono-inline { fill:currentColor; }
  `;
  grid.shadowRoot.appendChild(style);
}
function bindReportGrid(grid, seccion) {
  if (reportGridListeners.has(grid)) return;
  reportGridListeners.add(grid);
  grid.shadowRoot.addEventListener("input", event => {
    const editor = event.target.closest("[data-field]");
    const rowElement = editor?.closest("tr[data-index]");
    if (!editor || !rowElement) return;
    const rowIndex = Number(rowElement.dataset.index);
    const row = grid.getValue()[rowIndex];
    if (!row) return;
    const updates = { _reportUpdated: true };
    const field = editor.dataset.field;
    if (seccion === "regular" &&
        (field === "horasSS" || field === "horas") &&
        (field === "horasSS" || String(row.notas || "").startsWith("S. S. "))) {
      const ss = Math.max(0, parseInt(row.horasSS, 10) || 0);
      const horas = Math.max(0, parseInt(row.horas, 10) || 0);
      const acreditadas = Math.max(0, Math.min(55 - horas, ss));
      updates.notas = `S. S. ${ss} hrs. Acreditadas: ${acreditadas} hrs.`;
      const notesEditor = rowElement.querySelector('[data-field="notas"]');
      if (notesEditor) notesEditor.value = updates.notas;
    }
    grid.updateRow(rowIndex, updates);
    marcarCambios();
  });
}
async function cargar({ preserveMessage = false } = {}) {
  datos = null;
  guardarBtn.disabled = true;
  grupoEl.disabled = true;
  mesEl.disabled = true;
  volverMesEl.disabled = true;
  loaderEl.hidden = false;
  informesEl.hidden = true;
  if (!preserveMessage) msgEl.textContent = "";
  if (backendMode === "iframe") {
    if (fallbackReady) {
      sendFallbackMessage({
        accion: "getData",
        grupo: grupoActual(),
        mes: mesActual() + "-01"
      });
    }
    return;
  }
  try {
    const data = await getDataFromSheets(grupoActual(), mesActual() + "-01");
    render(data);
    periodoCargado = { grupo: grupoActual(), mes: mesActual() };
    hayCambiosSinGuardar = false;
    msgGuardarEl.textContent = "";
    actualizarHintMes();
    return true;
  } catch (error) {
    if (backendMode === "iframe") {
      showMsg("La sesión de Google ya no está disponible. Se usará el acceso compartido.", true);
      if (fallbackReady) cargar({ preserveMessage: true });
    } else {
      showMsg("Error al cargar: " + error.message, false);
    }
    return false;
  } finally {
    if (backendMode === "sheets") {
      loaderEl.hidden = true;
      grupoEl.disabled = false;
      mesEl.disabled = false;
      volverMesEl.disabled = false;
      guardarBtn.disabled = !datos || guardando;
    }
  }
}
async function guardar() {
  if (guardando) return;
  if (!datos) {
    showMsg("Espera a que termine de cargar el grupo antes de guardar.", false);
    return;
  }
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mesActual())) {
    showMsg("Selecciona un mes válido antes de guardar.", false);
    mesEl.focus();
    return;
  }

  const valid = [gridRegulares, gridPublicadores].every(grid => CustomControls.validate(grid));
  if (!valid) {
    showMsg("Ingresa un número entero igual o mayor que cero en los campos numéricos.", false);
    return;
  }
  const items = [];
  [gridRegulares, gridPublicadores].forEach(function (grid) {
    grid.getValue().filter(row => row._reportUpdated).forEach(function (row) {
      items.push({
        nombre: row.nombre,
        seccion: row.seccion,
        predico: !!Number(row.predico || 0),
        cursos: Number(row.cursos || 0),
        horas: Number(row.horas || 0),
        notas: row.notas || "",
        horasSS: Number(row.horasSS || 0),
        auxiliar: !!Number(row.auxiliar || 0),
      });
    });
  });
  if (!items.length) {
    showMsg("No se ha modificado ningún informe.", false);
    return;
  }
  guardando = true;
  guardarBtn.disabled = true;
  guardarBtn.textContent = "Guardando…";
  if (backendMode === "iframe") {
    const sent = sendFallbackMessage({
      accion: "saveData",
      grupo: grupoActual(),
      mes: mesActual() + "-01",
      items
    });
    if (!sent) {
      guardando = false;
      guardarBtn.textContent = "Guardar informes";
      guardarBtn.disabled = false;
    }
    return;
  }
  try {
    const result = await saveDataToSheets(grupoActual(), mesActual() + "-01", items);
    hayCambiosSinGuardar = false;
    msgGuardarEl.textContent = "";
    const loaded = await cargar({ preserveMessage: true });
    if (loaded) {
      showMsg(`Guardado: ${result.actualizados} actualizados, ${result.creados} nuevos en ${nombreMes(result.mes)}.`, true);
    }
  } catch (error) {
    showMsg("Error al guardar: " + error.message, false);
  } finally {
    guardando = false;
    guardarBtn.textContent = "Guardar informes";
    guardarBtn.disabled = !datos;
  }
}
function init(cantGrupos, gruposReportados) {
  const options = [];
  for (let i = 1; i <= cantGrupos; i++) {
    options.push({ value: i, text: "Grupo " + i });
  }
  grupoEl.setOptions(options);
  document.getElementById("grupos-reportados").textContent = gruposReportados;
  const grupoGuardado = localStorage.getItem("grupo");
  if (grupoGuardado) grupoEl.setValue(grupoGuardado);

  if (grupoFijo && grupoFijo >= 1 && grupoFijo <= cantGrupos) {
    document.getElementById("grupo-wrap").style.display = "none";
    document.getElementById("grupo-fijo").style.display = "";
    document.getElementById("grupo-fijo").textContent = " - Grupo " + grupoFijo;
  } else {
    document.getElementById("grupo-wrap").style.display = "";
  }
  if (!interfazInicializada) {
    interfazInicializada = true;
    mesEl.addEventListener("change", cambiarPeriodo);
    grupoEl.addEventListener("change", cambiarPeriodo);
    volverMesEl.addEventListener("click", function () {
      mesEl.setValue(mesAnterior());
      cambiarPeriodo();
    });
    guardarBtn.addEventListener("click", guardar);
  }
  googleAuthWrap.hidden = backendMode === "sheets";
  if (datos && hayCambiosSinGuardar) {
    loaderEl.hidden = true;
    informesEl.hidden = false;
    guardarBtn.disabled = false;
    grupoEl.disabled = false;
    mesEl.disabled = false;
    volverMesEl.disabled = false;
    return;
  }
  cargar();
}

function restoreAccessToken() {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY) || "null");
  } catch (error) {
    console.warn("No se pudo leer el token guardado de Google.", error);
    return false;
  }
  if (!saved || typeof saved.token !== "string" || !saved.token ||
      !Number.isFinite(saved.expiresAt) || saved.expiresAt <= Date.now() + 30000) {
    if (saved) clearStoredAccessToken();
    return false;
  }
  accessToken = saved.token;
  accessTokenExpiresAt = saved.expiresAt;
  return true;
}

function persistAccessToken(token, expiresAt) {
  accessToken = token;
  accessTokenExpiresAt = expiresAt;
  try {
    localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, JSON.stringify({ token, expiresAt }));
    return true;
  } catch (error) {
    console.warn("No se pudo guardar el token de Google en localStorage.", error);
    return false;
  }
}

function clearStoredAccessToken() {
  accessToken = null;
  accessTokenExpiresAt = 0;
  try {
    localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
  } catch (error) {
    console.warn("No se pudo borrar el token guardado de Google.", error);
  }
}

function useSharedBackend() {
  backendMode = "iframe";
  googleAuthWrap.hidden = false;
  if (!googleSheetsBackend.getAttribute("src")) {
    googleSheetsBackend.src = googleSheetsBackend.dataset.src;
  }
}

function sendFallbackMessage(message) {
  if (!fallbackReady || !fallbackOrigin) {
    showMsg("El acceso compartido aún se está iniciando. Inténtalo de nuevo en unos segundos.", false);
    return false;
  }
  fallbackWindow.postMessage(message, fallbackOrigin);
  return true;
}

function handleFallbackMessage(event) {
  if (fallbackWindow && event.source !== fallbackWindow) return;
  let hostname;
  try {
    hostname = new URL(event.origin).hostname;
  } catch {
    return;
  }
  if (hostname !== "script.google.com" && !hostname.endsWith(".googleusercontent.com")) return;
  if (!event.data || !event.data.accion) return;

  fallbackWindow = event.source;
  fallbackOrigin = event.origin;
  fallbackReady = true;
  switch (event.data.accion) {
    case "inicio":
      if (event.data.success) {
        backendMode = "iframe";
        init(event.data.cantGrupos, event.data.gruposReportados);
      } else {
        loaderEl.hidden = true;
        showMsg("Error al iniciar: " + (event.data.error?.message || "Error desconocido"), false);
        grupoEl.disabled = false;
        mesEl.disabled = false;
        volverMesEl.disabled = false;
      }
      break;
    case "getData":
      if (event.data.success) {
        render(event.data.data);
        periodoCargado = { grupo: grupoActual(), mes: mesActual() };
        hayCambiosSinGuardar = false;
        msgGuardarEl.textContent = "";
        actualizarHintMes();
        msgEl.textContent = "";
      } else {
        showMsg("Error al cargar: " + (event.data.error?.message || "Error desconocido"), false);
      }
      loaderEl.hidden = true;
      guardarBtn.disabled = !datos || guardando;
      grupoEl.disabled = false;
      mesEl.disabled = false;
      volverMesEl.disabled = false;
      break;
    case "saveData":
      guardando = false;
      if (event.data.success) {
        hayCambiosSinGuardar = false;
        msgGuardarEl.textContent = "";
        showMsg(`Guardado: ${event.data.data.actualizados} actualizados, ${event.data.data.creados} nuevos en ${nombreMes(event.data.data.mes)}.`, true);
        cargar();
      } else {
        showMsg("Error al guardar: " + (event.data.error?.message || "Error desconocido"), false);
      }
      guardarBtn.textContent = "Guardar informes";
      guardarBtn.disabled = !datos;
      break;
    default:
      console.warn("Opción desconocida:", event.data.accion);
  }
}

async function conectarGoogle() {
  if (!GOOGLE_OAUTH_CLIENT_ID) {
    showMsg("Configura GOOGLE_OAUTH_CLIENT_ID en index.js para habilitar el acceso.", false);
    return;
  }
  if (!window.google?.accounts?.oauth2) {
    showMsg("No se pudo cargar el servicio de autenticación de Google.", false);
    return;
  }

  googleAuthButton.disabled = true;
  showMsg("Conectando con Google Sheets…", true);
  try {
    const persisted = await new Promise((resolve, reject) => {
      const tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: GOOGLE_OAUTH_CLIENT_ID,
        scope: SHEETS_SCOPE,
        callback: response => {
          if (response.error) {
            reject(new Error(response.error_description || response.error));
            return;
          }
          const expiresAt = Date.now() + Number(response.expires_in || 3600) * 1000;
          const persisted = persistAccessToken(response.access_token, expiresAt);
          resolve(persisted);
        },
        error_callback: error => reject(new Error(error.message || "No se pudo iniciar OAuth."))
      });
      tokenClient.requestAccessToken({ prompt: "select_account" });
    });
    const groupValues = await getSheetValues("Grupos!D1:D2");
    const cantGrupos = Number(groupValues[0]?.[0]) || 0;
    if (!Number.isInteger(cantGrupos) || cantGrupos < 1) {
      throw new Error("No se pudo leer una cantidad válida de grupos desde la hoja.");
    }
    backendMode = "sheets";
    init(cantGrupos, groupValues[1]?.[0] ?? "");
    showMsg(persisted ? "" : "Google se conectó, pero el token no pudo guardarse en este navegador.", persisted);
  } catch (error) {
    useSharedBackend();
    showMsg("No se pudo conectar con Google Sheets: " + error.message, false);
  } finally {
    googleAuthButton.disabled = false;
  }
}

window.addEventListener("message", handleFallbackMessage);

googleAuthMenuButton.addEventListener("click", () => {
  const isOpen = googleAuthMenuButton.getAttribute("aria-expanded") === "true";
  googleAuthMenu.hidden = isOpen;
  googleAuthMenuButton.setAttribute("aria-expanded", String(!isOpen));
});
document.addEventListener("click", event => {
  if (!googleAuthWrap.contains(event.target)) {
    googleAuthMenu.hidden = true;
    googleAuthMenuButton.setAttribute("aria-expanded", "false");
  }
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !googleAuthMenu.hidden) {
    googleAuthMenu.hidden = true;
    googleAuthMenuButton.setAttribute("aria-expanded", "false");
    googleAuthMenuButton.focus();
  }
});

if (GOOGLE_OAUTH_CLIENT_ID) {
  googleAuthButton.addEventListener("click", conectarGoogle);
  if (restoreAccessToken()) {
    backendMode = "sheets";
    googleAuthWrap.hidden = true;
    (async function iniciarConTokenGuardado() {
      try {
        const groupValues = await getSheetValues("Grupos!D1:D2");
        const cantGrupos = Number(groupValues[0]?.[0]) || 0;
        if (!Number.isInteger(cantGrupos) || cantGrupos < 1) {
          throw new Error("No se pudo leer una cantidad válida de grupos desde la hoja.");
        }
        init(cantGrupos, groupValues[1]?.[0] ?? "");
      } catch (error) {
        clearStoredAccessToken();
        useSharedBackend();
        showMsg("No se pudo reutilizar la sesión de Google. Se usará el acceso compartido.", true);
      }
    })();
  } else {
    useSharedBackend();
  }
} else {
  googleAuthButton.disabled = true;
  useSharedBackend();
}
