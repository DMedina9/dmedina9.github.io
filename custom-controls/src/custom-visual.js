export class CustomVisualControl extends HTMLElement {
    static BASE_CLASS = "customVisualControls";

    static get observedAttributes() {
        return [];
    }

    constructor() {
        super();
        this.attachShadow({ mode: "open" });
        this._initialized = false;
    }

    connectedCallback() {
        this.classList.add(CustomVisualControl.BASE_CLASS);
        if (this._initialized) return;
        this._initialized = true;
        this.render();
    }

    render() {
        throw new Error(`${this.constructor.name} debe implementar render().`);
    }
}

export class CCAccordion extends CustomVisualControl {
    static get observedAttributes() {
        return ["single"];
    }

    render() {
        this.shadowRoot.innerHTML = `<style>
:host { display:block; color:var(--cc-text, #172033); }
::slotted(details) {
    margin-block:.4rem;
    border:1px solid var(--cc-control-border, #cbd5e1);
    border-radius:var(--cc-control-border-radius, .375rem);
    background:var(--cc-control-bg, #fff);
}
::slotted(details[open]) { border-color:var(--cc-accent, #2563eb); }
</style><slot></slot>`;
        this.addEventListener("toggle", event => {
            if (!this.hasAttribute("single") || !event.target.open ||
                event.target.parentElement !== this) return;
            for (const item of this.querySelectorAll(":scope > details[open]")) {
                if (item !== event.target) item.open = false;
            }
        }, true);
    }
}

export class CCMenu extends CustomVisualControl {
    static get observedAttributes() {
        return ["label", "orientation"];
    }

    render() {
        this.shadowRoot.innerHTML = `<style>
:host { display:block; color:var(--cc-text, #172033); }
nav { display:flex; flex-direction:column; gap:.25rem; }
:host([orientation="horizontal"]) nav { flex-direction:row; flex-wrap:wrap; }
::slotted(a), ::slotted(button) {
    display:block;
    padding:.5rem .7rem;
    border:1px solid transparent;
    border-radius:var(--cc-control-border-radius, .375rem);
    background:transparent;
    color:inherit;
    font:inherit;
    text-align:left;
    text-decoration:none;
    cursor:pointer;
}
::slotted(a:hover), ::slotted(button:hover) {
    border-color:var(--cc-control-border, #cbd5e1);
    background:var(--cc-control-bg, #fff);
}
</style><nav><slot></slot></nav>`;
        this._nav = this.shadowRoot.querySelector("nav");
        this._syncMenu();
    }

    attributeChangedCallback() {
        this._syncMenu();
    }

    _syncMenu() {
        if (this._nav) this._nav.setAttribute("aria-label", this.getAttribute("label") || "Menú");
    }
}

export class CCVisualTab extends CustomVisualControl {
    render() {
        this.shadowRoot.innerHTML = `<style>:host { display:block; }</style><slot></slot>`;
    }
}

export class CCTabs extends CustomVisualControl {
    constructor() {
        super();
        this._activeIndex = 0;
        this._observer = null;
    }

    connectedCallback() {
        super.connectedCallback();
        if (!this._observer) {
            this._observer = new MutationObserver(() => this._renderTabs());
            this._observer.observe(this, {
                childList: true,
                attributes: true,
                attributeFilter: ["label", "disabled"]
            });
        }
        this._renderTabs();
    }

    disconnectedCallback() {
        this._observer?.disconnect();
        this._observer = null;
    }

    render() {
        this.shadowRoot.innerHTML = `<style>
:host { display:block; min-width:0; color:var(--cc-text, #172033); }
.tab-list { display:flex; gap:.2rem; overflow-x:auto; border-bottom:1px solid var(--cc-control-border, #cbd5e1); }
button { flex:none; padding:.55rem .8rem; border:0; border-bottom:2px solid transparent; background:none; color:inherit; font:inherit; cursor:pointer; }
button[aria-selected="true"] { border-bottom-color:var(--cc-accent, #2563eb); color:var(--cc-accent, #2563eb); font-weight:600; }
button:focus-visible { outline:2px solid var(--cc-focus, #60a5fa); outline-offset:-2px; }
.tab-panel { padding:.8rem 0; }
::slotted(cc-tab) { display:block; }
</style><div class="tab-list" role="tablist"></div><div class="panels"></div>`;
        this._tabList = this.shadowRoot.querySelector(".tab-list");
        this._panels = this.shadowRoot.querySelector(".panels");
        this._tabList.addEventListener("keydown", event => this._handleTabKeydown(event));
    }

    _renderTabs() {
        if (!this._tabList || !this._panels) return;
        const tabs = [...this.children].filter(child => child instanceof CCVisualTab);
        this._activeIndex = Math.min(this._activeIndex, Math.max(tabs.length - 1, 0));
        if (tabs[this._activeIndex]?.hasAttribute("disabled")) {
            this._activeIndex = tabs.findIndex(tab => !tab.hasAttribute("disabled"));
            if (this._activeIndex < 0) this._activeIndex = 0;
        }
        this._tabList.replaceChildren();
        this._panels.replaceChildren();

        tabs.forEach((tab, index) => {
            const tabId = `${this._tabId(index)}-button`;
            const panelId = `${this._tabId(index)}-panel`;
            const slotName = `cc-tab-panel-${index}`;
            tab.slot = slotName;

            const button = document.createElement("button");
            button.type = "button";
            button.id = tabId;
            button.setAttribute("role", "tab");
            button.setAttribute("aria-controls", panelId);
            button.setAttribute("aria-selected", String(index === this._activeIndex));
            button.tabIndex = index === this._activeIndex ? 0 : -1;
            button.disabled = tab.hasAttribute("disabled");
            button.textContent = tab.getAttribute("label") || `Pestaña ${index + 1}`;
            button.addEventListener("click", () => this._activateTab(index));
            this._tabList.appendChild(button);

            const panel = document.createElement("section");
            panel.className = "tab-panel";
            panel.id = panelId;
            panel.setAttribute("role", "tabpanel");
            panel.setAttribute("aria-labelledby", tabId);
            panel.hidden = index !== this._activeIndex;
            const slot = document.createElement("slot");
            slot.name = slotName;
            panel.appendChild(slot);
            this._panels.appendChild(panel);
        });
    }

    _tabId(index) {
        if (!this._instanceId) this._instanceId = `cc-tabs-${CCTabs._nextId++}`;
        return `${this._instanceId}-${index}`;
    }

    _activateTab(index, focus = false) {
        const tabs = [...this.children].filter(child => child instanceof CCVisualTab);
        if (!tabs[index] || tabs[index].hasAttribute("disabled")) return;
        this._activeIndex = index;
        this._renderTabs();
        if (focus) this._tabList.children[index]?.focus();
        this.dispatchEvent(new CustomEvent("tabchange", {
            detail: { index, tab: tabs[index] },
            bubbles: true,
            composed: true
        }));
    }

    _handleTabKeydown(event) {
        const tabs = [...this.children].filter(child => child instanceof CCVisualTab);
        const enabled = tabs.map((tab, index) => tab.hasAttribute("disabled") ? -1 : index)
            .filter(index => index >= 0);
        if (!enabled.length) return;
        const current = enabled.indexOf(this._activeIndex);
        let next;
        if (event.key === "ArrowRight") next = enabled[(current + 1) % enabled.length];
        else if (event.key === "ArrowLeft") next = enabled[(current - 1 + enabled.length) % enabled.length];
        else if (event.key === "Home") next = enabled[0];
        else if (event.key === "End") next = enabled[enabled.length - 1];
        else return;
        event.preventDefault();
        this._activateTab(next, true);
    }
}
CCTabs._nextId = 1;

export class CCWindow extends CustomVisualControl {
    static get observedAttributes() {
        return ["title", "open"];
    }

    render() {
        this.shadowRoot.innerHTML = `<style>
:host { display:block; color:var(--cc-text, #172033); }
:host([hidden]) { display:none !important; }
.window { border:1px solid var(--cc-control-border, #cbd5e1); border-radius:.5rem; background:var(--cc-control-bg, #fff); box-shadow:0 4px 16px rgb(15 23 42 / 12%); }
header { display:flex; align-items:center; justify-content:space-between; gap:1rem; padding:.55rem .75rem; border-bottom:1px solid var(--cc-control-border, #cbd5e1); }
h2 { margin:0; font-size:1rem; }
button { padding:.25rem .55rem; border:1px solid var(--cc-control-border, #cbd5e1); border-radius:.3rem; background:transparent; color:inherit; font:inherit; cursor:pointer; }
.content { padding:.75rem; }
</style><section class="window"><header><h2></h2><button type="button" aria-label="Cerrar ventana">×</button></header><div class="content"><slot></slot></div></section>`;
        this.shadowRoot.querySelector("button").addEventListener("click", () => this.close());
        this._syncWindow();
    }

    attributeChangedCallback() {
        this._syncWindow();
    }

    _syncWindow() {
        if (!this.shadowRoot.querySelector("h2")) return;
        this.shadowRoot.querySelector("h2").textContent = this.getAttribute("title") || "Ventana";
        this.hidden = !this.hasAttribute("open");
    }

    show() {
        this.setAttribute("open", "");
        return this;
    }

    close() {
        if (!this.hasAttribute("open")) return this;
        this.removeAttribute("open");
        this.dispatchEvent(new CustomEvent("close", { bubbles: true, composed: true }));
        return this;
    }

    toggle() {
        return this.hasAttribute("open") ? this.close() : this.show();
    }
}
