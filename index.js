import { CustomControls } from "./custom-controls/src/custom-controls.js";

let datos = null;
let periodoCargado = null;
let hayCambiosSinGuardar = false;
let guardando = false;
let sourceWindow = null;
let origin = null;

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
function cargar() {
  datos = null;
  guardarBtn.disabled = true;
  grupoEl.disabled = true;
  mesEl.disabled = true;
  volverMesEl.disabled = true;
  loaderEl.hidden = false;
  informesEl.hidden = true;
  msgEl.textContent = "";

  sourceWindow.postMessage(
    { accion: "getData", grupo: grupoActual(), mes: mesActual() + "-01" },
    origin,
  );
}
function guardar() {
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
  sourceWindow.postMessage({
    accion: "saveData",
    grupo: grupoActual(),
    mes: mesActual() + "-01",
    items
  }, origin);
}
function init(cantGrupos) {
  const options = [];
  for (let i = 1; i <= cantGrupos; i++) {
    options.push({ value: i, text: "Grupo " + i });
  }
  grupoEl.setOptions(options);
  const grupoGuardado = localStorage.getItem("grupo");
  if (grupoGuardado) grupoEl.setValue(grupoGuardado);

  if (grupoFijo && grupoFijo >= 1 && grupoFijo <= cantGrupos) {
    document.getElementById("grupo-wrap").style.display = "none";
    document.getElementById("grupo-fijo").style.display = "";
    document.getElementById("grupo-fijo").textContent = " - Grupo " + grupoFijo;
  } else {
    document.getElementById("grupo-wrap").style.display = "";
  }
  mesEl.addEventListener("change", cambiarPeriodo);
  grupoEl.addEventListener("change", cambiarPeriodo);
  volverMesEl.addEventListener("click", function () {
    mesEl.setValue(mesAnterior());
    cambiarPeriodo();
  });
  guardarBtn.disabled = true;
  guardarBtn.addEventListener("click", guardar);
  cargar();
}

window.addEventListener("message", function (event) {
  // Por seguridad, verifica que el mensaje venga de Google
  if (
    !(
      event.origin.includes("googleusercontent.com") ||
      event.origin.includes("https://google.com")
    )
  )
    return;

  sourceWindow = event.source;
  origin = event.origin;
  if (event.data && event.data.accion) {
    switch (event.data.accion) {
      case "inicio":
        if (event.data.success) {
          init(event.data.cantGrupos);
          document.getElementById("grupos-reportados").textContent = event.data.gruposReportados;
        } else {
          showMsg("Error al iniciar: " + (event.data.error.message || "Error desconocido"), false);
          grupoEl.disabled = false;
          mesEl.disabled = false;
          volverMesEl.disabled = false;
          return;
        }
        break;
      case "getData":
        if (event.data.success) {
          render(event.data.data);
          periodoCargado = { grupo: grupoActual(), mes: mesActual() };
          hayCambiosSinGuardar = false;
          msgGuardarEl.textContent = "";
          actualizarHintMes();
        } else {
          showMsg("Error al cargar: " + (event.data.error.message || "Error desconocido"), false);
        }
        guardarBtn.disabled = false;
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
          showMsg("Error al guardar: " + (event.data.error.message || "Error desconocido"), false);
        }
        guardarBtn.textContent = "Guardar informes";
        guardarBtn.disabled = false;
        break;
      default:
        console.warn("Opción desconocida:", event.data.accion);
    }
  }
});
