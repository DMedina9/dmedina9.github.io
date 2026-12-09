export class CustomControl extends HTMLElement {
    static BASE_CLASS = "customControls";

    static get observedAttributes() {
        return ["name", "value", "disabled", "readonly", "required", "placeholder"];
    }

    constructor() {
        super();
        this.attachShadow({ mode: "open" });
        this._initialized = false;
        this._hidden = null;
        this._editor = null;
        this._internals = null;
    }

    connectedCallback() {
        this.classList.add(CustomControl.BASE_CLASS);
        this._ensureHidden();

        if (!this._initialized) {
            this._initialized = true;
            this.render();
            this._syncAttributes();

            const initialValue = this.hasAttribute("value")
                ? this.getAttribute("value")
                : this.getDefaultValue();

            this.setValue(initialValue);
        }
    }

    disconnectedCallback() {
        // No se destruye automáticamente: el elemento podría moverse en el DOM.
    }

    attributeChangedCallback(name, oldValue, newValue) {
        if (oldValue === newValue || !this._initialized) return;

        if (name === "value") {
            this.setValue(newValue ?? "");
        } else if (name === "name") {
            this._hidden.name = newValue ?? "";
        } else {
            this._syncAttributes();
        }
    }

    render() {
        throw new Error(`${this.constructor.name} debe implementar render().`);
    }

    getDefaultValue() {
        return "";
    }

    _ensureHidden() {
        let hidden = Array.from(this.children).find(
            child => child instanceof HTMLInputElement &&
                     child.type === "hidden" &&
                     child.classList.contains("cc-value")
        );

        if (!hidden) {
            hidden = document.createElement("input");
            hidden.type = "hidden";
            hidden.className = "cc-value";
            this.appendChild(hidden);
        }

        this._hidden = hidden;
        this._hidden.name = this.getAttribute("name") || "";
        this._hidden.disabled = this.hasAttribute("disabled");
    }

    _syncAttributes() {
        if (!this._editor) return;

        this._editor.disabled = this.hasAttribute("disabled");

        if ("readOnly" in this._editor) {
            this._editor.readOnly = this.hasAttribute("readonly");
        }

        if ("required" in this._editor) {
            this._editor.required = this.hasAttribute("required");
        }

        if ("placeholder" in this._editor) {
            this._editor.placeholder = this.getAttribute("placeholder") || "";
        }

        if (this._hidden) {
            this._hidden.disabled = this.hasAttribute("disabled");
        }
    }

    getValue() {
        return this._hidden?.value ?? "";
    }

    setValue(value) {
        const normalized = value == null ? "" : String(value);
        if (this._hidden) this._hidden.value = normalized;
        this.updateEditor(value);
        return this;
    }

    updateEditor(value) {
        if (this._editor && "value" in this._editor) {
            this._editor.value = value == null ? "" : String(value);
        }
    }

    getValueFromEditor() {
        return this._editor?.value ?? "";
    }

    getProperty(name) {
        if (name === "value") return this.getValue();
        if (name === "name") return this.getName();
        if (name === "disabled") return this.hasAttribute("disabled");
        if (name === "readonly") return this.hasAttribute("readonly");
        if (name === "required") return this.hasAttribute("required");
        return this.getAttribute(name);
    }

    setProperty(name, value) {
        if (name === "value") return this.setValue(value);

        if (typeof value === "boolean") {
            this.toggleAttribute(name, value);
        } else if (value === null || value === undefined) {
            this.removeAttribute(name);
        } else {
            this.setAttribute(name, String(value));
        }
        return this;
    }

    getName() {
        return this.getAttribute("name") || "";
    }

    setName(name) {
        return this.setProperty("name", name);
    }

    getElement() {
        return this;
    }

    getEditor() {
        return this._editor;
    }

    getHidden() {
        return this._hidden;
    }

    setEnabled(enabled) {
        return this.setProperty("disabled", !enabled);
    }

    isEnabled() {
        return !this.hasAttribute("disabled");
    }

    setReadOnly(readOnly) {
        return this.setProperty("readonly", !!readOnly);
    }

    setVisible(visible) {
        this.hidden = !visible;
        return this;
    }

    syncValue({ emit = true } = {}) {
        const value = this.getValueFromEditor();
        this._writeValue(value);

        if (emit) {
            this.dispatchEvent(new CustomEvent("change", {
                detail: { value: this.getValue() },
                bubbles: true,
                composed: true
            }));
        }
        return this;
    }

    _writeValue(value) {
        if (this._hidden) {
            this._hidden.value = typeof value === "string"
                ? value
                : JSON.stringify(value ?? "");
        }
    }

    validate() {
        if (!this.hasAttribute("required")) return true;
        const value = this.getValue();
        return value !== "" && value !== null && value !== undefined;
    }

    destroy() {
        this._initialized = false;
        this.shadowRoot.replaceChildren();
        this._editor = null;
        this._hidden?.remove();
        this._hidden = null;
        this.classList.remove(CustomControl.BASE_CLASS);
        return this;
    }
}
