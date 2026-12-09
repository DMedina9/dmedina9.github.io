import { CustomControl } from "./custom-control.js";

const SVG_NS = "http://www.w3.org/2000/svg";

export class CCChart extends CustomControl {
    static get observedAttributes() {
        return [...super.observedAttributes, "type", "category-field", "value-field", "title"];
    }

    constructor() {
        super();
        this._data = [];
        this._chartType = "column";
        this._categoryField = "label";
        this._valueField = "value";
    }

    render() {
        this.shadowRoot.innerHTML = `<style>
:host { display:block; width:100%; min-width:0; color:var(--cc-text, #172033); }
svg { display:block; width:100%; height:auto; overflow:visible; font-family:inherit; }
.bar { fill:var(--cc-chart-bar, #3985d6); }
.axis, .gridline { stroke:var(--cc-chart-axis, #cbd5e1); stroke-width:1; }
.gridline { stroke-dasharray:3 3; }
text { fill:currentColor; font-size:11px; }
.chart-title { font-size:15px; font-weight:600; }
</style><svg class="cc-chart" viewBox="0 0 720 360" role="img"></svg>`;
        this._svg = this.shadowRoot.querySelector("svg");
        this.renderChart();
    }

    setChartType(type) {
        if (!["column", "bar", "line"].includes(type)) {
            throw new TypeError("Tipo de gráfica no soportado. Usa column, bar o line.");
        }
        this._chartType = type;
        this.renderChart();
        return this;
    }

    setFields(categoryField, valueField) {
        this._categoryField = categoryField;
        this._valueField = valueField;
        this.renderChart();
        return this;
    }

    getValue() {
        return this._data.map(item => ({ ...item }));
    }

    getValueFromEditor() {
        return this.getValue();
    }

    setValue(value) {
        this._data = Array.isArray(value) ? value.map(item => ({ ...item })) : [];
        this._writeValue(this._data);
        this.renderChart();
        return this;
    }

    _svgElement(tag, attrs = {}, text) {
        const element = document.createElementNS(SVG_NS, tag);
        for (const [key, value] of Object.entries(attrs)) {
            element.setAttribute(key, String(value));
        }
        if (text !== undefined) element.textContent = String(text);
        return element;
    }

    renderChart() {
        if (!this._svg) return;

        const W = 720, H = 360;
        const margin = { top: 42, right: 24, bottom: 58, left: 54 };
        const plotW = W - margin.left - margin.right;
        const plotH = H - margin.top - margin.bottom;
        const values = this._data.map(item => Number(item[this._valueField]) || 0);
        const max = Math.max(0, ...values) || 1;
        const min = Math.min(0, ...values);
        const range = max - min || 1;
        const baselineY = margin.top + (max / range) * plotH;

        this._svg.replaceChildren();

        const title = this.getAttribute("title");
        if (title) {
            this._svg.appendChild(this._svgElement("text", {
                x: W / 2, y: 22, "text-anchor": "middle", class: "chart-title"
            }, title));
        }

        // Líneas horizontales y etiquetas del eje Y.
        for (let i = 0; i <= 4; i++) {
            const value = max - (range * i / 4);
            const y = margin.top + plotH * i / 4;
            this._svg.appendChild(this._svgElement("line", {
                x1: margin.left, y1: y, x2: W - margin.right, y2: y, class: "gridline"
            }));
            this._svg.appendChild(this._svgElement("text", {
                x: margin.left - 8, y: y + 4, "text-anchor": "end"
            }, Number(value.toFixed(2))));
        }

        this._svg.appendChild(this._svgElement("line", {
            x1: margin.left, y1: baselineY, x2: W - margin.right, y2: baselineY, class: "axis"
        }));

        const count = Math.max(this._data.length, 1);
        const slot = plotW / count;

        if (this._chartType === "line") {
            const points = this._data.map((item, index) => {
                const value = Number(item[this._valueField]) || 0;
                return {
                    x: margin.left + slot * (index + .5),
                    y: margin.top + ((max - value) / range) * plotH,
                    label: item[this._categoryField] ?? "",
                    value
                };
            });

            if (points.length) {
                this._svg.appendChild(this._svgElement("polyline", {
                    points: points.map(p => `${p.x},${p.y}`).join(" "),
                    fill: "none",
                    stroke: "var(--cc-chart-bar, #3985d6)",
                    "stroke-width": 3,
                    "stroke-linejoin": "round",
                    "stroke-linecap": "round"
                }));

                points.forEach(point => {
                    this._svg.appendChild(this._svgElement("circle", {
                        cx: point.x, cy: point.y, r: 4, class: "bar"
                    }));
                });
            }
        } else {
            this._data.forEach((item, index) => {
                const value = Number(item[this._valueField]) || 0;
                const x = this._chartType === "bar"
                    ? margin.left
                    : margin.left + index * slot + slot * .18;
                const y = this._chartType === "bar"
                    ? margin.top + index * (plotH / count) + 5
                    : margin.top + ((max - value) / range) * plotH;
                const width = this._chartType === "bar"
                    ? Math.max(0, ((value - min) / range) * plotW)
                    : slot * .64;
                const height = this._chartType === "bar"
                    ? Math.max(1, plotH / count - 10)
                    : Math.max(0, baselineY - y);

                this._svg.appendChild(this._svgElement("rect", {
                    x, y, width, height, rx: 3, class: "bar"
                }));
            });
        }

        this._data.forEach((item, index) => {
            const label = item[this._categoryField] ?? "";
            if (this._chartType === "bar") {
                const y = margin.top + index * (plotH / count) + plotH / count / 2 + 4;
                this._svg.appendChild(this._svgElement("text", {
                    x: margin.left - 8, y, "text-anchor": "end"
                }, label));
            } else {
                this._svg.appendChild(this._svgElement("text", {
                    x: margin.left + index * slot + slot / 2,
                    y: H - margin.bottom + 22,
                    "text-anchor": "middle"
                }, label));
            }
        });
    }
}
