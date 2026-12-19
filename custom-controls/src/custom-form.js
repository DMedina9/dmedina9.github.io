import { CustomControl } from "./custom-control.js";

const FORM_STYLES = `
:host { display:block; box-sizing:border-box; }
* { box-sizing:border-box; }
.cc-editor {
    width:100%;
    max-width:100%;
    padding:var(--cc-control-padding, .55rem .7rem);
    border:1px solid var(--cc-control-border, #cbd5e1);
    border-radius:var(--cc-control-border-radius, .375rem);
    background:var(--cc-input-bg, #fff);
    color:var(--cc-text, #172033);
    font:inherit;
}
.cc-editor:focus {
    outline:2px solid var(--cc-focus, #60a5fa);
    outline-offset:1px;
}
.cc-editor:disabled { opacity:var(--cc-disabled-opacity, .65); cursor:not-allowed; }
`;

function normalizeOptions(options = []) {
    return Array.from(options, option => {
        if (typeof option === "string" || typeof option === "number") {
            return { value: String(option), label: String(option), disabled: false };
        }
        const value = option?.value ?? option?.id ?? "";
        return {
            value: String(value),
            label: String(option?.label ?? option?.text ?? value),
            disabled: !!option?.disabled
        };
    });
}

function readOptionChildren(element) {
    return Array.from(element.querySelectorAll("option"), option => ({
        value: option.value,
        label: option.textContent,
        disabled: option.disabled
    }));
}

export class CCInput extends CustomControl {
    static get observedAttributes() {
        return [...super.observedAttributes, "type", "min", "max", "step", "maxlength", "minlength", "pattern", "autocomplete"];
    }

    render() {
        this.shadowRoot.innerHTML = `<style>${FORM_STYLES}</style><input class="cc-editor">`;
        this._editor = this.shadowRoot.querySelector("input");
        this._editor.type = this.getAttribute("type") || "text";
        this._editor.addEventListener("input", () => this.syncValue());
        this._syncAttributes();
        this._syncInputAttributes();
    }

    _syncAttributes() {
        super._syncAttributes();
        this._syncInputAttributes();
    }

    _syncInputAttributes() {
        if (!this._editor) return;
        for (const attr of ["min", "max", "step", "maxlength", "minlength", "pattern", "autocomplete"]) {
            if (this.hasAttribute(attr)) this._editor.setAttribute(attr, this.getAttribute(attr));
            else this._editor.removeAttribute(attr);
        }
        if (this.hasAttribute("type")) this._editor.type = this.getAttribute("type");
    }

    updateEditor(value) {
        if (this._editor) this._editor.value = value == null ? "" : String(value);
    }
}

export class CCNumber extends CCInput {
    connectedCallback() {
        if (!this.hasAttribute("type")) this.setAttribute("type", "number");
        super.connectedCallback();
    }
}

export class CCDate extends CCInput {
    connectedCallback() {
        if (!this.hasAttribute("type")) this.setAttribute("type", "date");
        super.connectedCallback();
    }
}

export class CCTextarea extends CustomControl {
    static get observedAttributes() {
        return [...super.observedAttributes, "rows", "cols", "maxlength", "minlength", "wrap"];
    }

    render() {
        this.shadowRoot.innerHTML = `<style>${FORM_STYLES}
textarea { min-height:5rem; resize:vertical; }
</style><textarea class="cc-editor"></textarea>`;
        this._editor = this.shadowRoot.querySelector("textarea");
        this._editor.addEventListener("input", () => this.syncValue());
        this._syncAttributes();
        for (const attr of ["rows", "cols", "maxlength", "minlength", "wrap"]) {
            if (this.hasAttribute(attr)) this._editor.setAttribute(attr, this.getAttribute(attr));
        }
    }

    _syncAttributes() {
        super._syncAttributes();
        if (!this._editor) return;
        for (const attr of ["rows", "cols", "maxlength", "minlength", "wrap"]) {
            if (this.hasAttribute(attr)) this._editor.setAttribute(attr, this.getAttribute(attr));
            else this._editor.removeAttribute(attr);
        }
    }

    updateEditor(value) {
        if (this._editor) this._editor.value = value == null ? "" : String(value);
    }
}

export class CCSelect extends CustomControl {
    static get observedAttributes() {
        return [...super.observedAttributes, "multiple", "size", "aria-label"];
    }

    render() {
        const initialOptions = readOptionChildren(this);

        this.shadowRoot.innerHTML = `<style>${FORM_STYLES}</style><select class="cc-editor"></select>`;
        this._editor = this.shadowRoot.querySelector("select");
        this._options = normalizeOptions(this._options || initialOptions);
        this.setOptions(this._options);
        this._editor.addEventListener("change", () => this.syncValue());
        this._syncAttributes();
    }

    _syncAttributes() {
        super._syncAttributes();
        if (!this._editor) return;
        this._editor.multiple = this.hasAttribute("multiple");
        if (this.hasAttribute("size")) this._editor.size = Number(this.getAttribute("size"));
        if (this.hasAttribute("aria-label")) this._editor.setAttribute("aria-label", this.getAttribute("aria-label"));
        else this._editor.removeAttribute("aria-label");
    }

    setOptions(options = []) {
        const currentValue = this._editor ? this.getValue() : null;
        this._options = normalizeOptions(options);
        if (!this._editor) {
            return this;
        }

        this._editor.replaceChildren();
        for (const option of this._options) {
            const item = document.createElement("option");
            item.value = option.value;
            item.textContent = option.label;
            item.disabled = option.disabled;
            this._editor.appendChild(item);
        }
        if (currentValue !== null) {
            if (this._editor.multiple) {
                const available = new Set(this._options.map(option => option.value));
                if (this._preserveInvalidOption) {
                    this.setValue(currentValue);
                } else {
                    this.setValue(currentValue.filter(value => available.has(String(value))));
                }
            } else if (this._options.some(option => option.value === String(currentValue))) {
                this.setValue(currentValue);
            } else if (this._preserveInvalidOption) {
                this._editor.selectedIndex = -1;
                this._writeValue(currentValue);
            } else {
                this.setValue("");
            }
        }
        return this;
    }

    getValueFromEditor() {
        if (this._editor.multiple) {
            return Array.from(this._editor.selectedOptions, option => option.value);
        }
        return this._editor.value;
    }

    getValue() {
        if (this._editor?.multiple) {
            try { return JSON.parse(this._hidden.value || "[]"); }
            catch { return []; }
        }
        return super.getValue();
    }

    validate() {
        if (!this.hasAttribute("required") &&
            !this.hasAttribute("data-cc-dependency-required")) return true;
        const value = this.getValue();
        return Array.isArray(value)
            ? value.length > 0
            : value !== "" && value !== null && value !== undefined;
    }

    setValue(value) {
        if (!this._editor) return super.setValue(value);

        if (this._editor.multiple) {
            const values = Array.isArray(value) ? value.map(String) : [];
            for (const option of this._editor.options) {
                option.selected = values.includes(option.value);
            }
            this._writeValue(values);
        } else {
            this._editor.value = value == null ? "" : String(value);
            this._writeValue(this._editor.value);
        }
        return this;
    }

    syncValue(options) {
        const value = this.getValueFromEditor();
        this._writeValue(value);
        this.dispatchEvent(new CustomEvent("change", {
            detail: { value: this.getValue() },
            bubbles: true,
            composed: true
        }));
        return this;
    }
}

export class CCList extends CCSelect {
    connectedCallback() {
        if (!this.hasAttribute("size")) this.setAttribute("size", "5");
        super.connectedCallback();
    }
}

export class CCAutocomplete extends CustomControl {
    static get observedAttributes() {
        return [...super.observedAttributes, "freeform", "max-results", "aria-label"];
    }

    constructor() {
        super();
        this._options = null;
        this._activeIndex = -1;
        this._suggestionsOpen = false;
        this._autocompleteId = `cc-autocomplete-${CCAutocomplete._nextId++}`;
    }

    render() {
        const initialOptions = readOptionChildren(this);
        if (!this._options) this._options = normalizeOptions(initialOptions);
        this.shadowRoot.innerHTML = `<style>
${FORM_STYLES}
:host { position:relative; }
.cc-editor[role="combobox"] { display:block; }
.suggestions {
    position:absolute;
    z-index:10;
    top:calc(100% + .2rem);
    left:0;
    right:0;
    max-height:var(--cc-autocomplete-max-height, 14rem);
    overflow:auto;
    border:1px solid var(--cc-autocomplete-border, var(--cc-control-border, #cbd5e1));
    border-radius:var(--cc-autocomplete-radius, var(--cc-control-border-radius, .375rem));
    background:var(--cc-autocomplete-bg, var(--cc-control-bg, #fff));
    box-shadow:var(--cc-autocomplete-shadow, 0 4px 12px rgb(15 23 42 / 12%));
}
.suggestions[hidden] { display:none !important; }
.suggestion {
    display:block;
    width:100%;
    padding:var(--cc-autocomplete-option-padding, .45rem .7rem);
    border:0;
    background:transparent;
    color:var(--cc-text, #172033);
    font:inherit;
    text-align:left;
    cursor:pointer;
}
.suggestion[aria-selected="true"], .suggestion:hover {
    background:var(--cc-autocomplete-active-bg, var(--cc-grid-header-hover-bg, #e8eef6));
}
.suggestion[aria-disabled="true"] { opacity:var(--cc-disabled-opacity, .65); cursor:not-allowed; }
</style>
<input class="cc-editor" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${this._autocompleteId}-list">
<div class="suggestions" id="${this._autocompleteId}-list" role="listbox" hidden></div>`;
        this._editor = this.shadowRoot.querySelector("input");
        this._list = this.shadowRoot.querySelector(".suggestions");
        this._editor.addEventListener("input", () => this._onInput());
        this._editor.addEventListener("keydown", event => this._onKeyDown(event));
        this._editor.addEventListener("blur", () => {
            setTimeout(() => this._closeSuggestions(), 0);
        });
        this._list.addEventListener("pointerdown", event => {
            if (event.target.closest("[data-option-index]")) event.preventDefault();
        });
        this._list.addEventListener("click", event => {
            const option = event.target.closest("[data-option-index]");
            if (option) this._selectOption(Number(option.dataset.optionIndex));
        });
        this.setOptions(this._options);
        this._syncAttributes();
    }

    _syncAttributes() {
        super._syncAttributes();
        if (!this._editor) return;
        this._editor.setAttribute("aria-required", String(
            this.hasAttribute("required") || this.hasAttribute("data-cc-dependency-required")
        ));
        this._editor.setAttribute("aria-readonly", String(this.hasAttribute("readonly")));
        if (this.hasAttribute("aria-label")) this._editor.setAttribute("aria-label", this.getAttribute("aria-label"));
        else this._editor.removeAttribute("aria-label");
        if (this._list) this._renderSuggestions();
    }

    _visibleOptions() {
        const query = this._editor.value.trim().toLocaleLowerCase();
        const matches = this._options
            .map((option, index) => ({ ...option, index }))
            .filter(option => option.label.toLocaleLowerCase().includes(query));
        const maxResults = Number(this.getAttribute("max-results"));
        return Number.isInteger(maxResults) && maxResults > 0
            ? matches.slice(0, maxResults)
            : matches;
    }

    _renderSuggestions() {
        const visible = this._visibleOptions();
        this._list.replaceChildren();
        visible.forEach(option => {
            const item = document.createElement("div");
            item.className = "suggestion";
            item.id = `${this._autocompleteId}-option-${option.index}`;
            item.dataset.optionIndex = String(option.index);
            item.setAttribute("role", "option");
            item.setAttribute("aria-selected", String(option.index === this._activeIndex));
            item.setAttribute("aria-disabled", String(option.disabled));
            item.textContent = option.label;
            this._list.appendChild(item);
        });
        const open = this._suggestionsOpen && visible.length > 0 && !this._editor.disabled && !this._editor.readOnly;
        this._list.hidden = !open;
        this._editor.setAttribute("aria-expanded", String(open));
        const active = visible.find(option => option.index === this._activeIndex);
        if (open && active) {
            this._editor.setAttribute("aria-activedescendant", `${this._autocompleteId}-option-${active.index}`);
        } else {
            this._editor.removeAttribute("aria-activedescendant");
        }
    }

    _onInput() {
        this._activeIndex = -1;
        this._selectedValue = "";
        this._suggestionsOpen = true;
        if (this.hasAttribute("freeform")) this._writeValue(this._editor.value);
        else this._writeValue("");
        this._renderSuggestions();
    }

    _onKeyDown(event) {
        if (event.key === "Escape") {
            this._closeSuggestions();
            return;
        }
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            const options = this._visibleOptions().filter(option => !option.disabled);
            if (!options.length) return;
            event.preventDefault();
            this._suggestionsOpen = true;
            const step = event.key === "ArrowDown" ? 1 : -1;
            const current = options.findIndex(option => option.index === this._activeIndex);
            const next = current === -1
                ? (step > 0 ? 0 : options.length - 1)
                : (current + step + options.length) % options.length;
            this._activeIndex = options[next].index;
            this._renderSuggestions();
            this._list.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
        } else if (event.key === "Enter" && !this._list.hidden && this._activeIndex >= 0) {
            event.preventDefault();
            this._selectOption(this._activeIndex);
        }
    }

    _selectOption(index) {
        const option = this._options[index];
        if (!option || option.disabled) return;
        this._selectedValue = option.value;
        this._editor.value = option.label;
        this._writeValue(option.value);
        this._closeSuggestions();
        this.dispatchEvent(new CustomEvent("change", {
            detail: { value: this.getValue(), option: { value: option.value, label: option.label } },
            bubbles: true,
            composed: true
        }));
    }

    _closeSuggestions() {
        if (!this._list || !this._editor) return;
        this._suggestionsOpen = false;
        this._activeIndex = -1;
        this._list.hidden = true;
        this._editor.setAttribute("aria-expanded", "false");
        this._editor.removeAttribute("aria-activedescendant");
    }

    setOptions(options = []) {
        this._options = normalizeOptions(options);
        if (!this._list) return this;
        this._activeIndex = -1;
        this._renderSuggestions();
        const selected = this._options.find(option => option.value === this._selectedValue);
        if (selected) {
            this._editor.value = selected.label;
        } else if (this._selectedValue && !this._preserveInvalidOption) {
            this._selectedValue = "";
            this._editor.value = "";
            this._writeValue("");
        }
        return this;
    }

    getValue() {
        return this._hidden?.value ?? "";
    }

    setValue(value) {
        const normalized = value == null ? "" : String(value);
        const option = this._options.find(item => item.value === normalized);
        if (option) {
            this._selectedValue = option.value;
            if (this._editor) this._editor.value = option.label;
            this._writeValue(option.value);
        } else if (this.hasAttribute("freeform")) {
            this._selectedValue = "";
            if (this._editor) this._editor.value = normalized;
            this._writeValue(normalized);
        } else {
            this._selectedValue = "";
            if (this._editor) this._editor.value = normalized;
            this._writeValue("");
        }
        this._closeSuggestions();
        return this;
    }

    validate() {
        return (!this.hasAttribute("required") &&
            !this.hasAttribute("data-cc-dependency-required")) || this.getValue() !== "";
    }
}

CCAutocomplete._nextId = 1;

export class CCRadioGroup extends CustomControl {
    static get observedAttributes() {
        return [...super.observedAttributes, "orientation", "aria-label"];
    }

    constructor() {
        super();
        this._options = null;
        this._radioGroupId = `cc-radio-group-${CCRadioGroup._nextId++}`;
    }

    render() {
        const initialOptions = readOptionChildren(this);
        if (!this._options) this._options = normalizeOptions(initialOptions);
        this.shadowRoot.innerHTML = `<style>
:host { display:block; }
.options { display:flex; flex-direction:column; gap:.4rem; }
:host([orientation="horizontal"]) .options { flex-direction:row; flex-wrap:wrap; gap:.5rem 1rem; }
.option { display:inline-flex; align-items:center; gap:.45rem; width:max-content; max-width:100%; cursor:pointer; }
.option input { accent-color:var(--cc-accent, #2563eb); }
.option input:focus-visible { outline:2px solid var(--cc-focus, #60a5fa); outline-offset:2px; }
.option:has(input:disabled) { opacity:var(--cc-disabled-opacity, .65); cursor:not-allowed; }
</style><div class="options" role="radiogroup"></div>`;
        this._editor = this.shadowRoot.querySelector(".options");
        this.setOptions(this._options);
        this._syncAttributes();
    }

    _syncAttributes() {
        super._syncAttributes();
        if (!this._editor) return;
        this._editor.setAttribute("aria-required", String(
            this.hasAttribute("required") || this.hasAttribute("data-cc-dependency-required")
        ));
        if (this.hasAttribute("aria-label")) this._editor.setAttribute("aria-label", this.getAttribute("aria-label"));
        else this._editor.removeAttribute("aria-label");
        this._editor.querySelectorAll("input").forEach(input => {
            input.disabled = this.hasAttribute("disabled") ||
                this.hasAttribute("data-cc-dependency-disabled") ||
                this.hasAttribute("readonly") || input.dataset.optionDisabled === "true";
        });
    }

    setOptions(options = []) {
        this._options = normalizeOptions(options);
        if (!this._editor) return this;
        const selected = this.getValue();
        this._editor.replaceChildren();
        this._options.forEach((option, index) => {
            const label = document.createElement("label");
            label.className = "option";
            const input = document.createElement("input");
            input.type = "radio";
            input.name = this._radioGroupId;
            input.value = option.value;
            input.disabled = this.hasAttribute("disabled") ||
                this.hasAttribute("data-cc-dependency-disabled") ||
                this.hasAttribute("readonly") || option.disabled;
            input.dataset.optionDisabled = String(option.disabled);
            input.checked = option.value === selected;
            input.addEventListener("change", event => {
                event.stopPropagation();
                this.syncValue();
            });
            const text = document.createElement("span");
            text.textContent = option.label;
            label.append(input, text);
            this._editor.appendChild(label);
        });
        if (!this._options.some(option => option.value === selected) && !this._preserveInvalidOption) {
            this._writeValue("");
        }
        return this;
    }

    getValueFromEditor() {
        return this._editor?.querySelector("input:checked")?.value ?? "";
    }

    setValue(value) {
        const normalized = value == null ? "" : String(value);
        const option = this._options.find(item => item.value === normalized);
        for (const input of this._editor?.querySelectorAll("input") || []) {
            input.checked = input.value === option?.value;
        }
        this._writeValue(option?.value ?? "");
        return this;
    }
}

CCRadioGroup._nextId = 1;

export class CCCheckbox extends CustomControl {
    static get observedAttributes() {
        return [...super.observedAttributes, "true-value", "false-value"];
    }

    render() {
        this.shadowRoot.innerHTML = `<style>
:host { display:inline-block; }
label { display:inline-flex; align-items:center; gap:.5rem; cursor:pointer; }
input {
    width:var(--cc-checkbox-size, 1.2rem);
    height:var(--cc-checkbox-size, 1.2rem);
    accent-color:var(--cc-checkbox-accent, auto);
}
</style><label><input class="cc-editor" type="checkbox"><slot></slot></label>`;
        this._editor = this.shadowRoot.querySelector("input");
        this._editor.addEventListener("change", () => this.syncValue());
        this._syncAttributes();
    }

    get trueValue() { return this.getAttribute("true-value") ?? "1"; }
    get falseValue() { return this.getAttribute("false-value") ?? "0"; }

    getValueFromEditor() {
        return this._editor.checked ? this.trueValue : this.falseValue;
    }

    getValue() {
        return this._hidden?.value ?? this.falseValue;
    }

    validate() {
        const required = this.hasAttribute("required") ||
            this.hasAttribute("data-cc-dependency-required");
        return !required || String(this.getValue()) === String(this.trueValue);
    }

    setValue(value) {
        const checked = String(value) === String(this.trueValue);
        if (this._editor) this._editor.checked = checked;
        this._writeValue(checked ? this.trueValue : this.falseValue);
        return this;
    }
}

export class CCToggle extends CCCheckbox {
    render() {
        this.shadowRoot.innerHTML = `<style>
:host { display:inline-block; }
label { display:inline-flex; align-items:center; gap:.5rem; cursor:pointer; }
.cc-toggle {
    appearance:none;
    position:relative;
    width:var(--cc-toggle-width, 2.5rem);
    height:var(--cc-toggle-height, 1.4rem);
    margin:0;
    border:1px solid var(--cc-toggle-off-border, #94a3b8);
    border-radius:999px;
    background:var(--cc-toggle-off-bg, #cbd5e1);
    cursor:pointer;
    transition:background .15s, border-color .15s;
}
.cc-toggle::before {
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
.cc-toggle:checked {
    border-color:var(--cc-toggle-on-border, #2563eb);
    background:var(--cc-toggle-on-bg, #2563eb);
}
.cc-toggle:checked::before { transform:translate(var(--cc-toggle-checked-translate, 1.05rem), -50%); }
.cc-toggle:focus-visible { outline:2px solid var(--cc-focus, #60a5fa); outline-offset:2px; }
.cc-toggle:disabled { opacity:var(--cc-disabled-opacity, .65); cursor:not-allowed; }
</style><label><input class="cc-editor cc-toggle" type="checkbox" role="switch"><slot></slot></label>`;
        this._editor = this.shadowRoot.querySelector("input");
        this._editor.addEventListener("change", () => this.syncValue());
        this._syncAttributes();
    }
}
