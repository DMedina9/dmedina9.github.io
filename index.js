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
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[c];
  });
}
function whatsAppMessage(p) {
  return encodeURIComponent(`Hola hermano(a) ${p.nombre.split(" ")[0]}, buen día!
Me puede mandar su informe de ${nombreMes(mesActual())}, por favor?
Saludos!`);
}
function pubHtml(p, seccion, idx) {
  const id = seccion + "-" + idx;
  const badge = p.yaRegistrado ? '<span class="badge">Ya registrado</span>' : "";
  const lnkWhatsApp = p.movil
    ? `<a class="btn-whatsapp-inline" rel="noopener noreferrer" target="_blank"
        style="display:${p.predico ? "none" : "inline-flex"};"
        href="https://wa.me/${p.movil}?text=${whatsAppMessage(p)}">
        ${whatsAppIcon}
        ${p.movil}
    </a>`
    : "";
  let html = `<div class="pub ${p.estatus || ""}" data-seccion="${seccion}" data-nombre="${esc(p.nombre)}">
    <div class="pub-head">
        <span class="pub-name">${esc(p.nombre)}</span>
    ${badge}
    </div>
    <div class="pub-sub">
        <cc-checkbox class="predico" name="predico" id="predico-${id}" value="${p.predico ? 1 : 0}"'>Predicó en el mes</cc-checkbox>
        ${lnkWhatsApp}
    </div>
    <div class="fields" style="display:${p.predico ? "block" : "none"}">`;
  if (seccion === "publicador") {
    html += `<cc-checkbox class="auxiliar" name="auxiliar" id="auxiliar-${id}" value="${p.auxiliar ? 1 : 0}"'>Precursor auxiliar</cc-checkbox>`;
  }
  html += `<div class="grid">
    <div class="field">
        <label for="cursos-${id}">Cursos bíblicos</label>
        <cc-number name="cursos" id="cursos-${id}" class="cursos" min="0" inputmode="numeric" value="${p.cursos || 0}"></cc-number>
    </div>
    <div class="field horas-wrap" style="display:${seccion === "regular" || p.auxiliar ? "block" : "none"}">
        <label for="horas-${id}">Horas</label>
        <cc-number name="horas" id="horas-${id}" class="horas" min="0" inputmode="numeric" value="${p.horas || 0}"></cc-number>
    </div>`;
  if (seccion === "regular") {
    html += `
    <div class="field">
        <label for="horasSS-${id}">Horas Servicio Sagrado</label>
        <div class="tooltip-box">
        <cc-number name="horasSS" id="horasSS-${id}" class="horasSS" min="0" inputmode="numeric" value="${p.horasSS || 0}" class="tooltip-trigger"></cc-number>
        <div class="tooltip-text">Entre las asignaciones aprobadas figuran:
            participar en proyectos de construcción,
            en el trabajo previo y posterior a las asambleas de circuito y regionales, o en labores de socorro;
            colaborar con los Comités de Enlace con los Hospitales y Grupos de Visita a Pacientes
            y con el trabajo en los Salones de Asambleas
            y en las reuniones que tienen lugar en las cárceles.
            También incluye colaborar con Betel como
            voluntario temporal,
            voluntario externo,
            voluntario a distancia,
            asesor de Betel,
            ser representante del Departamento Local de Diseño y Construcción en el campo o
            capacitador de mantenimiento, etc.
        </div>
        </div>
        <div class="hint">Las horas acreditadas se calculan sobre un máximo combinado de 55 horas.</div>
    </div>`;
  }
  html += `</div>
        <div class="field" style="margin-top:10px">
            <label for="notas-${id}">Notas</label>
            <cc-textarea name="notas" id="notas-${id}" class="notas" placeholder="Notas del informe">${esc(p.notas || "")}</cc-textarea>
        </div>
        </div>
    </div>`;
  return html;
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
  let html = `<div class="summary" aria-label="Resumen del grupo">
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
    </div>`;
  html += `<h2>⭐ Precursores Regulares (${d.regulares.length || 0})</h2>`;
  if (!d.regulares.length)
    html += '<p class="hint">No hay precursores regulares en este grupo.</p>';
  d.regulares.forEach(function (p, i) {
    html += pubHtml(p, "regular", i);
  });
  html += `<h2>📚 Publicadores (${d.publicadores.length || 0})</h2>`;
  if (!d.publicadores.length)
    html += '<p class="hint">No hay publicadores en este grupo.</p>';
  d.publicadores.forEach(function (p, i) {
    html += pubHtml(p, "publicador", i);
  });
  document.getElementById("contenido").innerHTML = html;
  bindCards();
}
function bindCards() {
  document.querySelectorAll(".pub").forEach(function (card) {
    const pred = card.querySelector(".predico");
    const fields = card.querySelector(".fields");
    const movil = card.querySelector(".btn-whatsapp-inline");
    pred.addEventListener("change", function () {
      fields.style.display = pred.getValue() == 1 ? "block" : "none";
      if (movil)
        movil.style.display = pred.getValue() == 1 ? "none" : "inline-flex";
      marcarCambios();
      card.setAttribute("data-updated", true);
      card.classList.remove("Inactivo");
    });
    card.addEventListener("input", () => {
      marcarCambios();
      card.setAttribute("data-updated", true);
    });
    const aux = card.querySelector(".auxiliar");
    if (aux) {
      const hw = card.querySelector(".horas-wrap");
      aux.addEventListener("change", function () {
        if (hw) hw.style.display = aux.getValue() == 1 ? "block" : "none";
        marcarCambios();
        card.setAttribute("data-updated", true);
      });
    }
    const notas = card.querySelector(".notas");
    const horasSS = card.querySelector(".horasSS");
    const horas = card.querySelector(".horas");
    function actualizarNotasHorasSS() {
      const ss = Math.max(0, parseInt(horasSS.getValue(), 10) || 0);
      const servicio = Math.max(
        0,
        parseInt(horas ? horas.getValue() : 0, 10) || 0,
      );
      const acreditadas = Math.max(0, Math.min(55 - servicio, ss));
      notas.setValue(
        "S. S. " + ss + " hrs. Acreditadas: " + acreditadas + " hrs.",
      );
    }
    if (horasSS) {
      horasSS.addEventListener("input", actualizarNotasHorasSS);
    }
    if (horas) {
      horas.addEventListener("input", function () {
        if (horasSS && notas.getValue().indexOf("S. S. ") === 0)
          actualizarNotasHorasSS();
      });
    }
  });
}
function cargar() {
  datos = null;
  guardarBtn.disabled = true;
  grupoEl.disabled = true;
  mesEl.disabled = true;
  volverMesEl.disabled = true;
  document.getElementById("contenido").innerHTML = '<div class="loader"></div>';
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

  let valid = true;
  document.querySelectorAll(".pub[data-updated]").forEach(function (card) {
    valid = valid && CustomControls.validate(card);
  });
  if (!valid) {
    showMsg("Ingresa un número entero igual o mayor que cero en los campos numéricos.", false);
    return;
  }
  const items = [];
  document.querySelectorAll(".pub[data-updated]").forEach(function (card) {
    const values = CustomControls.serialize(card);
    items.push({
      nombre: card.getAttribute("data-nombre"),
      seccion: card.getAttribute("data-seccion"),
      predico: !!Number(values.predico || 0),
      cursos: Number(values.cursos || 0),
      horas: Number(values.horas || 0),
      notas: values.notas || "",
      horasSS: Number(values.horasSS || 0),
      auxiliar: !!Number(values.auxiliar || 0),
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
