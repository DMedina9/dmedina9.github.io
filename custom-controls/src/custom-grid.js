import { CustomControl } from "./custom-control.js";

const isBooleanColumn = column => column?.type === "checkbox" || column?.type === "toggle";
const MIN_COLUMN_WIDTH = 84;

/**
 * Grid HTML nativo. El hidden siempre contiene TODOS los registros,
 * independientemente de filtros, ordenamiento o página actual.
 *
 * Atributos:
 *  actions="add,delete" | "none"
 *  sortable, filterable, pageable, editable
 *  page-size="10"
 *  selection-mode="none|single|multiple"
 *
 * API adicional:
 *  setColumns(), setValue(), addRow(), deleteRow(), deleteSelected(),
 *  setActions(), setOptions(), setPage(), updateRow(), getSelectedRows(), clearSelection()
 */
export class CCGrid extends CustomControl {
    static get observedAttributes() {
        return [...super.observedAttributes,
            "actions", "sortable", "filterable", "pageable", "editable",
            "page-size", "selection-mode"];
    }

    constructor() {
        super();
        this.columns = [];
        this._rows = [];
        this._selected = new Set();
        this._sort = [];
        this._filters = {};
        this._search = "";
        this._page = 1;
        this._pageSize = 10;
        this._actions = { add: false, delete: false };
        this._optionsInitialized = false;
        this._columnWidths = new Map();
        this._columnResize = null;
        this._suppressHeaderClick = false;
        // Estado visual calculado por fila/columna; no se mezcla con los datos serializados.
        this._dependencyState = new WeakMap();
    }

    connectedCallback() {
        super.connectedCallback();
        if (!this._optionsInitialized) {
            this._optionsInitialized = true;
            this._readAttributes();
            this._renderView();
        }
    }

    attributeChangedCallback(name, oldValue, newValue) {
        super.attributeChangedCallback(name, oldValue, newValue);
        if (oldValue === newValue || !this._initialized) return;
        if (["actions", "sortable", "filterable", "pageable", "editable", "page-size", "selection-mode"].includes(name)) {
            this._readAttributes();
            this._renderView();
        }
    }

    _readAttributes() {
        const actions = (this.getAttribute("actions") || "").toLowerCase();
        this._actions = {
            add: actions.split(/[\s,]+/).includes("add"),
            delete: actions.split(/[\s,]+/).includes("delete")
        };
        this.sortable = this.hasAttribute("sortable");
        this.filterable = this.hasAttribute("filterable");
        this.pageable = this.hasAttribute("pageable");
        this.editable = this.hasAttribute("editable");
        this._pageSize = Math.max(1, Number(this.getAttribute("page-size")) || 10);
        this.selectionMode = this.getAttribute("selection-mode") || "none";
        if (!["none", "single", "multiple"].includes(this.selectionMode)) this.selectionMode = "none";
    }

    render() {
        this.shadowRoot.innerHTML = `<style>
            :host { display:block; min-width:0; color:var(--cc-text, #172033); }
            * { box-sizing:border-box; }
            .grid-toolbar { display:flex; flex-wrap:wrap; align-items:center; gap:.5rem; margin-bottom:.55rem; }
            .grid-search { flex:1 1 12rem; min-width:9rem; max-width:24rem; padding:var(--cc-grid-search-padding, .45rem .6rem); border:1px solid var(--cc-control-border, #cbd5e1); border-radius:var(--cc-grid-search-radius, .35rem); background:var(--cc-input-bg, #fff); color:var(--cc-text, #172033); font:inherit; }
            .grid-wrap { width:100%; overflow:auto; border:1px solid var(--cc-grid-border, #d5dbe5); border-radius:var(--cc-grid-border-radius, .4rem); }
            table { width:100%; border-collapse:collapse; font:inherit; }
            table.resizing-columns { table-layout:fixed; }
            th, td { padding:var(--cc-grid-cell-padding, .45rem .6rem); border-bottom:1px solid var(--cc-grid-row-border, #e2e8f0); text-align:left; vertical-align:middle; }
            th { position:relative; background:var(--cc-grid-header-bg, #f1f5f9); color:var(--cc-grid-header-text, #172033); font-weight:600; white-space:nowrap; }
            td[hidden] { display:table-cell; visibility:hidden; }
            th[data-sort] { cursor:pointer; user-select:none; }
            th[data-sort]:hover { background:var(--cc-grid-header-hover-bg, #e8eef6); }
            .column-label { display:flex; align-items:center; min-width:0; padding-right:8px; }
            .column-title { flex:0 1 auto; min-width:0; overflow:hidden; text-overflow:ellipsis; }
            .sort-indicator { flex:none; margin-left:auto; }
            .column-resizer {
                position:absolute;
                z-index:1;
                top:0;
                right:0;
                width:8px;
                height:100%;
                cursor:col-resize;
                touch-action:none;
                user-select:none;
            }
            .column-resizer::after {
                content:"";
                position:absolute;
                top:20%;
                bottom:20%;
                left:3px;
                width:2px;
                border-radius:2px;
                background:transparent;
            }
            .column-resizer:hover::after, .column-resizer:focus-visible::after { background:var(--cc-grid-resizer, #64748b); }
            .column-resizer:focus-visible { outline:2px solid var(--cc-focus, #60a5fa); outline-offset:-2px; }
            table.is-column-resizing, table.is-column-resizing * { cursor:col-resize !important; user-select:none; }
            .filter-row th { padding:.3rem; background:var(--cc-grid-filter-bg, #f8fafc); }
            .column-filter { width:100%; min-width:4.5rem; padding:.35rem; border:1px solid var(--cc-grid-border, #d5dbe5); border-radius:var(--cc-grid-filter-radius, .25rem); background:var(--cc-input-bg, #fff); color:var(--cc-text, #172033); font:inherit; }
            td input.cell-editor, td select.cell-editor, td textarea.cell-editor { width:100%; min-width:4rem; padding:.35rem; border:1px solid transparent; border-radius:var(--cc-grid-cell-radius, .2rem); background:transparent; color:inherit; font:inherit; }
            td textarea.cell-editor { min-height:4rem; resize:vertical; text-align:left; }
            td input.cell-editor[type=checkbox] { width:auto; min-width:1rem; accent-color:var(--cc-checkbox-accent, auto); }
            td input[type=number].cell-editor {
                text-align:right;
            }
            td input.cell-editor:focus, td select.cell-editor:focus, td textarea.cell-editor:focus { border-color:var(--cc-focus, #60a5fa); outline:0; background:var(--cc-input-bg, #fff); color:var(--cc-text, #172033); }
            td input.cell-editor.cc-toggle-editor {
                appearance:none;
                position:relative;
                flex:none;
                width:var(--cc-toggle-width, 2.5rem);
                min-width:var(--cc-toggle-width, 2.5rem);
                height:var(--cc-toggle-height, 1.4rem);
                margin:0;
                padding:0;
                border:1px solid var(--cc-toggle-off-border, #94a3b8);
                border-radius:999px;
                background:var(--cc-toggle-off-bg, #cbd5e1);
                cursor:pointer;
                transition:background .15s, border-color .15s;
            }
            td input.cell-editor.cc-toggle-editor::before {
                content:"";
                position:absolute;
                top:50%;
                left:var(--cc-toggle-thumb-offset, .15rem);
                width:var(--cc-toggle-thumb-size, 1rem);
                height:var(--cc-toggle-thumb-size, 1rem);
                border-radius:50%;
                background:var(--cc-toggle-thumb-bg, #fff);
                box-shadow:var(--cc-toggle-thumb-shadow, 0 1px 2px rgb(15 23 42 / 25%));
                transform:translateY(-50%);
                transition:transform .15s;
            }
            td input.cell-editor.cc-toggle-editor:checked { border-color:var(--cc-toggle-on-border, #2563eb); background:var(--cc-toggle-on-bg, #2563eb); }
            td input.cell-editor.cc-toggle-editor:checked::before { transform:translate(var(--cc-toggle-checked-translate, 1.05rem), -50%); }
            td input.cell-editor.cc-toggle-editor:focus-visible { outline:2px solid var(--cc-focus, #60a5fa); outline-offset:2px; }
            .actions-cell, .selection-cell { width:1%; white-space:nowrap; }
            button, select { cursor:pointer; padding:var(--cc-button-padding, .4rem .65rem); border:1px solid var(--cc-button-border, #cbd5e1); border-radius:var(--cc-button-border-radius, .3rem); background:var(--cc-button-bg, #fff); color:var(--cc-button-text, #172033); font:inherit; }
            button:disabled, select:disabled { opacity:var(--cc-grid-disabled-opacity, .5); cursor:not-allowed; }
            .danger { color:var(--cc-danger, #b91c1c); }
            .grid-footer { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:.5rem; padding:.6rem 0 0; }
            .pagination { display:flex; align-items:center; gap:.35rem; }
            .pagination[hidden] { display:none !important; }
            .status { color:var(--cc-grid-label, #64748b); font-size:.9em; }
            .empty { padding:1.2rem; text-align:center; color:var(--cc-grid-label, #64748b); }
            :host([disabled]) button, :host([disabled]) input, :host([disabled]) select, :host([disabled]) textarea,
            :host([data-cc-dependency-disabled]) button, :host([data-cc-dependency-disabled]) input,
            :host([data-cc-dependency-disabled]) select, :host([data-cc-dependency-disabled]) textarea {
                pointer-events:none;
                opacity:var(--cc-grid-host-disabled-opacity, .55);
            }
            @media(max-width:520px) { .grid-footer { align-items:flex-start; flex-direction:column; } }

            /* En móvil cada registro se presenta como una tarjeta independiente. */
            @media(max-width:640px) {
                .grid-wrap { overflow:visible; border:0; border-radius:0; }
                table, tbody { display:block; width:100%; }
                table.resizing-columns { width:100% !important; table-layout:auto; }
                table.resizing-columns colgroup { display:none; }
                thead { display:none; }
                .column-resizer { display:none; }
                tbody { display:grid; gap:.75rem; }
                tbody tr[data-index] {
                    display:grid;
                    grid-template-columns:minmax(0, 1fr) minmax(0, 1fr);
                    gap:.15rem .85rem;
                    padding:.65rem .8rem;
                    border:1px solid var(--cc-grid-card-border, #dbe2ea);
                    border-radius:var(--cc-grid-card-radius, .65rem);
                    background:var(--cc-grid-card-bg, #fff);
                    box-shadow:var(--cc-grid-card-shadow, 0 1px 2px rgb(15 23 42 / 5%));
                }
                tbody tr[data-index] td {
                    display:flex;
                    align-items:flex-start;
                    justify-content:space-between;
                    gap:.6rem;
                    min-width:0;
                    padding:.45rem 0;
                    border:0;
                    border-bottom:1px solid var(--cc-grid-cell-border, #eef2f6);
                    overflow-wrap:anywhere;
                    text-align:right;
                }
                tbody tr[data-index] td[hidden] { display:none !important; }
                tbody tr[data-index] td::before {
                    content:attr(data-label);
                    flex:0 0 auto;
                    max-width:48%;
                    color:var(--cc-grid-label, #64748b);
                    font-size:.82em;
                    font-weight:600;
                    text-align:left;
                }
                tbody tr[data-index] td:last-child { border-bottom:0; }
                tbody tr[data-index] td.selection-cell,
                tbody tr[data-index] td.actions-cell {
                    grid-column:1 / -1;
                    justify-content:flex-start;
                    align-items:center;
                    text-align:left;
                }
                tbody tr[data-index] td.selection-cell::before { content:"Seleccionar"; }
                tbody tr[data-index] td.actions-cell::before { content:"Acciones"; }
                tbody tr[data-index] td.selection-cell input { margin:0; }
                tbody tr[data-index] td.actions-cell button { margin-left:auto; }
                td input.cell-editor, td select.cell-editor, td textarea.cell-editor {
                    flex:1 1 auto;
                    width:1%;
                    min-width:0;
                    max-width:65%;
                    padding:.35rem .4rem;
                    border-color:var(--cc-grid-card-border, #dbe2ea);
                    background:var(--cc-input-bg, #fff);
                    text-align:left;
                }
                td input.cell-editor.cc-toggle-editor {
                    flex:none;
                    width:var(--cc-toggle-width, 2.5rem);
                    min-width:var(--cc-toggle-width, 2.5rem);
                    max-width:none;
                    height:var(--cc-toggle-height, 1.4rem);
                    padding:0;
                    border-color:var(--cc-toggle-off-border, #94a3b8);
                    background:var(--cc-toggle-off-bg, #cbd5e1);
                }
                td input.cell-editor.cc-toggle-editor:checked { border-color:var(--cc-toggle-on-border, #2563eb); background:var(--cc-toggle-on-bg, #2563eb); }
                tbody tr:has(td.empty) { display:block; }
                tbody tr td.empty { display:block; text-align:center; }
                tbody tr td.empty::before { content:none; }
                .grid-search { max-width:none; flex-basis:100%; }
                .grid-toolbar > button { flex:1 1 auto; }
                .actions-cell, .selection-cell { width:inherit; }
            }
            @media(max-width:550px) {
                tbody tr[data-index] { grid-template-columns:minmax(0, 1fr); }
                tbody tr[data-index] td { grid-column:1 / -1; }
            }
        </style>
        <div class="grid-toolbar">
            <input class="grid-search" type="search" placeholder="Buscar..." aria-label="Buscar en la tabla">
            <button type="button" class="add-button">Agregar</button>
            <button type="button" class="delete-selected danger">Eliminar seleccionados</button>
        </div>
        <div class="grid-wrap"><table>
            <thead></thead><tbody></tbody>
        </table></div>
        <div class="grid-footer">
            <span class="status" aria-live="polite"></span>
            <div class="pagination">
                <label>Filas:
                    <select class="page-size"><option>5</option><option selected>10</option><option>20</option><option>50</option><option>100</option></select>
                </label>
                <button type="button" class="first-page" aria-label="Primera página">«</button>
                <button type="button" class="prev-page" aria-label="Página anterior">‹</button>
                <span class="page-label"></span>
                <button type="button" class="next-page" aria-label="Página siguiente">›</button>
                <button type="button" class="last-page" aria-label="Última página">»</button>
            </div>
        </div>`;

        this._thead = this.shadowRoot.querySelector("thead");
        this._tbody = this.shadowRoot.querySelector("tbody");
        this._table = this.shadowRoot.querySelector("table");
        this._gridWrap = this.shadowRoot.querySelector(".grid-wrap");
        this._searchInput = this.shadowRoot.querySelector(".grid-search");
        this._status = this.shadowRoot.querySelector(".status");
        this._pageLabel = this.shadowRoot.querySelector(".page-label");
        this._pageSizeSelect = this.shadowRoot.querySelector(".page-size");

        this._searchInput.addEventListener("input", () => {
            this._search = this._searchInput.value.trim().toLocaleLowerCase();
            this._page = 1;
            this._renderView();
        });
        this._pageSizeSelect.addEventListener("change", () => {
            this._pageSize = Number(this._pageSizeSelect.value) || 10;
            this._page = 1;
            this._renderView();
        });
        this.shadowRoot.querySelector(".add-button").addEventListener("click", () => this.addRow());
        this.shadowRoot.querySelector(".delete-selected").addEventListener("click", () => this.deleteSelected());
        this.shadowRoot.querySelector(".first-page").addEventListener("click", () => this.setPage(1));
        this.shadowRoot.querySelector(".prev-page").addEventListener("click", () => this.setPage(this._page - 1));
        this.shadowRoot.querySelector(".next-page").addEventListener("click", () => this.setPage(this._page + 1));
        this.shadowRoot.querySelector(".last-page").addEventListener("click", () => this.setPage(this.getPageCount()));

        this._thead.addEventListener("click", event => {
            if (this._suppressHeaderClick) {
                this._suppressHeaderClick = false;
                return;
            }
            if (event.target.closest(".column-resizer")) return;
            const th = event.target.closest("th[data-sort]");
            if (th && this.sortable) this.sortBy(th.dataset.sort, event.shiftKey);
        });
        this._thead.addEventListener("pointerdown", event => this._startColumnResize(event));
        this._thead.addEventListener("pointermove", event => this._moveColumnResize(event));
        this._thead.addEventListener("pointerup", event => this._endColumnResize(event));
        this._thead.addEventListener("pointercancel", event => this._endColumnResize(event));
        this._thead.addEventListener("lostpointercapture", event => this._endColumnResize(event));
        this._thead.addEventListener("keydown", event => {
            this._resizeColumnByKeyboard(event);
            if (event.target.closest(".column-resizer")) return;
            const th = event.target.closest("th[data-sort]");
            if (th && ["Enter", " "].includes(event.key)) {
                event.preventDefault();
                const field = th.dataset.sort;
                this.sortBy(field, event.shiftKey);
                [...this._thead.querySelectorAll("th[data-sort]")]
                    .find(item => item.dataset.sort === field)
                    ?.focus();
            }
        });
        this._thead.addEventListener("input", event => {
            const input = event.target.closest("[data-filter]");
            if (!input) return;
            this._filters[input.dataset.filter] = input.value.toLocaleLowerCase();
            this._page = 1;
            this._renderBody();
        });
        this._tbody.addEventListener("input", event => {
            const input = event.target.closest("[data-field]");
            if (!input || !this.editable || this.hasAttribute("readonly")) return;
            this._readRowsFromDOM();
            this._commitValue();
        });
        this._tbody.addEventListener("change", event => {
            const editor = event.target.closest("[data-field]");
            if (editor && this.editable && !this.hasAttribute("readonly")) {
                const index = Number(editor.closest("tr[data-index]")?.dataset.index);
                this._readRowsFromDOM();
                if (Number.isInteger(index) && this._rows[index]) {
                    this._applyDependencies(this._rows[index], index, editor.dataset.field);
                    this._commitValue();
                    this._renderBody();
                }
            }
            const checkbox = event.target.closest("[data-select-index]");
            if (checkbox) this._toggleSelection(Number(checkbox.dataset.selectIndex), checkbox.checked);
        });
        this._tbody.addEventListener("click", event => {
            const remove = event.target.closest("[data-remove-index]");
            if (remove) this.deleteRow(Number(remove.dataset.removeIndex));
        });
        this._thead.addEventListener("change", event => {
            if (event.target.matches("[data-select-all]")) {
                for (const index of this._visibleIndexes()) this._toggleSelection(index, event.target.checked, false);
                this._renderBody();
                this._emitSelectionChange();
            }
        });

        this._syncAttributes();
    }

    setColumns(columns = []) {
        this.columns = columns.map(column => ({ sortable: true, filterable: true, ...column }));
        this._initializeDependencies();
        this._renderView();
        return this;
    }

    setOptions(options = {}) {
        if (options.columns) {
            this.columns = options.columns.map(column => ({ sortable: true, filterable: true, ...column }));
            this._initializeDependencies();
        }
        for (const key of ["sortable", "filterable", "pageable", "editable"]) {
            if (key in options) this[key] = !!options[key];
        }
        if (options.pageSize) this._pageSize = Math.max(1, Number(options.pageSize));
        if (options.selectionMode) this.selectionMode = options.selectionMode;
        if (options.actions) this.setActions(options.actions);
        this._renderView();
        return this;
    }

    setActions(actions = {}) {
        if (typeof actions === "string") {
            const values = actions.toLowerCase().split(/[\s,]+/);
            actions = { add: values.includes("add"), delete: values.includes("delete") };
        }
        this._actions = { add: !!actions.add, delete: !!actions.delete };
        const tokens = Object.entries(this._actions).filter(([, enabled]) => enabled).map(([name]) => name);
        this.setAttribute("actions", tokens.join(","));
        this._renderView();
        return this;
    }

    getActions() { return { ...this._actions }; }

    _renderView() {
        if (!this._thead || !this._tbody) return;
        this._renderToolbar();
        this._renderHeader();
        this._renderBody();
        this._renderFooter();
    }

    _renderToolbar() {
        const toolbar = this.shadowRoot.querySelector(".grid-toolbar");
        this._searchInput.hidden = !this.filterable;
        toolbar.querySelector(".add-button").hidden = !this._actions.add;
        toolbar.querySelector(".delete-selected").hidden = !this._actions.delete || this.selectionMode === "none";
        toolbar.querySelector(".delete-selected").disabled = this._selected.size === 0 || this.hasAttribute("disabled") || this.hasAttribute("readonly");
    }

    _renderHeader() {
        if (this._tooltipTarget && this._thead.contains(this._tooltipTarget)) this._hideTooltip();
        const tr = document.createElement("tr");
        if (this.selectionMode !== "none") {
            const th = document.createElement("th");
            th.className = "selection-cell";
            th.dataset.resizeKey = "selection";
            if (this.selectionMode === "multiple") {
                const all = document.createElement("input");
                all.type = "checkbox";
                all.dataset.selectAll = "";
                const visible = this._visibleIndexes();
                all.checked = visible.length > 0 && visible.every(index => this._selected.has(index));
                th.appendChild(all);
            }
            tr.appendChild(th);
        }
        for (const column of this.columns) {
            const th = document.createElement("th");
            const tooltip = typeof column.tooltip === "string" ? column.tooltip.trim() : "";
            const labelElement = document.createElement("span");
            labelElement.className = "column-label";
            const titleElement = document.createElement("span");
            titleElement.className = "column-title";
            titleElement.textContent = column.text ?? column.title ?? column.field;
            labelElement.appendChild(titleElement);
            if (this.sortable && column.sortable !== false) {
                th.dataset.sort = column.field;
                const sort = this._sort.find(item => item.field === column.field);
                if (sort) {
                    const indicator = document.createElement("span");
                    indicator.className = "sort-indicator";
                    indicator.textContent = sort.direction === "asc" ? "▲" : "▼";
                    labelElement.appendChild(indicator);
                }
            }
            if (tooltip) {
                th.dataset.ccTooltip = tooltip;
                th.tabIndex = 0;
            }
            th.appendChild(labelElement);
            if (column.width) th.style.width = column.width;
            this._appendColumnResizer(th, column);
            tr.appendChild(th);
        }
        if (this._actions.delete) {
            const th = document.createElement("th");
            th.className = "actions-cell";
            th.textContent = "Acciones";
            th.dataset.resizeKey = "actions";
            tr.appendChild(th);
        }
        this._thead.replaceChildren(tr);

        if (this.filterable && this.columns.some(column => column.filterable !== false)) {
            const filterRow = document.createElement("tr");
            filterRow.className = "filter-row";
            if (this.selectionMode !== "none") filterRow.appendChild(document.createElement("th"));
            for (const column of this.columns) {
                const tooltip = typeof column.tooltip === "string" ? column.tooltip.trim() : "";
                const th = document.createElement("th");
                if (column.filterable !== false) {
                    const input = document.createElement("input");
                    input.className = "column-filter";
                    input.placeholder = "Filtrar...";
                    input.dataset.filter = column.field;
                    if (tooltip) input.dataset.ccTooltip = tooltip;
                    input.value = this._filters[column.field] || "";
                    th.appendChild(input);
                }
                filterRow.appendChild(th);
            }
            if (this._actions.delete) filterRow.appendChild(document.createElement("th"));
            this._thead.appendChild(filterRow);
        }

        const colgroup = document.createElement("colgroup");
        for (const th of tr.children) {
            const col = document.createElement("col");
            col.dataset.resizeKey = th.dataset.resizeKey;
            if (!th.dataset.resizeKey.startsWith("field:")) {
                col.style.width = th.style.width;
            }
            colgroup.appendChild(col);
        }
        this._table.querySelector("colgroup")?.remove();
        this._table.insertBefore(colgroup, this._thead);
        this._applySavedColumnWidths(tr);
        this._updateColumnResizerValues();
    }

    _appendColumnResizer(th, column) {
        const key = `field:${column.field}`;
        th.dataset.resizeKey = key;
        const label = column.text ?? column.title ?? column.field;
        const resizer = document.createElement("span");
        resizer.className = "column-resizer";
        resizer.dataset.resizeKey = key;
        resizer.setAttribute("role", "separator");
        resizer.setAttribute("aria-orientation", "vertical");
        resizer.setAttribute("aria-label", `Cambiar ancho de columna ${label}`);
        resizer.setAttribute("aria-valuemin", String(MIN_COLUMN_WIDTH));
        resizer.tabIndex = 0;
        th.appendChild(resizer);
    }

    _applySavedColumnWidths(headerRow) {
        const headers = [...headerRow.children];
        if (!headers.length || headers.some(th => !this._columnWidths.has(th.dataset.resizeKey))) {
            this._table.classList.remove("resizing-columns");
            this._table.style.width = "";
            return;
        }
        this._applyColumnWidths();
    }

    _captureColumnWidths() {
        const headerRow = this._thead.querySelector("tr");
        if (!headerRow) return;
        for (const th of headerRow.children) {
            const key = th.dataset.resizeKey;
            if (!this._columnWidths.has(key)) {
                const width = th.getBoundingClientRect().width;
                this._columnWidths.set(key, key.startsWith("field:")
                    ? Math.max(MIN_COLUMN_WIDTH, width)
                    : width);
            }
        }
        this._applyColumnWidths();
    }

    _applyColumnWidths() {
        const headerRow = this._thead.querySelector("tr");
        if (!headerRow) return;
        let totalWidth = 0;
        for (const th of headerRow.children) {
            const key = th.dataset.resizeKey;
            const width = this._columnWidths.get(key);
            if (width == null) return;
            const col = [...this._table.querySelectorAll("col")].find(item => item.dataset.resizeKey === key);
            if (col) col.style.width = `${width}px`;
            th.style.width = `${width}px`;
            totalWidth += width;
        }
        this._table.classList.add("resizing-columns");
        this._table.style.width = `${Math.max(totalWidth, this._gridWrap.clientWidth)}px`;
        this._updateColumnResizerValues();
    }

    _updateColumnResizerValues() {
        for (const resizer of this._thead.querySelectorAll(".column-resizer")) {
            const width = Math.round(resizer.parentElement.getBoundingClientRect().width);
            resizer.setAttribute("aria-valuenow", String(width));
            resizer.setAttribute("aria-valuetext", `${width} píxeles`);
        }
    }

    _startColumnResize(event) {
        const resizer = event.target.closest(".column-resizer");
        if (!resizer || event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        this._suppressHeaderClick = true;
        this._captureColumnWidths();
        const key = resizer.dataset.resizeKey;
        this._columnResize = {
            pointerId: event.pointerId,
            key,
            startX: event.clientX,
            startWidth: this._columnWidths.get(key)
        };
        this._table.classList.add("is-column-resizing");
        this._thead.setPointerCapture(event.pointerId);
    }

    _moveColumnResize(event) {
        const resize = this._columnResize;
        if (!resize || resize.pointerId !== event.pointerId) return;
        const direction = getComputedStyle(this).direction === "rtl" ? -1 : 1;
        const width = Math.max(MIN_COLUMN_WIDTH, resize.startWidth + (event.clientX - resize.startX) * direction);
        this._columnWidths.set(resize.key, width);
        this._applyColumnWidths();
    }

    _endColumnResize(event) {
        if (!this._columnResize || this._columnResize.pointerId !== event.pointerId) return;
        this._columnResize = null;
        this._table.classList.remove("is-column-resizing");
        setTimeout(() => { this._suppressHeaderClick = false; }, 0);
    }

    _resizeColumnByKeyboard(event) {
        const resizer = event.target.closest(".column-resizer");
        if (!resizer || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        this._captureColumnWidths();
        const direction = event.key === "ArrowRight" ? 1 : -1;
        const rtl = getComputedStyle(this).direction === "rtl";
        const increment = event.shiftKey ? 1 : 10;
        const width = Math.max(MIN_COLUMN_WIDTH, this._columnWidths.get(resizer.dataset.resizeKey) + direction * increment * (rtl ? -1 : 1));
        this._columnWidths.set(resizer.dataset.resizeKey, width);
        this._applyColumnWidths();
    }

    _filteredIndexes() {
        let indexes = this._rows.map((_, index) => index);
        indexes = indexes.filter(index => {
            const row = this._rows[index];
            if (this._search) {
                const matches = this.columns.some(column => String(row[column.field] ?? "").toLocaleLowerCase().includes(this._search));
                if (!matches) return false;
            }
            return Object.entries(this._filters).every(([field, filter]) =>
                !filter || String(row[field] ?? "").toLocaleLowerCase().includes(filter));
        });

        if (this._sort.length) {
            indexes.sort((a, b) => {
                for (const sort of this._sort) {
                    const column = this.columns.find(item => item.field === sort.field);
                    let av = this._rows[a][sort.field] ?? "";
                    let bv = this._rows[b][sort.field] ?? "";
                    if (column?.type === "number") {
                        av = Number(av) || 0;
                        bv = Number(bv) || 0;
                    } else {
                        av = String(av).toLocaleLowerCase();
                        bv = String(bv).toLocaleLowerCase();
                    }
                    const result = av < bv ? -1 : av > bv ? 1 : 0;
                    if (result) return sort.direction === "asc" ? result : -result;
                }
                return a - b;
            });
        }
        return indexes;
    }

    _visibleIndexes() {
        const indexes = this._filteredIndexes();
        if (!this.pageable) return indexes;
        const start = (this._page - 1) * this._pageSize;
        return indexes.slice(start, start + this._pageSize);
    }

    _renderBody() {
        if (!this._tbody) return;
        if (this._tooltipTarget && this._tbody.contains(this._tooltipTarget)) this._hideTooltip();
        const indexes = this._filteredIndexes();
        const pageCount = Math.max(1, Math.ceil(indexes.length / this._pageSize));
        this._page = Math.min(Math.max(1, this._page), pageCount);
        const visible = this._visibleIndexes();
        const fragment = document.createDocumentFragment();

        for (const index of visible) {
            const data = this._rows[index];
            const tr = document.createElement("tr");
            tr.dataset.index = String(index);
            if (this.selectionMode !== "none") {
                const td = document.createElement("td");
                td.className = "selection-cell";
                td.dataset.label = "Seleccionar";
                const checkbox = document.createElement("input");
                checkbox.type = this.selectionMode === "single" ? "radio" : "checkbox";
                checkbox.name = `${this.getName() || "cc-grid"}-selection`;
                checkbox.dataset.selectIndex = String(index);
                checkbox.checked = this._selected.has(index);
                td.appendChild(checkbox);
                tr.appendChild(td);
            }
            for (const column of this.columns) {
                const td = document.createElement("td");
                td.dataset.label = column.text ?? column.title ?? column.field;
                if (typeof column.tooltip === "string" && column.tooltip.trim()) {
                    td.dataset.ccTooltip = column.tooltip.trim();
                }
                const value = data[column.field] ?? "";
                const state = this._getDependencyState(data, column.field);
                td.hidden = state.visible === false;
                if (typeof column.render === "function") {
                    tr.classList.add("custom-render-row");
                    td.classList.add("custom-render-cell");
                    const content = column.render({
                        row: data,
                        rowIndex: index,
                        field: column.field,
                        value,
                        grid: this,
                        cell: td,
                        rowElement: tr
                    });
                    if (content instanceof Node) td.appendChild(content);
                    else if (content !== null && content !== undefined) td.textContent = String(content);
                } else if (this.editable && !this.hasAttribute("readonly")) {
                    let editor;
                    if (column.type === "select") {
                        editor = document.createElement("select");
                        const placeholder = document.createElement("option");
                        placeholder.value = "";
                        placeholder.textContent = column.placeholder || "Seleccione...";
                        editor.appendChild(placeholder);
                        const options = this._getColumnOptions(data, column);
                        for (const option of options) {
                            const item = document.createElement("option");
                            item.value = String(option.value ?? option.id ?? "");
                            item.textContent = String(option.label ?? option.text ?? option.value ?? option.id ?? "");
                            editor.appendChild(item);
                        }
                        editor.value = String(value);
                    } else if (column.type === "textarea") {
                        editor = document.createElement("textarea");
                        editor.value = String(value);
                    } else {
                        editor = document.createElement("input");
                        editor.type = isBooleanColumn(column) ? "checkbox" : (column.type === "number" ? "number" : (column.type || "text"));
                        if (isBooleanColumn(column)) {
                            editor.checked = value === true || value === 1 || value === "1";
                            if (column.type === "toggle") {
                                editor.classList.add("cc-toggle-editor");
                                editor.setAttribute("role", "switch");
                                editor.setAttribute("aria-label", column.text ?? column.title ?? column.field);
                            }
                        } else {
                            editor.value = value;
                        }
                    }
                    editor.classList.add("cell-editor");
                    editor.dataset.field = column.field;
                    editor.disabled = this.hasAttribute("disabled") || state.enabled === false;
                    editor.required = state.required === true;
                    if (column.min != null) editor.min = column.min;
                    if (column.max != null) editor.max = column.max;
                    if (column.placeholder && "placeholder" in editor) editor.placeholder = column.placeholder;
                    td.appendChild(editor);
                } else {
                    td.textContent = this._displayValue(data, column, value);
                }
                tr.appendChild(td);
            }
            if (this._actions.delete) {
                const td = document.createElement("td");
                td.className = "actions-cell";
                td.dataset.label = "Acciones";
                const button = document.createElement("button");
                button.type = "button";
                button.className = "danger";
                button.dataset.removeIndex = String(index);
                button.textContent = "Eliminar";
                button.disabled = this.hasAttribute("disabled") || this.hasAttribute("readonly");
                td.appendChild(button);
                tr.appendChild(td);
            }
            fragment.appendChild(tr);
        }

        if (!visible.length) {
            const tr = document.createElement("tr");
            const td = document.createElement("td");
            td.className = "empty";
            td.colSpan = Math.max(1, this.columns.length + (this.selectionMode !== "none" ? 1 : 0) + (this._actions.delete ? 1 : 0));
            td.textContent = "No hay registros para mostrar.";
            tr.appendChild(td);
            fragment.appendChild(tr);
        }
        this._tbody.replaceChildren(fragment);
        this._renderFooter();
        this._renderToolbar();
    }

    _renderFooter() {
        if (!this._status) return;
        const total = this._rows.length;
        const filtered = this._filteredIndexes().length;
        const pages = Math.max(1, Math.ceil(filtered / this._pageSize));
        const start = filtered ? (this.pageable ? (this._page - 1) * this._pageSize + 1 : 1) : 0;
        const end = this.pageable ? Math.min(this._page * this._pageSize, filtered) : filtered;
        this._status.textContent = `Mostrando ${start}-${end} de ${filtered} (total: ${total})`;
        this._pageLabel.textContent = `${this._page} / ${pages}`;
        this._pageSizeSelect.value = String(this._pageSize);
        const pagination = this.shadowRoot.querySelector(".pagination");
        this._status.hidden = !this.pageable;
        pagination.hidden = !this.pageable;
        for (const [selector, disabled] of [
            [".first-page", this._page <= 1], [".prev-page", this._page <= 1],
            [".next-page", this._page >= pages], [".last-page", this._page >= pages]
        ]) this.shadowRoot.querySelector(selector).disabled = disabled;
    }

    sortBy(field, additive = false) {
        const column = this.columns.find(item => item.field === field);
        if (!column || column.sortable === false || !this.sortable) return this;
        const current = this._sort.find(item => item.field === field);
        const next = current?.direction === "asc"
            ? "desc"
            : current?.direction === "desc" ? null : "asc";
        if (!additive) {
            this._sort = next ? [{ field, direction: next }] : [];
        } else {
            this._sort = this._sort.filter(item => item.field !== field);
            if (next) this._sort.push({ field, direction: next });
        }
        this._renderHeader();
        this._renderBody();
        return this;
    }

    setPage(page) {
        const count = Math.max(1, Math.ceil(this._filteredIndexes().length / this._pageSize));
        this._page = Math.min(Math.max(1, Number(page) || 1), count);
        this._renderBody();
        return this;
    }

    getPage() { return this._page; }
    getPageCount() { return Math.max(1, Math.ceil(this._filteredIndexes().length / this._pageSize)); }

    setPageSize(size) {
        this._pageSize = Math.max(1, Number(size) || 10);
        this._page = 1;
        this._renderView();
        return this;
    }

    setFilter(field, value) {
        if (value == null || value === "") delete this._filters[field];
        else this._filters[field] = String(value).toLocaleLowerCase();
        this._page = 1;
        this._renderView();
        return this;
    }

    clearFilters() {
        this._filters = {};
        this._search = "";
        if (this._searchInput) this._searchInput.value = "";
        this._page = 1;
        this._renderView();
        return this;
    }

    clearSort() {
        this._sort = [];
        this._renderView();
        return this;
    }

    validate() {
        if (!super.validate()) return false;
        return this._rows.every(row => this.columns.every(column => {
            const state = this._getDependencyState(row, column.field);
            if (!state.required || state.visible === false) return true;
            const value = row[column.field];
            return value !== "" && value !== null && value !== undefined;
        }));
    }

    setCellValue(rowIndex, field, value) {
        const row = this._rows[rowIndex];
        const column = this.columns.find(item => item.field === field);
        if (!row || !column) return this;
        if (isBooleanColumn(column)) {
            row[field] = value === true || value === 1 || value === "1";
        } else {
            row[field] = column.type === "number" && value !== "" && value != null
                ? Number(value) : (value ?? "");
        }
        this._applyDependencies(row, rowIndex, field);
        this._commitValue();
        this._renderView();
        return this;
    }

    refreshDependencies(rowIndex = null) {
        if (rowIndex == null) {
            this._initializeDependencies();
        } else if (this._rows[rowIndex]) {
            this._seedDependencyState(this._rows[rowIndex]);
            this._applyDependencies(this._rows[rowIndex], rowIndex);
        }
        this._commitValue();
        this._renderView();
        return this;
    }

    getValueFromEditor() { return this._rows.map(row => ({ ...row })); }
    getValue() { return this._rows.map(row => ({ ...row })); }

    setValue(value) {
        this._rows = Array.isArray(value) ? value.map(row => ({ ...row })) : [];
        this._selected.clear();
        this._page = 1;
        this._initializeDependencies();
        this._commitValue(false);
        this._renderView();
        return this;
    }

    /**
     * Inicializa reglas por fila. Las dependencias se declaran en cada columna:
     * dependsOn: { field, options, value, visible, enabled, required, handler }.
     */
    _initializeDependencies() {
        this._dependencyState = new WeakMap();
        for (let index = 0; index < this._rows.length; index++) {
            const row = this._rows[index];
            this._seedDependencyState(row);
            this._applyDependencies(row, index);
        }
    }

    _seedDependencyState(row) {
        for (const column of this.columns) {
            this._setDependencyState(row, column.field, {
                visible: column.visible !== false,
                enabled: column.enabled !== false,
                required: column.required === true,
                options: null
            });
        }
    }

    _getDependencyState(row, field) {
        const states = this._dependencyState.get(row);
        return states?.get(field) || { visible: true, enabled: true, required: false, options: null };
    }

    _setDependencyState(row, field, patch) {
        let states = this._dependencyState.get(row);
        if (!states) this._dependencyState.set(row, states = new Map());
        const current = states.get(field) || { visible: true, enabled: true, required: false, options: null };
        states.set(field, { ...current, ...patch });
    }

    _resolveDependency(spec, context, fallback) {
        if (typeof spec === "function") return spec(context);
        if (spec && typeof spec === "object" && !Array.isArray(spec)) {
            const key = String(context.value ?? "");
            return Object.prototype.hasOwnProperty.call(spec, key) ? spec[key] : fallback;
        }
        return spec === undefined ? fallback : spec;
    }

    _getColumnOptions(row, column) {
        const state = this._getDependencyState(row, column.field);
        if (Array.isArray(state.options)) return state.options;
        const options = typeof column.options === "function"
            ? column.options({ row, value: row[column.field], grid: this, field: column.field })
            : column.options;
        return Array.isArray(options) ? options : [];
    }

    _displayValue(row, column, value) {
        if (isBooleanColumn(column)) return value === true || value === 1 || value === "1" ? "Sí" : "No";
        if (column.type !== "select") return String(value ?? "");
        const option = this._getColumnOptions(row, column).find(item => String(item.value ?? item.id ?? "") === String(value ?? ""));
        return option ? String(option.label ?? option.text ?? option.value ?? option.id ?? "") : String(value ?? "");
    }

    _applyDependencies(row, rowIndex, changedField = null) {
        if (!row || !this.columns.length) return;
        const queue = changedField ? [changedField] : this.columns.map(column => column.field);
        const processed = new Set();
        let steps = 0;
        const maxSteps = Math.max(1, this.columns.length * this.columns.length * 2);

        while (queue.length && steps++ < maxSteps) {
            const sourceField = queue.shift();
            const dependents = this.columns.filter(column => {
                const fields = Array.isArray(column.dependsOn?.field)
                    ? column.dependsOn.field : [column.dependsOn?.field];
                return fields.includes(sourceField);
            });
            for (const column of dependents) {
                const dependency = column.dependsOn;
                const context = {
                    row, rowIndex, field: column.field, sourceField,
                    value: row[sourceField], currentValue: row[column.field], grid: this
                };
                const patch = {};
                if (dependency.options !== undefined) {
                    const resolved = this._resolveDependency(dependency.options, context, []);
                    patch.options = Array.isArray(resolved) ? resolved : [];
                }
                for (const property of ["visible", "enabled", "required"]) {
                    if (dependency[property] !== undefined) {
                        patch[property] = !!this._resolveDependency(dependency[property], context, true);
                    }
                }
                if (typeof dependency.handler === "function") {
                    const result = dependency.handler(context);
                    if (result && typeof result === "object") Object.assign(patch, result);
                }
                if (typeof dependency.value === "function" || dependency.value && typeof dependency.value === "object") {
                    const calculated = this._resolveDependency(dependency.value, context, row[column.field]);
                    if (calculated !== undefined) patch.value = calculated;
                }

                if (patch.value !== undefined && !Object.is(row[column.field], patch.value)) {
                    row[column.field] = patch.value;
                    queue.push(column.field);
                }
                if (Array.isArray(patch.options) && column.type === "select") {
                    const current = row[column.field];
                    const exists = patch.options.some(option => String(option.value ?? option.id ?? "") === String(current ?? ""));
                    if (current !== "" && current != null && !exists && dependency.clearInvalid !== false) {
                        row[column.field] = "";
                        queue.push(column.field);
                    }
                }
                delete patch.value;
                this._setDependencyState(row, column.field, patch);
                processed.add(column.field);
            }
        }
        // Evita que una configuración circular produzca un ciclo infinito.
        if (queue.length) {
            this.dispatchEvent(new CustomEvent("dependencyerror", {
                detail: { rowIndex, fields: [...processed], reason: "cycle-or-depth-limit" },
                bubbles: true, composed: true
            }));
        }
    }

    _readRowsFromDOM() {
        for (const tr of this._tbody.querySelectorAll("tr[data-index]")) {
            const index = Number(tr.dataset.index);
            const row = this._rows[index];
            if (!row) continue;
            tr.querySelectorAll("[data-field]").forEach(input => {
                const column = this.columns.find(item => item.field === input.dataset.field);
                if (isBooleanColumn(column)) {
                    row[input.dataset.field] = input.checked;
                } else {
                    row[input.dataset.field] = column?.type === "number"
                        ? (input.value === "" ? null : Number(input.value))
                        : input.value;
                }
            });
        }
    }

    _commitValue(emit = true) {
        this._writeValue(this._rows);
        if (emit) this.dispatchEvent(new CustomEvent("change", {
            detail: { value: this.getValue() }, bubbles: true, composed: true
        }));
    }

    addRow(data = {}) {
        if (!this._actions.add || this.hasAttribute("disabled") || this.hasAttribute("readonly")) return this;
        const row = {};
        for (const column of this.columns) row[column.field] = data[column.field] ?? "";
        this._rows.push(row);
        this._seedDependencyState(row);
        this._applyDependencies(row, this._rows.length - 1);
        this._page = this.pageable ? this.getPageCount() : this._page;
        this._commitValue();
        this._renderView();
        this.dispatchEvent(new CustomEvent("rowadd", { detail: { row: { ...row }, index: this._rows.length - 1 }, bubbles: true, composed: true }));
        return this;
    }

    deleteRow(index) {
        if (!this._actions.delete || this.hasAttribute("disabled") || this.hasAttribute("readonly")) return this;
        if (!Number.isInteger(index) || index < 0 || index >= this._rows.length) return this;
        const [removed] = this._rows.splice(index, 1);
        this._selected = new Set([...this._selected].filter(item => item !== index).map(item => item > index ? item - 1 : item));
        this._commitValue();
        this._renderView();
        this.dispatchEvent(new CustomEvent("rowdelete", { detail: { row: removed, index }, bubbles: true, composed: true }));
        return this;
    }

    deleteSelected() {
        if (!this._actions.delete || this.hasAttribute("disabled") || this.hasAttribute("readonly")) return this;
        const indexes = [...this._selected].sort((a, b) => b - a);
        if (!indexes.length) return this;
        const removed = indexes.map(index => this._rows[index]);
        for (const index of indexes) this._rows.splice(index, 1);
        this._selected.clear();
        this._commitValue();
        this._renderView();
        this.dispatchEvent(new CustomEvent("rowsdelete", { detail: { rows: removed, indexes }, bubbles: true, composed: true }));
        return this;
    }

    _toggleSelection(index, checked, render = true) {
        if (this.selectionMode === "none") return;
        if (this.selectionMode === "single") this._selected.clear();
        if (checked) this._selected.add(index);
        else this._selected.delete(index);
        if (render) {
            this._renderBody();
            this._emitSelectionChange();
        }
    }

    _emitSelectionChange() {
        this.dispatchEvent(new CustomEvent("selectionchange", {
            detail: { rows: this.getSelectedRows(), indexes: [...this._selected] },
            bubbles: true, composed: true
        }));
    }

    getSelectedRows() {
        return [...this._selected].sort((a, b) => a - b).map(index => this._rows[index]).filter(Boolean).map(row => ({ ...row }));
    }

    updateRow(index, values = {}) {
        const row = this._rows[index];
        if (!row || !values || typeof values !== "object") return this;
        Object.assign(row, values);
        this._commitValue();
        return this;
    }

    clearSelection() {
        this._selected.clear();
        this._renderView();
        this._emitSelectionChange();
        return this;
    }

    _syncAttributes() {
        super._syncAttributes();
        if (this._initialized && this._thead) this._renderView();
    }
}
