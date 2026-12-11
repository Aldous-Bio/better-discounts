# Better Discounts

App de Shopify **solo con extensiones** (sin backend, sin página embebida y sin
servidor) que reúne varios **tipos de descuento personalizados**. Cada tipo es
una pareja de extensiones:

- una **Shopify Function** (Discount API) que decide en el checkout si el
  descuento se aplica y con qué valor, y
- una **extensión de admin** que añade el formulario de configuración dentro de
  la página del descuento (target `admin.discount-details.function-settings.render`).

Todo ocurre en **Descuentos → Crear descuento**: los tipos de la app aparecen
junto a los nativos. Se despliega con `shopify app deploy` y no hay nada más que
mantener.

| Tipo de descuento | Function | UI de admin |
| --- | --- | --- |
| [Descuento de pedido con condiciones](#descuento-de-pedido-con-condiciones) | [`order-discount-filter`](extensions/order-discount-filter) | [`order-discount-filter-settings`](extensions/order-discount-filter-settings) |
| [Descuento por volumen por referencia](#descuento-por-volumen-por-referencia) | [`volume-discount-by-variant`](extensions/volume-discount-by-variant) | [`volume-discount-settings`](extensions/volume-discount-settings) |

## Configuración común

- **Metafield de configuración**: ambos tipos guardan su configuración en el
  metafield de la app `$app:function-configuration` (JSON) del propio descuento.
  Se declara una sola vez en [shopify.app.toml](shopify.app.toml) bajo
  `[discount.metafields.app.function-configuration]`. Sin esa declaración el
  admin no ofrece la Function como tipo de descuento.
- **Scopes**: `write_discounts,read_products`. `read_products` solo lo necesita
  la UI del descuento de pedido para resolver títulos de productos y colecciones.
  Si cambias los scopes hay que aceptar la actualización de permisos en la tienda
  o reinstalar la app.
- **Enlace Function ↔ UI**: cada Function declara solo `[extensions.ui] handle`
  en su `shopify.extension.toml`. **No** se usa `[extensions.ui.paths]` (las
  claves `create` y `details`): haría que el admin redirigiese a una página
  embebida de la app en vez de renderizar la extensión.
- **Contrato compartido**: [shared/discount-config](shared/discount-config) exporta el
  namespace y la clave del metafield y las clases de descuento. Lo importan las UIs y
  la Function de order (`@better-discounts/discount-config`). La input query
  (`.graphql`) y los `.toml` no pueden importarlo, así que ahí `$app` y
  `function-configuration` siguen escritos a mano y deben coincidir.
- **TypeScript**: las UIs extienden [tsconfig.base.json](tsconfig.base.json).
- **Idiomas**: cada extensión trae `locales/en.default.json` y `locales/es.json`.

---

## Descuento de pedido con condiciones

### Qué hace
Descuento de **pedido** (porcentaje o importe fijo sobre el subtotal) que solo se
aplica si el carrito contiene ciertos **productos** o **colecciones**.

### Cómo se configura
En la página del descuento el comerciante define:

- **Valor**: porcentaje o importe fijo (en la divisa de la tienda).
- **Productos y colecciones** que activan el descuento, con regla `any` (al menos
  uno) o `all` (todos), o la regla invertida `exclude` (solo si el carrito **no**
  contiene nada de la selección).
- **Mínimos** de subtotal y de unidades, medidos sobre las líneas que coinciden
  (sobre el carrito completo si la regla está invertida).

Ejemplo del metafield que escribe la UI:

```json
{
  "valueType": "percentage",
  "value": 10,
  "matchMode": "any",
  "exclude": false,
  "productIds": ["gid://shopify/Product/123"],
  "collectionIds": ["gid://shopify/Collection/456"],
  "collectionProductIds": { "gid://shopify/Collection/456": ["gid://shopify/Product/789"] },
  "minSubtotal": 0,
  "minQuantity": 0
}
```

### Dónde está el código
- Function: [extensions/order-discount-filter/src](extensions/order-discount-filter/src)
  (`cart_lines_discounts_generate_run.js`, `configuration.js` y sus tests unitarios con Vitest).
- UI: [extensions/order-discount-filter-settings/src/DiscountFunctionSettings.jsx](extensions/order-discount-filter-settings/src/DiscountFunctionSettings.jsx).

### Notas y limitaciones
- Solo genera descuentos de la clase `order`; la UI la activa automáticamente.
- **Las colecciones son una foto del momento**: al guardar, la UI expande cada
  colección en los IDs de sus productos (tope de 200, por el límite de 10 KB del
  metafield) y la Function compara contra esa lista. Hay que volver a guardar el
  descuento para que cuenten los productos añadidos después.
- La Function lee el metafield con `discount.metafield(...)` en la input query y
  **no** usa `[extensions.input.variables]`: con ese bloque la Function dejaba de
  ofrecerse en el modal de crear descuento (la variable llega como `null` cuando
  el descuento aún no existe). El bloque sigue comentado en
  [shopify.extension.toml](extensions/order-discount-filter/shopify.extension.toml).

---

## Descuento por volumen por referencia

### Qué hace
Agrupa las líneas del carrito por **SKU** y aplica un **porcentaje** de descuento
a las líneas de un SKU cuando la suma de sus cantidades llega a `minQuantity`
(aunque el mismo SKU aparezca en varias líneas).

### Cómo se configura
En la página del descuento el comerciante indica el **porcentaje** y la
**cantidad mínima**. La UI fija la clase del descuento a `product`. Valores por
defecto de la Function si no hay configuración válida: 5 % a partir de 2 unidades.

```json
{ "minQuantity": 3, "percentage": 10 }
```

### Dónde está el código
- Function: [extensions/volume-discount-by-variant/src/cart_lines_discounts_generate_run.js](extensions/volume-discount-by-variant/src/cart_lines_discounts_generate_run.js).
- Tests: [extensions/volume-discount-by-variant/tests](extensions/volume-discount-by-variant/tests)
  (casos en `tests/fixtures/*.json`).
- UI: [extensions/volume-discount-settings/src/DiscountFunctionSettings.jsx](extensions/volume-discount-settings/src/DiscountFunctionSettings.jsx).

---

## Desarrollo

Requisitos: Node `^22.20.0 || >=24.5.0`, una tienda de desarrollo y la app creada
en el Partner Dashboard (el `client_id` ya está en `shopify.app.toml`).

```bash
npm install
npm run dev      # shopify app dev
npm run build    # shopify app build (compila las 4 extensiones)
npm run test     # tests de las dos Functions
npm run deploy   # shopify app deploy
```

Notas sobre los tests:

- Los de `order-discount-filter` son unitarios (Vitest) y no necesitan nada más.
- Los de `volume-discount-by-variant` **compilan la Function a wasm** (necesitan
  Shopify CLI, `javy` y red para el function-runner). El código de
  `generated/` se regenera con
  `npm run typegen --workspace=volume-discount-by-variant`, y está en `.gitignore`.

## Cómo añadir un tipo de descuento nuevo

1. Genera la Function: `npm run generate` → *Function – Discount*. Se crea
   `extensions/<handle>/`. Quita el `uid` que el CLI escribe solo si copias una
   extensión de otra app (en una generada nueva, déjalo).
2. Genera la UI: `npm run generate` → *Discount function settings* (target
   `admin.discount-details.function-settings.render`), con un handle propio.
3. En el `shopify.extension.toml` de la Function enlaza la UI con
   `[extensions.ui] handle = "<handle-de-la-ui>"` (sin `paths`).
4. En el `shopify.extension.toml` de la UI declara el metafield:
   `[[extensions.metafields]] namespace = "$app" key = "function-configuration"`.
5. Importa las constantes de `@better-discounts/discount-config` (añádelo como
   dependencia `"*"` en el `package.json` de la extensión; si falta la clase de
   tu descuento, añádela en `DISCOUNT_CLASS`). En la input query de la Function lee
   `discount { discountClasses metafield(namespace: "$app", key: "function-configuration") { jsonValue } }`
   y comprueba `discountClasses`. La UI debe fijar la misma clase con
   `discounts.updateDiscountClasses`.
6. Si la UI necesita leer datos de la tienda, añade el scope en `shopify.app.toml`
   con un comentario que explique por qué.
7. Añade `locales/en.default.json` y `locales/es.json`, tests, y la fila en la
   tabla de este README. Si la extensión tiene tests, incorpórala al script
   `test` de [package.json](package.json).
8. `npm run build` y `npm run deploy`. Los handles deben ser únicos en la app.
