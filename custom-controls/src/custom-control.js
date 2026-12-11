export class CustomControl extends HTMLElement {
    static BASE_CLASS = "customControls";
    static _nextTooltipId = 1;

    static get observedAttributes() {
        return ["name", "value", "disabled", "readonly", "required", "placeholder", "tooltip"];
    }

    constructor() {
        super();
        this.attachShadow({ mode: "open" });
        this._initialized = false;
        this._hidden = null;
        this._editor = null;
        this._internals = null;
        this._tooltipElement = null;
        this._tooltipTarget = null;
        this._tooltipPreviousDescription = null;
        this._tooltipTimer = null;
        this._tooltipId = `cc-tooltip-${CustomControl._nextTooltipId++}`;
        this._tooltipAddedTabIndex = false;

        this.addEventListener("pointerenter", event => {
            if (event.pointerType !== "touch") this._showHostTooltip();
        });
        this.addEventListener("pointerleave", event => {
            if (event.pointerType !== "touch") this._hideTooltip();
        });
        this.addEventListener("focusin", event => {
            if (event.composedPath()[0] === this) this._showHostTooltip();
        });
        this.addEventListener("focusout", () => {
            setTimeout(() => {
                if (!this.matches(":focus-within")) this._hideTooltip();
            }, 0);
        });
        this.addEventListener("keydown", event => {
            if (event.key === "Escape") this._hideTooltip();
        });
        this.shadowRoot.addEventListener("pointerover", event => {
            if (event.pointerType === "touch") return;
            const target = this._getTooltipTrigger(event.target);
            if (target) this._showTooltip(target.dataset.ccTooltip, target);
        });
        this.shadowRoot.addEventListener("pointerout", event => {
            if (event.pointerType === "touch") return;
            const target = this._getTooltipTrigger(event.target);
            if (target && this._tooltipTarget === target && !target.contains(event.relatedTarget)) {
                this._hideTooltip();
            }
        });
        this.shadowRoot.addEventListener("focusin", event => {
            const target = this._getTooltipTrigger(event.target);
            if (target) this._showTooltip(target.dataset.ccTooltip, target);
            else this._showHostTooltip(event.target);
        });
        this.shadowRoot.addEventListener("focusout", () => {
            const target = this._tooltipTarget;
            if (!target) return;
            setTimeout(() => {
                if (this._tooltipTarget === target && !target.matches(":focus-within")) {
                    this._hideTooltip();
                }
            }, 0);
        });
        this.shadowRoot.addEventListener("click", event => {
            if (!this._isTouchTooltipDevice()) return;
            const target = this._getTooltipTrigger(event.target);
            if (target) {
                this._showTooltip(target.dataset.ccTooltip, target, 5000);
            } else if (this.getAttribute("tooltip")?.trim()) {
                this._showHostTooltip(event.target, 5000);
            } else {
                this._hideTooltip();
            }
        });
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
        this._syncTooltip();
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

    _syncTooltip() {
        const text = this.getAttribute("tooltip")?.trim() || "";
        if (!text) {
            this._hideTooltip();
            if (this._tooltipAddedTabIndex) {
                if (this.getAttribute("tabindex") === "0") this.removeAttribute("tabindex");
                this._tooltipAddedTabIndex = false;
            }
            return;
        }

        if (!this.shadowRoot.querySelector(
            'a[href], button:not([disabled]), input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        ) && !this.hasAttribute("tabindex")) {
            this.setAttribute("tabindex", "0");
            this._tooltipAddedTabIndex = true;
        }
        if (this._tooltipTarget === this || this._tooltipTarget === this._editor) {
            this._showTooltip(text, this._tooltipTarget);
        }
    }

    _ensureTooltipElement() {
        if (this._tooltipElement) return;
        const style = document.createElement("style");
        style.textContent = `
            .cc-tooltip {
                position:fixed;
                z-index:2147483647;
                width:max-content;
                max-width: var(--cc-tooltip-max-width, 90vw);
                padding:var(--cc-tooltip-padding, .45rem .6rem);
                border:1px solid var(--cc-tooltip-bc, #334155);
                border-radius:var(--cc-tooltip-radius, .35rem);
                background-color: var(--cc-tooltip-bg, #000);
                box-shadow:var(--cc-tooltip-shadow, 0 4px 12px rgb(15 23 42 / 20%));
                color: var(--cc-tooltip-text, #fff);
                font:inherit;
                font-size:var(--cc-tooltip-font-size, 11px);
                line-height:1.35;
                white-space:normal;
                overflow-wrap:anywhere;
                pointer-events:none;
            }
            .cc-tooltip[hidden] { display:none !important; }
        `;
        this._tooltipElement = document.createElement("div");
        this._tooltipElement.className = "cc-tooltip";
        this._tooltipElement.id = this._tooltipId;
        this._tooltipElement.setAttribute("role", "tooltip");
        this._tooltipElement.hidden = true;
        this.shadowRoot.append(style, this._tooltipElement);
    }

    _getTooltipTrigger(target) {
        const element = target instanceof Element ? target : target?.parentElement;
        return element?.closest("[data-cc-tooltip]") || null;
    }

    _isTouchTooltipDevice() {
        return window.matchMedia?.("(hover: none), (pointer: coarse)").matches || false;
    }

    _showHostTooltip(target = this._editor || this, dismissAfter = 0) {
        const text = this.getAttribute("tooltip")?.trim();
        if (text) this._showTooltip(text, target, dismissAfter);
    }

    _showTooltip(text, target, dismissAfter = 0) {
        if (!text || !target) return;
        this._ensureTooltipElement();
        if (this._tooltipTarget !== target) {
            this._hideTooltip();
            this._tooltipTarget = target;
            this._tooltipPreviousDescription = target.getAttribute("aria-describedby");
            const descriptionIds = (this._tooltipPreviousDescription || "").split(/\s+/).filter(Boolean);
            if (!descriptionIds.includes(this._tooltipId)) {
                descriptionIds.push(this._tooltipId);
                target.setAttribute("aria-describedby", descriptionIds.join(" "));
            }
        }
        if (this._tooltipTimer) clearTimeout(this._tooltipTimer);

        const tooltip = this._tooltipElement;
        tooltip.textContent = text;
        tooltip.hidden = false;
        tooltip.style.visibility = "hidden";
        const anchor = target.getBoundingClientRect();
        const bounds = tooltip.getBoundingClientRect();
        const margin = 8;
        const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
        const viewportHeight = document.documentElement.clientHeight || window.innerHeight;
        const left = Math.min(
            Math.max(margin, anchor.left + (anchor.width - bounds.width) / 2),
            Math.max(margin, viewportWidth - bounds.width - margin)
        );
        let top = anchor.top - bounds.height - margin;
        if (top < margin) top = anchor.bottom + margin;
        if (top + bounds.height > viewportHeight - margin) {
            top = Math.max(margin, viewportHeight - bounds.height - margin);
        }
        tooltip.style.left = `${left}px`;
        tooltip.style.top = `${top}px`;
        tooltip.style.visibility = "";
        if (dismissAfter) this._tooltipTimer = setTimeout(() => this._hideTooltip(), dismissAfter);
    }

    _hideTooltip() {
        if (this._tooltipTimer) {
            clearTimeout(this._tooltipTimer);
            this._tooltipTimer = null;
        }
        if (this._tooltipTarget) {
            if (this._tooltipPreviousDescription) {
                this._tooltipTarget.setAttribute("aria-describedby", this._tooltipPreviousDescription);
            } else {
                this._tooltipTarget.removeAttribute("aria-describedby");
            }
        }
        this._tooltipTarget = null;
        this._tooltipPreviousDescription = null;
        if (this._tooltipElement) this._tooltipElement.hidden = true;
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
        this._hideTooltip();
        this._initialized = false;
        this.shadowRoot.replaceChildren();
        this._tooltipElement = null;
        this._editor = null;
        this._hidden?.remove();
        this._hidden = null;
        if (this._tooltipAddedTabIndex) {
            if (this.getAttribute("tabindex") === "0") this.removeAttribute("tabindex");
            this._tooltipAddedTabIndex = false;
        }
        this.classList.remove(CustomControl.BASE_CLASS);
        return this;
    }
}
