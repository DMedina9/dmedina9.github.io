import { CustomControl } from "./custom-control.js";
import {
    CCInput, CCNumber, CCDate, CCSelect, CCList, CCAutocomplete,
    CCRadioGroup, CCCheckbox, CCToggle, CCTextarea
} from "./custom-form.js";
import { CCGrid } from "./custom-grid.js";
import {
    CustomVisualControl, CCAccordion, CCMenu, CCVisualTab, CCTabs, CCWindow
} from "./custom-visual.js";
import { CCChart } from "./custom-chart.js";

const formDefinitions = {
    "cc-input": CCInput,
    "cc-number": CCNumber,
    "cc-date": CCDate,
    "cc-select": CCSelect,
    "cc-list": CCList,
    "cc-autocomplete": CCAutocomplete,
    "cc-radio-group": CCRadioGroup,
    "cc-checkbox": CCCheckbox,
    "cc-toggle": CCToggle,
    "cc-textarea": CCTextarea,
    "cc-grid": CCGrid
};

const visualDefinitions = {
    "cc-accordion": CCAccordion,
    "cc-menu": CCMenu,
    "cc-tab": CCVisualTab,
    "cc-tabs": CCTabs,
    "cc-window": CCWindow,
    "cc-chart": CCChart
};

for (const [tagName, constructor] of Object.entries({ ...formDefinitions, ...visualDefinitions })) {
    if (!customElements.get(tagName)) {
        customElements.define(tagName, constructor);
    }
}

export class CustomVisuals {
    static getAll(root = document) {
        return Array.from(root.querySelectorAll(".customVisualControls"));
    }

    static get(id, root = document) {
        return this.getAll(root).find(control => control.id === id) ?? null;
    }
}

export class CustomControlThemes {
    static THEMES = Object.freeze(["light", "dark", "ocean", "forest"]);

    static set(name) {
        if (!this.THEMES.includes(name)) {
            throw new TypeError(`Tema no soportado. Usa: ${this.THEMES.join(", ")}.`);
        }
        document.documentElement.setAttribute("data-cc-theme", name);
        return name;
    }

    static get() {
        return document.documentElement.getAttribute("data-cc-theme") || "light";
    }

    static reset() {
        document.documentElement.removeAttribute("data-cc-theme");
        return "light";
    }
}

export class CustomControls {
    static getAll(root = document) {
        return Array.from(root.querySelectorAll(".customControls"));
    }

    static get(name, root = document) {
        return this.getAll(root).find(control => control.getName() === name) ?? null;
    }

    static serialize(root = document) {
        const result = {};
        for (const control of this.getAll(root)) {
            const name = control.getName();
            if (!name || !control.isEnabled()) continue;

            const value = control.getValue();
            if (Object.hasOwn(result, name)) {
                if (!Array.isArray(result[name])) result[name] = [result[name]];
                result[name].push(value);
            } else {
                result[name] = value;
            }
        }
        return result;
    }

    static setValues(values, root = document) {
        for (const control of this.getAll(root)) {
            const name = control.getName();
            if (name && Object.hasOwn(values, name)) {
                control.setValue(values[name]);
            }
        }
    }

    static validate(root = document) {
        let valid = true;
        for (const control of this.getAll(root)) {
            if (!control.isEnabled() || control.hidden ||
                control.hasAttribute("data-cc-dependency-hidden")) continue;
            if (!control.validate()) {
                valid = false;
                control.dispatchEvent(new CustomEvent("invalid", {
                    bubbles: true,
                    composed: true
                }));
            }
        }
        return valid;
    }

    static reset(root = document) {
        for (const control of this.getAll(root)) {
            const initial = control.getAttribute("value") ?? control.getDefaultValue();
            control.setValue(initial);
        }
    }
}

export {
    CustomControl,
    CustomVisualControl,
    CCInput,
    CCNumber,
    CCDate,
    CCSelect,
    CCList,
    CCAutocomplete,
    CCRadioGroup,
    CCCheckbox,
    CCToggle,
    CCTextarea,
    CCGrid,
    CCChart,
    CCAccordion,
    CCMenu,
    CCVisualTab,
    CCTabs,
    CCWindow
};
