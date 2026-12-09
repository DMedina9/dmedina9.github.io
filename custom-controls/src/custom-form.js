import { CustomControl } from "./custom-control.js";

const FORM_STYLES = `
:host { display:block; box-sizing:border-box; }
* { box-sizing:border-box; }
.cc-editor {
    width:100%;
    max-width:100%;
    padding:.55rem .7rem;
    border:1px solid #cbd5e1;
    border-radius:.375rem;
    background:var(--cc-input-bg, #fff);
    color:var(--cc-text, #172033);
    font:inherit;
}
.cc-editor:focus {
    outline:2px solid var(--cc-focus, #60a5fa);
    outline-offset:1px;
}
.cc-editor:disabled { opacity:.65; cursor:not-allowed; }
`;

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
        return [...super.observedAttributes, "multiple", "size"];
    }

    render() {
        const initialOptions = Array.from(this.querySelectorAll("option")).map(option => ({
            value: option.value,
            text: option.textContent,
            disabled: option.disabled
        }));

        this.shadowRoot.innerHTML = `<style>${FORM_STYLES}</style><select class="cc-editor"></select>`;
        this._editor = this.shadowRoot.querySelector("select");
        this.setOptions(initialOptions);
        this._editor.addEventListener("change", () => this.syncValue());
        this._syncAttributes();
    }

    _syncAttributes() {
        super._syncAttributes();
        if (!this._editor) return;
        this._editor.multiple = this.hasAttribute("multiple");
        if (this.hasAttribute("size")) this._editor.size = Number(this.getAttribute("size"));
    }

    setOptions(options = []) {
        if (!this._editor) {
            this._pendingOptions = options;
            return this;
        }

        this._editor.replaceChildren();
        for (const option of options) {
            const item = document.createElement("option");
            item.value = option.value ?? "";
            item.textContent = option.text ?? option.label ?? option.value ?? "";
            item.disabled = !!option.disabled;
            this._editor.appendChild(item);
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

export class CCCheckbox extends CustomControl {
    static get observedAttributes() {
        return [...super.observedAttributes, "true-value", "false-value"];
    }

    render() {
        this.shadowRoot.innerHTML = `<style>
:host { display:inline-block; }
label { display:inline-flex; align-items:center; gap:.5rem; cursor:pointer; }
input { width:1.2rem; height:1.2rem; }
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

    setValue(value) {
        const checked = String(value) === String(this.trueValue);
        if (this._editor) this._editor.checked = checked;
        this._writeValue(checked ? this.trueValue : this.falseValue);
        return this;
    }
}
