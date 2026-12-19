export class CustomControl extends HTMLElement {
    static BASE_CLASS = "customControls";
    static _nextTooltipId = 1;

    static _refreshDependencyBindings(scope) {
        const controls = [...scope.querySelectorAll(".customControls")]
            .filter(control => control instanceof CustomControl);
        const refresh = controls.filter(control =>
            control._bindDependencySources() || control._dependencyNeedsRefresh
        );
        for (const control of refresh) control._refreshControlDependencies();
    }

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
        this._dependencies = null;
        this._dependencySources = new Set();
        this._dependencyDependents = new Set();
        this._dependencyNeedsRefresh = false;
        this._dependencyState = { visible: true, enabled: true, required: false };
        this._dependencyPropagationPath = null;
        this._preserveInvalidOption = false;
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
        CustomControl._refreshDependencyBindings(this._getDependencyScope());
    }

    disconnectedCallback() {
        this._unbindDependencySources();
        for (const dependent of [...this._dependencyDependents]) {
            dependent._bindDependencySources();
        }
    }

    attributeChangedCallback(name, oldValue, newValue) {
        if (oldValue === newValue || !this._initialized) return;

        if (name === "value") {
            this.setValue(newValue ?? "");
        } else if (name === "name") {
            this._hidden.name = newValue ?? "";
            CustomControl._refreshDependencyBindings(this._getDependencyScope());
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
        if (this._hidden) {
            this._hidden.disabled = this.hasAttribute("disabled") ||
                this.hasAttribute("data-cc-dependency-disabled");
        }
        if (!this._editor) return;

        this._editor.disabled = this.hasAttribute("disabled") ||
            this.hasAttribute("data-cc-dependency-disabled");

        if ("readOnly" in this._editor) {
            this._editor.readOnly = this.hasAttribute("readonly");
        }

        if ("required" in this._editor) {
            this._editor.required = this.hasAttribute("required") ||
                this.hasAttribute("data-cc-dependency-required");
        }

        if ("placeholder" in this._editor) {
            this._editor.placeholder = this.getAttribute("placeholder") || "";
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
        this._writeValue(normalized);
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
        if (name === "disabled") return !this.isEnabled();
        if (name === "readonly") return this.hasAttribute("readonly");
        if (name === "required") {
            return this.hasAttribute("required") ||
                this.hasAttribute("data-cc-dependency-required");
        }
        if (name === "dependsOn") return this.dependsOn;
        return this.getAttribute(name);
    }

    setProperty(name, value) {
        if (name === "value") return this.setValue(value);
        if (name === "dependsOn") return this.setDependencies(value);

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
        return !this.hasAttribute("disabled") &&
            !this.hasAttribute("data-cc-dependency-disabled");
    }

    setReadOnly(readOnly) {
        return this.setProperty("readonly", !!readOnly);
    }

    get dependsOn() {
        return this._dependencies;
    }

    set dependsOn(dependencies) {
        this.setDependencies(dependencies);
    }

    setDependencies(dependencies) {
        if (dependencies != null) {
            const fields = Array.isArray(dependencies.field)
                ? dependencies.field
                : [dependencies.field];
            if (!fields.length || fields.some(field => typeof field !== "string" || !field.trim())) {
                throw new TypeError("dependsOn requiere field con el name de uno o más controles.");
            }
        }

        this._unbindDependencySources();
        this._dependencies = dependencies ?? null;
        this._dependencyState = { visible: true, enabled: true, required: false };
        this._dependencyNeedsRefresh = !!this._dependencies;
        this.removeAttribute("data-cc-dependency-hidden");
        this.removeAttribute("data-cc-dependency-disabled");
        this.removeAttribute("data-cc-dependency-required");
        this._syncAttributes();
        if (this.isConnected && this._dependencies) {
            this._bindDependencySources();
            this._refreshControlDependencies();
        }
        return this;
    }

    refreshControlDependencies() {
        this._dependencyNeedsRefresh = true;
        this._bindDependencySources();
        this._refreshControlDependencies();
        return this;
    }

    _getDependencyScope() {
        return this.closest("form") || this.ownerDocument;
    }

    _bindDependencySources() {
        const nextSources = new Set();
        if (this.isConnected && this._dependencies) {
            const scope = this._getDependencyScope();
            const fields = Array.isArray(this._dependencies.field)
                ? this._dependencies.field
                : [this._dependencies.field];
            for (const candidate of scope.querySelectorAll(".customControls")) {
                if (candidate === this || !(candidate instanceof CustomControl)) continue;
                if (candidate._getDependencyScope() !== scope) continue;
                if (fields.includes(candidate.getName())) nextSources.add(candidate);
            }
        }

        const changed = nextSources.size !== this._dependencySources.size ||
            [...nextSources].some(source => !this._dependencySources.has(source));
        if (changed) {
            this._unbindDependencySources();
            this._dependencySources = nextSources;
            for (const source of nextSources) source._dependencyDependents.add(this);
        }
        return changed;
    }

    _unbindDependencySources() {
        for (const source of this._dependencySources) {
            source._dependencyDependents.delete(this);
        }
        this._dependencySources.clear();
    }

    _refreshControlDependencies() {
        if (!this._dependencies) return;
        this._dependencyNeedsRefresh = false;
        if (!this._dependencySources.size) return;
        for (const source of this._dependencySources) {
            this._applyControlDependencies(source, [source]);
        }
    }

    _applyControlDependencies(source, path) {
        if (path.includes(this) || path.length >= 20) {
            this.dispatchEvent(new CustomEvent("dependencyerror", {
                detail: {
                    field: this.getName(),
                    sourceField: source.getName(),
                    chain: [...path, this].map(control => control.getName()),
                    reason: path.includes(this) ? "cycle" : "depth-limit"
                },
                bubbles: true,
                composed: true
            }));
            return;
        }

        const dependency = this._dependencies;
        const sourceField = source.getName();
        const values = Object.fromEntries([...this._dependencySources].map(parent => [
            parent.getName(),
            parent.getValue()
        ]));
        const context = {
            control: this,
            source,
            sourceField,
            field: this.getName(),
            value: source.getValue(),
            values,
            currentValue: this.getValue()
        };
        const resolve = (spec, fallback) => {
            if (typeof spec === "function") return spec(context);
            if (spec && typeof spec === "object" && !Array.isArray(spec)) {
                const key = String(context.value ?? "");
                return Object.prototype.hasOwnProperty.call(spec, key) ? spec[key] : fallback;
            }
            return spec === undefined ? fallback : spec;
        };

        const patch = {};
        if (dependency.options !== undefined) {
            const options = resolve(dependency.options, []);
            patch.options = Array.isArray(options) ? options : [];
        }
        for (const property of ["visible", "enabled", "required"]) {
            if (dependency[property] !== undefined) {
                const fallback = property === "required" ? false : true;
                patch[property] = !!resolve(dependency[property], fallback);
            }
        }
        if (typeof dependency.handler === "function") {
            const result = dependency.handler(context);
            if (result && typeof result === "object") Object.assign(patch, result);
        }
        if (typeof dependency.value === "function" ||
            (dependency.value && typeof dependency.value === "object" && !Array.isArray(dependency.value))) {
            const value = resolve(dependency.value, this.getValue());
            if (value !== undefined) patch.value = value;
        }

        const previousPath = this._dependencyPropagationPath;
        const previousPreserveInvalid = this._preserveInvalidOption;
        const previousValue = this._hidden?.value;
        this._dependencyPropagationPath = [...path, this];
        try {
            if (Array.isArray(patch.options) && typeof this.setOptions === "function") {
                this._preserveInvalidOption = dependency.clearInvalid === false;
                this.setOptions(patch.options);
            }
            if (patch.value !== undefined) this.setValue(patch.value);
            if (Array.isArray(patch.options) && typeof this.setOptions === "function" &&
                dependency.clearInvalid !== false) {
                const optionValues = new Set(patch.options.map(option =>
                    String(option?.value ?? option?.id ?? option ?? "")
                ));
                const currentValue = this.getValue();
                if (Array.isArray(currentValue)) {
                    const validValues = currentValue.filter(value => optionValues.has(String(value)));
                    if (validValues.length !== currentValue.length) this.setValue(validValues);
                } else if (currentValue !== "" && currentValue != null &&
                    !optionValues.has(String(currentValue))) {
                    this.setValue("");
                }
            }

            for (const property of ["visible", "enabled", "required"]) {
                if (patch[property] === undefined) continue;
                this._dependencyState[property] = !!patch[property];
            }
            this.toggleAttribute("data-cc-dependency-hidden", !this._dependencyState.visible);
            this.toggleAttribute("data-cc-dependency-disabled", !this._dependencyState.enabled);
            this.toggleAttribute("data-cc-dependency-required", this._dependencyState.required);
            this._syncAttributes();
        } finally {
            this._dependencyPropagationPath = previousPath;
            this._preserveInvalidOption = previousPreserveInvalid;
        }
        if (previousValue !== this._hidden?.value) {
            this.dispatchEvent(new CustomEvent("change", {
                detail: {
                    value: this.getValue(),
                    dependency: true,
                    sourceField
                },
                bubbles: true,
                composed: true
            }));
        }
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
            const serialized = typeof value === "string"
                ? value
                : JSON.stringify(value ?? "");
            const changed = this._hidden.value !== serialized;
            this._hidden.value = serialized;
            if (changed) {
                const path = this._dependencyPropagationPath || [this];
                for (const dependent of [...this._dependencyDependents]) {
                    dependent._applyControlDependencies(this, path);
                }
            }
        }
    }

    validate() {
        if (!this.hasAttribute("required") &&
            !this.hasAttribute("data-cc-dependency-required")) return true;
        const value = this.getValue();
        if (Array.isArray(value)) return value.length > 0;
        return value !== "" && value !== null && value !== undefined;
    }

    destroy() {
        this._hideTooltip();
        this._unbindDependencySources();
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
