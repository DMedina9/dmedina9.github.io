import { CustomControl } from "./custom-control.js";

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
 *  setActions(), setOptions(), setPage(), getSelectedRows(), clearSelection()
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
            .grid-search { flex:1 1 12rem; min-width:9rem; max-width:24rem; padding:.45rem .6rem; border:1px solid #cbd5e1; border-radius:.35rem; font:inherit; }
            .grid-wrap { width:100%; overflow:auto; border:1px solid #d5dbe5; border-radius:.4rem; }
            table { width:100%; border-collapse:collapse; font:inherit; }
            th, td { padding:.45rem .6rem; border-bottom:1px solid #e2e8f0; text-align:left; vertical-align:middle; }
            th { background:#f1f5f9; font-weight:600; white-space:nowrap; }
            td[hidden] { display:none !important; }
            th[data-sort] { cursor:pointer; user-select:none; }
            th[data-sort]:hover { background:#e8eef6; }
            .filter-row th { padding:.3rem; background:#f8fafc; }
            .column-filter { width:100%; min-width:4.5rem; padding:.35rem; border:1px solid #d5dbe5; border-radius:.25rem; font:inherit; }
            td input.cell-editor, td select.cell-editor { width:100%; min-width:4rem; padding:.35rem; border:1px solid transparent; border-radius:.2rem; background:transparent; color:inherit; font:inherit; }
            td input.cell-editor:focus, td select.cell-editor:focus { border-color:#60a5fa; outline:0; background:white; color:#172033; }
            .actions-cell, .selection-cell { width:1%; white-space:nowrap; }
            button, select { cursor:pointer; padding:.4rem .65rem; border:1px solid #cbd5e1; border-radius:.3rem; background:#fff; color:#172033; font:inherit; }
            button:disabled, select:disabled { opacity:.5; cursor:not-allowed; }
            .danger { color:#b91c1c; }
            .grid-footer { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:.5rem; padding:.6rem 0 0; }
            .pagination { display:flex; align-items:center; gap:.35rem; }
            .status { color:#64748b; font-size:.9em; }
            .empty { padding:1.2rem; text-align:center; color:#64748b; }
            :host([disabled]) button, :host([disabled]) input, :host([disabled]) select { pointer-events:none; opacity:.55; }
            @media(max-width:520px) { .grid-footer { align-items:flex-start; flex-direction:column; } }

            /* En móvil cada registro se presenta como una tarjeta independiente. */
            @media(max-width:640px) {
                .grid-wrap { overflow:visible; border:0; border-radius:0; }
                table, tbody { display:block; width:100%; }
                thead { display:none; }
                tbody { display:grid; gap:.75rem; }
                tbody tr[data-index] {
                    display:grid;
                    grid-template-columns:minmax(0, 1fr) minmax(0, 1fr);
                    gap:.15rem .85rem;
                    padding:.65rem .8rem;
                    border:1px solid #dbe2ea;
                    border-radius:.65rem;
                    background:var(--cc-input-bg, #fff);
                    box-shadow:0 1px 2px rgb(15 23 42 / 5%);
                }
                tbody tr[data-index] td {
                    display:flex;
                    align-items:flex-start;
                    justify-content:space-between;
                    gap:.6rem;
                    min-width:0;
                    padding:.45rem 0;
                    border:0;
                    border-bottom:1px solid #eef2f6;
                    overflow-wrap:anywhere;
                    text-align:right;
                }
                tbody tr[data-index] td::before {
                    content:attr(data-label);
                    flex:0 0 auto;
                    max-width:48%;
                    color:#64748b;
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
                td input.cell-editor, td select.cell-editor {
                    flex:1 1 auto;
                    width:1%;
                    min-width:0;
                    max-width:65%;
                    padding:.35rem .4rem;
                    border-color:#dbe2ea;
                    background:#fff;
                    text-align:right;
                }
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
            const th = event.target.closest("th[data-sort]");
            if (th && this.sortable) this.sortBy(th.dataset.sort, event.shiftKey);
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
        const tr = document.createElement("tr");
        if (this.selectionMode !== "none") {
            const th = document.createElement("th");
            th.className = "selection-cell";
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
            th.textContent = column.text ?? column.title ?? column.field;
            if (this.sortable && column.sortable !== false) {
                th.dataset.sort = column.field;
                const sort = this._sort.find(item => item.field === column.field);
                if (sort) th.textContent += sort.direction === "asc" ? " ▲" : " ▼";
            }
            if (column.width) th.style.width = column.width;
            tr.appendChild(th);
        }
        if (this._actions.delete) {
            const th = document.createElement("th");
            th.className = "actions-cell";
            th.textContent = "Acciones";
            tr.appendChild(th);
        }
        this._thead.replaceChildren(tr);

        if (this.filterable && this.columns.some(column => column.filterable !== false)) {
            const filterRow = document.createElement("tr");
            filterRow.className = "filter-row";
            if (this.selectionMode !== "none") filterRow.appendChild(document.createElement("th"));
            for (const column of this.columns) {
                const th = document.createElement("th");
                if (column.filterable !== false) {
                    const input = document.createElement("input");
                    input.className = "column-filter";
                    input.placeholder = "Filtrar...";
                    input.dataset.filter = column.field;
                    input.value = this._filters[column.field] || "";
                    th.appendChild(input);
                }
                filterRow.appendChild(th);
            }
            if (this._actions.delete) filterRow.appendChild(document.createElement("th"));
            this._thead.appendChild(filterRow);
        }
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
                const value = data[column.field] ?? "";
                const state = this._getDependencyState(data, column.field);
                td.hidden = state.visible === false;
                if (this.editable && !this.hasAttribute("readonly")) {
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
                    } else {
                        editor = document.createElement("input");
                        editor.type = column.type === "number" ? "number" : (column.type || "text");
                        editor.value = value;
                    }
                    editor.className = "cell-editor";
                    editor.dataset.field = column.field;
                    editor.disabled = this.hasAttribute("disabled") || state.enabled === false;
                    editor.required = state.required === true;
                    if (column.min != null) editor.min = column.min;
                    if (column.max != null) editor.max = column.max;
                    if (column.placeholder && editor.tagName === "INPUT") editor.placeholder = column.placeholder;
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
        const next = current?.direction === "asc" ? "desc" : "asc";
        if (!additive) this._sort = [];
        this._sort = this._sort.filter(item => item.field !== field);
        this._sort.push({ field, direction: next });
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
        row[field] = column.type === "number" && value !== "" && value != null
            ? Number(value) : (value ?? "");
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
            const dependents = this.columns.filter(column => column.dependsOn && column.dependsOn.field === sourceField);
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
                row[input.dataset.field] = column?.type === "number"
                    ? (input.value === "" ? null : Number(input.value))
                    : input.value;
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
