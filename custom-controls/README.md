# CustomControls

Librería de controles HTML basada en Web Components nativos. No requiere jQuery, jqWidgets ni bibliotecas externas.

## Requisitos

- Navegador moderno con soporte para ES Modules, Custom Elements, Shadow DOM y SVG.
- Servir los archivos mediante HTTP/HTTPS (por ejemplo, `npx serve .`); los módulos ES pueden bloquearse al abrir `file://`.

## Controles incluidos

| Etiqueta | Descripción |
|---|---|
| `<cc-input>` | Entrada de texto y tipos HTML compatibles |
| `<cc-number>` | Entrada numérica |
| `<cc-date>` | Selector de fecha nativo |
| `<cc-select>` | Lista desplegable; admite `multiple` |
| `<cc-checkbox>` | Casilla con valores configurables |
| `<cc-textarea>` | Texto multilínea |
| `<cc-grid>` | Tabla editable nativa |
| `<cc-chart>` | Gráfica SVG (column, bar, line) |

Todos los controles heredan de `CustomControl` y reciben la clase `customControls`.

## Instalación

Incluye `src/custom-controls.css` y carga el módulo:

```html
<link rel="stylesheet" href="./src/custom-controls.css">
<script type="module" src="./src/custom-controls.js"></script>
```

## Ejemplo

```html
<form id="form">
  <cc-input name="Nombre" required placeholder="Nombre"></cc-input>
  <cc-number name="Edad" min="0" max="120"></cc-number>
  <cc-date name="Fecha"></cc-date>

  <cc-select name="Tipo">
    <option value="">Seleccione</option>
    <option value="A">Tipo A</option>
    <option value="B">Tipo B</option>
  </cc-select>

  <cc-checkbox name="Activo" true-value="S" false-value="N">
    Activo
  </cc-checkbox>

  <cc-textarea name="Notas"></cc-textarea>
  <cc-grid name="Detalle"></cc-grid>
  <cc-chart name="Grafica"></cc-chart>
  <button>Enviar</button>
</form>
```

Cada componente crea un `input[type=hidden].cc-value` como hijo directo del custom element. Ese input tiene el atributo `name` del componente y participa en `FormData` y en el envío convencional del formulario. El editor visual vive dentro del Shadow DOM.

## API común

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
control.destroy();
```

`setValue()` devuelve la instancia para permitir encadenamiento.

## Grid

El Grid es una tabla HTML nativa con ordenamiento, paginación, filtros, selección y edición. No utiliza dependencias externas. Las acciones de agregar y eliminar están desactivadas por defecto y se habilitan explícitamente.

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
| `sortable` | booleano | Permite ordenar haciendo clic en los encabezados. `Shift + clic` agrega otro criterio de ordenamiento. |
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
  { field: "nombre", text: "Nombre", type: "string" },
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
| `field` | Campo del que depende esta columna. |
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

## Chart

```js
const chart = document.querySelector("cc-chart");

chart.setFields("mes", "ventas");
chart.setChartType("column"); // column, bar o line
chart.setValue([
  { mes: "Enero", ventas: 100 },
  { mes: "Febrero", ventas: 150 }
]);
```

El hidden conserva los datos JSON suministrados al gráfico. El gráfico es de visualización; no es un editor de datos.

## Administrador

```js
import { CustomControls } from "./src/custom-controls.js";

const control = CustomControls.get("Nombre");
const all = CustomControls.getAll();
const values = CustomControls.serialize();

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

- Los controles usan un hidden real, por lo que el navegador los incluye en `FormData`.
- `disabled` se refleja también en el hidden, por lo que los campos deshabilitados no se envían, igual que los controles HTML nativos.
- Los valores de Grid y Chart se serializan como JSON.
- Para `cc-select multiple`, el hidden contiene un arreglo JSON.
- Si se repite el mismo `name`, `FormData` conserva varias entradas; `CustomControls.serialize()` agrupa los nombres repetidos en arreglos.

## Demo

Abre `demo/index.html` desde un servidor local. Por ejemplo, desde la raíz del proyecto:

```bash
npx serve .
```

### Diseño responsivo del Grid

En pantallas de hasta 640 px, cada renglón se muestra como una tarjeta con etiquetas por columna. En pantallas de hasta 380 px los campos se apilan en una sola columna. En escritorio se conserva la tabla tradicional.
