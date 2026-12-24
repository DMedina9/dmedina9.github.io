# CustomControls

Librería de controles HTML basada en Web Components nativos. No requiere jQuery, jqWidgets ni bibliotecas externas.

## Requisitos

- Navegador moderno con soporte para ES Modules, Custom Elements, Shadow DOM y SVG.
- Servir los archivos mediante HTTP/HTTPS (por ejemplo, `npx serve .`); los módulos ES pueden bloquearse al abrir `file://`.

## Controles de formulario

Estos controles heredan de `CustomControl`, reciben la clase `customControls` y crean un `input[type=hidden].cc-value` para enviar su valor al servidor.

| Etiqueta | Descripción |
|---|---|
| `<cc-input>` | Entrada de texto y tipos HTML compatibles |
| `<cc-number>` | Entrada numérica |
| `<cc-date>` | Selector de fecha nativo |
| `<cc-select>` | Lista desplegable; admite `multiple` |
| `<cc-list>` | Lista de selección visible; admite selección múltiple |
| `<cc-autocomplete>` | Entrada con sugerencias filtrables y navegación por teclado |
| `<cc-radio-group>` | Grupo de opciones de selección única |
| `<cc-checkbox>` | Casilla con valores configurables |
| `<cc-toggle>` | Interruptor con valores configurables, como una casilla |
| `<cc-textarea>` | Texto multilínea |
| `<cc-grid>` | Tabla editable; serializa todos sus registros |

## Controles visuales

Estos controles heredan de `CustomVisualControl`, usan la clase `customVisualControls` y no crean campos ocultos ni agregan valores a `FormData`.

| Etiqueta | Descripción |
|---|---|
| `<cc-accordion>` | Contenedor de secciones `<details>`; `single` permite abrir una sección a la vez |
| `<cc-tabs>` y `<cc-tab>` | Pestañas accesibles con navegación por flechas, Inicio y Fin |
| `<cc-menu>` | Menú de navegación con enlaces y botones; `orientation="horizontal"` lo acomoda en fila |
| `<cc-window>` | Panel visual con título y botón de cierre; se controla con `open`, `show()`, `close()` y `toggle()` |
| `<cc-chart>` | Gráfica SVG (column, bar, line); visualiza datos sin enviarlos como campo de formulario |

## Instalación

Incluye `src/custom-controls.css` y carga el módulo:

```html
<link rel="stylesheet" href="./src/custom-controls.css">
<script type="module" src="./src/custom-controls.js"></script>
```

## Ejemplo

```html
<form id="form">
  <cc-input name="Nombre" required placeholder="Nombre" tooltip="Escribe el nombre completo"></cc-input>
  <cc-number name="Edad" min="0" max="120"></cc-number>
  <cc-date name="Fecha"></cc-date>

  <cc-select name="Tipo">
    <option value="">Seleccione</option>
    <option value="A">Tipo A</option>
    <option value="B">Tipo B</option>
  </cc-select>

  <cc-autocomplete name="Ciudad" placeholder="Busca una ciudad"></cc-autocomplete>
  <cc-list name="Intereses" multiple></cc-list>
  <cc-radio-group name="Prioridad"></cc-radio-group>

  <cc-checkbox name="Activo" true-value="S" false-value="N">
    Activo
  </cc-checkbox>

  <cc-toggle name="Disponible" true-value="S" false-value="N">
    Disponible
  </cc-toggle>

  <cc-textarea name="Notas"></cc-textarea>
  <cc-grid name="Detalle"></cc-grid>
  <button>Enviar</button>
</form>

<cc-chart title="Resumen"></cc-chart>
```

Cada control de formulario crea un `input[type=hidden].cc-value` como hijo directo del custom element. Ese input tiene el atributo `name` del componente y participa en `FormData` y en el envío convencional del formulario. El editor visual vive dentro del Shadow DOM.

Los controles de formulario aceptan el atributo `tooltip`. El texto aparece al pasar el puntero o enfocar el control; en dispositivos táctiles se muestra al tocarlo y se cierra al perder el foco, pulsar Escape o después de unos segundos. En pantallas pequeñas se mantiene dentro del viewport y cerca del control.

## Controles de selección

`cc-autocomplete` filtra sus opciones mientras se escribe. `ArrowUp`/`ArrowDown` recorren las sugerencias, `Enter` selecciona y `Escape` las cierra. Por defecto, el valor se establece al elegir una opción; agrega `freeform` para aceptar texto libre. Puedes limitar las sugerencias con `max-results`.

`cc-list` presenta una lista siempre visible y usa un `<select>` nativo; acepta `multiple` y `size` (cinco filas por defecto). Cuando es múltiple, `getValue()` devuelve un arreglo y el valor del input oculto enviado en el formulario es JSON.

`cc-radio-group` presenta opciones de selección única; `orientation="horizontal"` las acomoda en fila.

Los tres controles leen elementos `<option>` declarados como hijos o reciben las opciones por JavaScript:

```html
<cc-autocomplete name="Ciudad" aria-label="Ciudad" required>
  <option value="cdmx">Ciudad de México</option>
  <option value="gdl">Guadalajara</option>
</cc-autocomplete>
<cc-list name="Intereses" aria-label="Intereses" multiple size="4"></cc-list>
<cc-radio-group name="Prioridad" aria-label="Prioridad" orientation="horizontal"></cc-radio-group>
```

```js
const opciones = [
  { value: "cdmx", label: "Ciudad de México" },
  { value: "gdl", label: "Guadalajara" },
  { value: "mty", label: "Monterrey", disabled: true }
];

document.querySelector("cc-autocomplete").setOptions(opciones);
document.querySelector("cc-list").setOptions(opciones);
document.querySelector("cc-radio-group").setOptions([
  { value: "normal", label: "Normal" },
  { value: "urgente", label: "Urgente" }
]);
```

## Dependencias entre controles

Como en las columnas del grid, un control puede reaccionar al valor de otros controles por su atributo `name`. Configúralo con `setDependencies()` o la propiedad `dependsOn`:

```js
const pais = document.querySelector('[name="Pais"]');
const region = document.querySelector('[name="Region"]');

region.setDependencies({
  field: "Pais",
  options: {
    mx: [
      { value: "jalisco", label: "Jalisco" },
      { value: "yucatan", label: "Yucatán" }
    ],
    us: [
      { value: "california", label: "California" },
      { value: "texas", label: "Texas" }
    ]
  },
  enabled: ({ value }) => !!value,
  required: ({ value }) => !!value
});

// setValue() también actualiza los controles dependientes.
pais.setValue("mx");
```

`field` acepta un nombre o un arreglo de nombres. Las opciones del control dependiente se actualizan automáticamente y, por defecto, se limpian valores que ya no están disponibles. Usa `clearInvalid: false` para conservarlos. `options` acepta un arreglo, una función o un mapa indexado por el valor del control origen. Esto aplica a `cc-select`, `cc-list`, `cc-autocomplete` y `cc-radio-group`.

También se pueden calcular valores y configurar visibilidad, habilitación y obligatoriedad:

```js
total.setDependencies({
  field: ["Cantidad", "Precio"],
  value: ({ values }) => Number(values.Cantidad || 0) * Number(values.Precio || 0)
});

detalle.dependsOn = {
  field: "Tipo",
  visible: ({ value }) => value !== "simple",
  enabled: ({ value }) => value !== "",
  required: ({ value }) => value === "completo",
  handler: ({ value }) => ({ value: value === "completo" ? "pendiente" : "" })
};

// Vuelve a evaluar funciones si dependen de datos externos al control origen.
detalle.refreshControlDependencies();
```

Las funciones reciben `control`, `source`, `sourceField`, `field`, `value` (valor del control origen), `values` (valores de los orígenes declarados) y `currentValue`. Las dependencias se encadenan, y si se detecta un ciclo se emite `dependencyerror`. Los controles dependientes deshabilitados no se validan ni se incluyen en la serialización/envío del formulario.

## Personalización visual

Los estilos internos consumen variables CSS heredables desde el elemento del control, por lo que se pueden establecer desde la página anfitriona. Coloca las reglas después de `custom-controls.css`:

```css
.customControls,
.customVisualControls {
  --cc-control-bg: #f8fafc;
  --cc-text: #172554;
  --cc-control-border: #94a3b8;
  --cc-focus: #7c3aed;
  --cc-accent: #7c3aed;
  --cc-grid-header-bg: #ede9fe;
  --cc-grid-header-hover-bg: #ddd6fe;
  --cc-tooltip-bg: #1e1b4b;
}
```

La librería incluye los temas `light`, `dark`, `ocean` y `forest`. El tema se aplica en cascada a todos los controles de formulario y visuales, y se puede cambiar en ejecución o declarar en HTML:

```js
import { CustomControlThemes } from "./src/custom-controls.js";

CustomControlThemes.set("dark"); // Todo el documento
CustomControlThemes.get(); // "dark", "ocean", etc.
CustomControlThemes.reset(); // Regresa al estilo claro predeterminado
```

También puedes declararlo sin JavaScript con `<html data-cc-theme="forest">`. El tema se aplica globalmente a controles actuales y futuros. Los nombres disponibles están en `CustomControlThemes.THEMES`; un nombre no soportado produce un `TypeError`.

Variables disponibles:

| Ámbito | Variables |
|---|---|
| Controles | `--cc-text`, `--cc-muted`, `--cc-control-bg`, `--cc-input-bg` (alias compatible), `--cc-control-border`, `--cc-control-border-radius`, `--cc-control-padding`, `--cc-focus`, `--cc-accent`, `--cc-danger`, `--cc-disabled-opacity` |
| Casillas e interruptores | `--cc-checkbox-size`, `--cc-checkbox-accent`, `--cc-toggle-width`, `--cc-toggle-height`, `--cc-toggle-thumb-size`, `--cc-toggle-thumb-offset`, `--cc-toggle-checked-translate`, `--cc-toggle-off-bg`, `--cc-toggle-off-border`, `--cc-toggle-on-bg`, `--cc-toggle-on-border`, `--cc-toggle-thumb-bg`, `--cc-toggle-thumb-shadow` |
| Autocomplete | `--cc-autocomplete-max-height`, `--cc-autocomplete-bg`, `--cc-autocomplete-border`, `--cc-autocomplete-radius`, `--cc-autocomplete-shadow`, `--cc-autocomplete-option-padding`, `--cc-autocomplete-active-bg` |
| Botones | `--cc-button-bg`, `--cc-button-text`, `--cc-button-border`, `--cc-button-border-radius`, `--cc-button-padding` |
| Grid | `--cc-grid-border`, `--cc-grid-border-radius`, `--cc-grid-search-padding`, `--cc-grid-search-radius`, `--cc-grid-filter-radius`, `--cc-grid-cell-radius`, `--cc-grid-row-border`, `--cc-grid-cell-padding`, `--cc-grid-cell-border`, `--cc-grid-header-bg`, `--cc-grid-header-hover-bg`, `--cc-grid-header-text`, `--cc-grid-filter-bg`, `--cc-grid-card-bg`, `--cc-grid-card-border`, `--cc-grid-card-radius`, `--cc-grid-card-shadow`, `--cc-grid-label`, `--cc-grid-resizer`, `--cc-grid-disabled-opacity`, `--cc-grid-host-disabled-opacity` |
| Gráfica | `--cc-chart-bar`, `--cc-chart-axis` |
| Tooltips | `--cc-tooltip-bg`, `--cc-tooltip-text`, `--cc-tooltip-bc`, `--cc-tooltip-max-width`, `--cc-tooltip-padding`, `--cc-tooltip-radius`, `--cc-tooltip-shadow`, `--cc-tooltip-font-size` |

## API de controles de formulario

```js
control.getValue();
control.setValue(value);
control.getProperty(name);
control.setProperty(name, value);
control.getName();
control.setName(name);
control.getElement();
control.getEditor();
control.getHidden();
control.setEnabled(boolean);
control.isEnabled();
control.setReadOnly(boolean);
control.setVisible(boolean);
control.validate();
control.setDependencies(spec);
control.refreshControlDependencies();
control.destroy();
```

`setValue()` devuelve la instancia para permitir encadenamiento.

## Grid

El Grid es una tabla HTML nativa con ordenamiento, paginación, filtros, selección y edición. No utiliza dependencias externas. Las acciones de agregar y eliminar están desactivadas por defecto y se habilitan explícitamente.

En escritorio, cada encabezado de columna se puede redimensionar arrastrando su borde derecho. También se puede enfocar el separador y usar las flechas izquierda/derecha (10 px; `Shift` para 1 px). El ancho solicitado no baja de 84 px para dar espacio a los editores; encabezados o contenido pueden requerir un ancho mayor. Si las columnas exceden el espacio disponible, la tabla permite desplazamiento horizontal.

### Configuración desde HTML

```html
<cc-grid
  name="Detalle"
  actions="add,delete"
  sortable
  filterable
  pageable
  editable
  selection-mode="multiple"
  page-size="10">
</cc-grid>
```

Atributos disponibles:

| Atributo | Valores | Descripción |
|---|---|---|
| `actions` | `add`, `delete`, `add,delete`, `none` | Habilita el botón Agregar y/o las acciones de eliminación. |
| `sortable` | booleano | Permite ordenar haciendo clic en los encabezados: ascendente, descendente y orden original. `Shift + clic` agrega o recorre otro criterio; al volver a original, se elimina ese criterio. |
| `filterable` | booleano | Muestra búsqueda global y filtros por columna. |
| `pageable` | booleano | Activa la paginación. |
| `page-size` | número | Registros por página (predeterminado: 10). |
| `editable` | booleano | Permite editar las celdas directamente. |
| `selection-mode` | `none`, `single`, `multiple` | Tipo de selección de filas. |

### Configuración y datos desde JavaScript

```js
const grid = document.querySelector("cc-grid");

grid.setColumns([
  { field: "id", text: "ID", type: "number", width: "90px" },
  { field: "nombre", text: "Nombre", type: "string", tooltip: "Nombre de la persona" },
  { field: "cantidad", text: "Cantidad", type: "number" }
]);

grid.setValue([
  { id: 1, nombre: "Registro 1", cantidad: 12 },
  { id: 2, nombre: "Registro 2", cantidad: 25 }
]);

// Acciones configurables (también se pueden habilitar por separado).
grid.setActions({ add: true, delete: true });

grid.addRow({ id: 3, nombre: "Registro 3", cantidad: 8 });
grid.deleteRow(0);                 // Índice del arreglo completo, no de la página.
grid.deleteSelected();

// Opciones adicionales.
grid.setOptions({
  sortable: true,
  filterable: true,
  pageable: true,
  editable: true,
  pageSize: 20,
  selectionMode: "multiple"
});

grid.sortBy("nombre");
grid.setFilter("nombre", "registro");
grid.clearFilters();
grid.clearSort();
grid.setPageSize(10);
grid.setPage(2);

console.log(grid.getValue());          // Todos los registros.
console.log(grid.getSelectedRows());  // Registros seleccionados.
```

Las columnas admiten `type: "checkbox"` y `type: "toggle"` para valores booleanos; `toggle` presenta un interruptor. También se admite `type: "textarea"` para texto multilínea. Los campos `number` aceptan `min` y `max`.

Cada columna admite `tooltip` con un texto de ayuda propio. Se muestra al pasar el puntero o enfocar el encabezado/celda; en pantallas táctiles, al tocar la celda. El tooltip se posiciona cerca de la columna sin salirse del viewport.

Las columnas también pueden definir `render(context)` para presentar contenido personalizado en una celda. El contexto incluye `row`, `rowIndex`, `field`, `value`, `grid`, `cell` y `rowElement`; devuelve un nodo DOM para insertarlo en la celda. `grid.updateRow(index, values)` actualiza los datos de una fila y emite `change` sin volver a renderizar la tabla.

### Dependencias entre columnas por renglón

Cada columna puede declarar `dependsOn`. Las reglas se evalúan sobre el mismo objeto de fila, por lo que una edición nunca modifica las opciones o los valores de los demás renglones.

```js
const grid = document.querySelector("cc-grid");

grid.setColumns([
  { field: "categoria", text: "Categoría", type: "select", options: [
    { value: "electronica", label: "Electrónica" },
    { value: "muebles", label: "Muebles" }
  ]},
  {
    field: "subcategoria", text: "Subcategoría", type: "select",
    dependsOn: {
      field: "categoria",
      options: {
        electronica: [
          { value: "computadoras", label: "Computadoras" },
          { value: "telefonia", label: "Telefonía" }
        ],
        muebles: [
          { value: "oficina", label: "Oficina" },
          { value: "hogar", label: "Hogar" }
        ]
      }
    }
  },
  {
    field: "precio", text: "Precio", type: "number",
    dependsOn: {
      field: "subcategoria",
      handler: ({ value }) => ({
        value: ({ computadoras: 15000, telefonia: 8000, oficina: 3500, hogar: 5000 })[value] ?? 0
      })
    }
  }
]);

grid.setValue([
  { categoria: "electronica", subcategoria: "computadoras", precio: 15000 },
  { categoria: "muebles", subcategoria: "oficina", precio: 3500 }
]);
```

Propiedades admitidas dentro de `dependsOn`:

| Propiedad | Descripción |
|---|---|
| `field` | Campo o arreglo de campos de los que depende esta columna. |
| `options` | Arreglo de opciones, función que devuelve un arreglo o mapa cuyo índice es el valor del campo padre. Para columnas `type: "select"`. |
| `value` | Función o mapa para calcular el valor de la columna. |
| `visible` | Booleano, función o mapa que controla la visibilidad de la celda. |
| `enabled` | Booleano, función o mapa que habilita/deshabilita el editor. |
| `required` | Booleano, función o mapa que hace obligatorio el valor. |
| `handler` | Función personalizada que puede devolver `{ value, options, visible, enabled, required }`. |
| `clearInvalid` | Si es `false`, conserva el valor actual aunque no esté entre las opciones nuevas. Por defecto lo limpia. |

Las funciones reciben un contexto con `row`, `rowIndex`, `field`, `sourceField`, `value` (valor del campo padre), `currentValue` y `grid`. Ejemplo:

```js
{
  field: "importe",
  type: "number",
  dependsOn: {
    field: "cantidad",
    handler: ({ row }) => ({ value: Number(row.cantidad || 0) * Number(row.precio || 0) })
  }
}
```

Las dependencias pueden encadenarse (Categoría → Subcategoría → Producto → Precio). Se procesan dentro del renglón afectado; los estados visuales y las opciones calculadas no se agregan al JSON de datos. Las reglas se evalúan al cargar datos, agregar renglones y cambiar un editor (al confirmar el cambio o salir del campo). Para cambios programáticos se incluyen `setCellValue(rowIndex, field, value)` y `refreshDependencies(rowIndex?)`. `validate()` también revisa las columnas marcadas como `required` o requeridas dinámicamente. Si se detecta una cadena circular o que excede el límite de evaluación, se emite `dependencyerror`.

### Comportamiento del hidden

El `input[type=hidden]` guarda **todos** los registros en JSON. Los filtros, ordenamiento y paginación solamente cambian la vista; no eliminan ni reordenan físicamente el arreglo original. Las ediciones, altas y bajas sí actualizan el hidden. La selección se consulta mediante `getSelectedRows()` y no modifica el valor enviado.

### Eventos del Grid

- `change`: cambia el conjunto de datos; `event.detail.value` contiene todos los registros.
- `rowadd`: se agregó un registro; `event.detail` contiene `row` e `index`.
- `rowdelete`: se eliminó un registro; `event.detail` contiene `row` e `index`.
- `rowsdelete`: se eliminaron varios registros; `event.detail` contiene `rows` e `indexes`.
- `selectionchange`: cambió la selección; `event.detail` contiene `rows` e `indexes`.
- `dependencyerror`: se detectó una dependencia circular o una cadena que excedió el límite de evaluación.

Las operaciones `addRow`, `deleteRow` y `deleteSelected` respetan las acciones habilitadas. La eliminación individual aparece en cada fila cuando `delete` está habilitado.

## Chart visual

```js
const chart = document.querySelector("cc-chart");

chart.setFields("mes", "ventas");
chart.setChartType("column"); // column, bar o line
chart.setValue([
  { mes: "Enero", ventas: 100 },
  { mes: "Febrero", ventas: 150 }
]);
```

El chart es solo de visualización: `getValue()` y `setValue()` consultan y actualizan los datos mostrados, pero no generan un campo oculto ni incluyen esos datos al enviar el formulario.

## Controles visuales

```html
<cc-accordion single>
  <details open>
    <summary>Sección</summary>
    <p>Contenido expandible</p>
  </details>
</cc-accordion>

<cc-tabs>
  <cc-tab label="Resumen">Contenido del resumen</cc-tab>
  <cc-tab label="Detalles">Contenido de los detalles</cc-tab>
</cc-tabs>

<cc-menu label="Navegación" orientation="horizontal">
  <a href="#inicio">Inicio</a>
  <a href="#ayuda">Ayuda</a>
</cc-menu>

<cc-window id="ayuda" title="Ayuda" open>
  <p>Contenido de la ventana</p>
</cc-window>
```

`CustomVisuals.getAll()` devuelve los controles visuales y `CustomVisuals.get(id)` busca uno por su atributo `id`. No forman parte de `CustomControls.serialize()`, `CustomControls.validate()` ni del envío del formulario.

## Administrador

```js
import { CustomControls, CustomControlThemes, CustomVisuals } from "./src/custom-controls.js";

const control = CustomControls.get("Nombre");
const all = CustomControls.getAll();
const values = CustomControls.serialize();
const visualControls = CustomVisuals.getAll();
CustomControlThemes.set("dark");

CustomControls.setValues({
  Nombre: "Ana",
  Edad: 28
});

CustomControls.validate();
```

## Eventos

Los controles emiten un evento `change` con `detail.value`. El evento burbujea y cruza el Shadow DOM:

```js
document.addEventListener("change", event => {
  if (event.target.matches?.(".customControls")) {
    console.log(event.target.getName(), event.detail.value);
  }
});
```

## Notas de envío

- Solo los controles de formulario usan un hidden real, por lo que el navegador los incluye en `FormData`.
- `disabled` se refleja también en el hidden, por lo que los campos deshabilitados no se envían, igual que los controles HTML nativos.
- Los valores de Grid se serializan como JSON.
- Para `cc-select multiple`, el hidden contiene un arreglo JSON.
- Si se repite el mismo `name`, `FormData` conserva varias entradas; `CustomControls.serialize()` agrupa los nombres repetidos en arreglos.

## Demo

Abre `demo/index.html` desde un servidor local. Por ejemplo, desde la raíz del proyecto:

```bash
npx serve .
```

### Diseño responsivo del Grid

En pantallas de hasta 640 px, cada renglón se muestra como una tarjeta con etiquetas por columna. En pantallas de hasta 380 px los campos se apilan en una sola columna. En escritorio se conserva la tabla tradicional.
