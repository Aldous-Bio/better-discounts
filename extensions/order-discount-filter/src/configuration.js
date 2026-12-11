/**
 * Configuración que la extensión de admin guarda en el metafield
 * `$app:function-configuration` del descuento.
 *
 * @typedef {object} Configuration
 * @property {"percentage" | "fixedAmount"} valueType Tipo de valor del descuento.
 * @property {number} value Porcentaje (0-100) o importe fijo en la divisa de la tienda.
 * @property {"any" | "all"} matchMode `any`: basta un producto/colección; `all`: deben estar todos.
 * @property {boolean} exclude Invierte la condición: aplica solo si NO hay coincidencias.
 * @property {string[]} productIds GIDs de productos seleccionados.
 * @property {string[]} collectionIds GIDs de colecciones seleccionadas.
 * @property {Record<string, string[]>} collectionProductIds GIDs de los productos
 *   de cada colección seleccionada, resueltos por la extensión de admin al guardar.
 * @property {number} minSubtotal Subtotal mínimo exigido (0 = sin mínimo).
 * @property {number} minQuantity Unidades mínimas exigidas (0 = sin mínimo).
 */

/** @type {Configuration} */
export const DEFAULT_CONFIGURATION = {
  valueType: "percentage",
  value: 0,
  matchMode: "any",
  exclude: false,
  productIds: [],
  collectionIds: [],
  collectionProductIds: {},
  minSubtotal: 0,
  minQuantity: 0,
};

/**
 * Normaliza el valor del metafield. Devuelve `null` cuando no hay configuración
 * utilizable, de forma que la function no aplique ningún descuento.
 *
 * @param {unknown} rawValue Valor de `discount.metafield.jsonValue`.
 * @returns {Configuration | null}
 */
export function readConfiguration(rawValue) {
  const parsed = parse(rawValue);
  if (!parsed) {
    return null;
  }

  const value = toNumber(parsed.value);
  if (value <= 0) {
    return null;
  }

  return {
    valueType: parsed.valueType === "fixedAmount" ? "fixedAmount" : "percentage",
    value,
    matchMode: parsed.matchMode === "all" ? "all" : "any",
    exclude: parsed.exclude === true,
    productIds: toIdList(parsed.productIds),
    collectionIds: toIdList(parsed.collectionIds),
    collectionProductIds: toIdListMap(parsed.collectionProductIds),
    minSubtotal: Math.max(0, toNumber(parsed.minSubtotal)),
    minQuantity: Math.max(0, Math.floor(toNumber(parsed.minQuantity))),
  };
}

/**
 * @param {unknown} rawValue
 * @returns {Record<string, unknown> | null}
 */
function parse(rawValue) {
  if (!rawValue) {
    return null;
  }
  if (typeof rawValue === "object") {
    return /** @type {Record<string, unknown>} */ (rawValue);
  }
  if (typeof rawValue !== "string") {
    return null;
  }
  try {
    const parsed = JSON.parse(rawValue);
    return typeof parsed === "object" && parsed !== null ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * @param {unknown} value
 * @returns {number}
 */
function toNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * @param {unknown} value
 * @returns {string[]}
 */
function toIdList(value) {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter(id => typeof id === "string" && id.length > 0);
}

/**
 * @param {unknown} value
 * @returns {Record<string, string[]>}
 */
function toIdListMap(value) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, ids]) => [key, toIdList(ids)]),
  );
}
