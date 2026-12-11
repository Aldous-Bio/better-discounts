import {DISCOUNT_CLASS} from "@better-discounts/discount-config";
import {readConfiguration} from "./configuration";

/**
 * @typedef {import("../generated/api").CartInput} CartInput
 * @typedef {import("../generated/api").CartLinesDiscountsGenerateRunResult} CartLinesDiscountsGenerateRunResult
 * @typedef {import("./configuration").Configuration} Configuration
 */

const NO_OPERATIONS = {operations: []};
const ORDER_DISCOUNT_CLASS = DISCOUNT_CLASS.order.function;
const PRODUCT_VARIANT = "ProductVariant";

/**
 * Aplica un descuento sobre el subtotal del pedido únicamente cuando el carrito
 * cumple la condición de productos/colecciones configurada por el comerciante.
 *
 * La pertenencia a colecciones no se consulta aquí: la extensión de admin resuelve
 * los productos de cada colección al guardar y los deja en la configuración.
 *
 * @param {CartInput} input
 * @returns {CartLinesDiscountsGenerateRunResult}
 */
export function cartLinesDiscountsGenerateRun(input) {
  if (!input.discount.discountClasses.includes(ORDER_DISCOUNT_CLASS)) {
    return NO_OPERATIONS;
  }

  const configuration = readConfiguration(input.discount.metafield?.jsonValue);
  if (!configuration) {
    return NO_OPERATIONS;
  }

  const lines = input.cart.lines ?? [];
  if (lines.length === 0) {
    return NO_OPERATIONS;
  }

  const matchingLines = lines.filter(line => matchesSelection(line, configuration));
  if (!meetsSelectionRule(lines, matchingLines, configuration)) {
    return NO_OPERATIONS;
  }

  // Los mínimos se miden sobre las líneas seleccionadas. En modo excluir no hay
  // líneas coincidentes, así que se miden sobre el carrito completo.
  const linesForMinimums = configuration.exclude ? lines : matchingLines;
  if (!meetsMinimums(linesForMinimums, configuration)) {
    return NO_OPERATIONS;
  }

  return {
    operations: [
      {
        orderDiscountsAdd: {
          selectionStrategy: "FIRST",
          candidates: [
            {
              targets: [{orderSubtotal: {excludedCartLineIds: []}}],
              value: buildValue(configuration),
            },
          ],
        },
      },
    ],
  };
}

/**
 * @param {CartInput["cart"]["lines"][number]} line
 * @param {Configuration} configuration
 * @returns {boolean}
 */
function matchesSelection(line, configuration) {
  const productId = productIdOf(line);
  if (!productId) {
    return false;
  }
  if (configuration.productIds.includes(productId)) {
    return true;
  }
  return Object.values(configuration.collectionProductIds).some(productIds =>
    productIds.includes(productId),
  );
}

/**
 * @param {CartInput["cart"]["lines"]} lines
 * @param {CartInput["cart"]["lines"]} matchingLines
 * @param {Configuration} configuration
 * @returns {boolean}
 */
function meetsSelectionRule(lines, matchingLines, configuration) {
  const hasSelection =
    configuration.productIds.length > 0 || configuration.collectionIds.length > 0;

  // Sin selección no hay restricción: el descuento se comporta como uno normal.
  if (!hasSelection) {
    return true;
  }

  if (configuration.exclude) {
    return matchingLines.length === 0;
  }

  if (configuration.matchMode === "all") {
    const productIdsInCart = new Set(lines.map(productIdOf).filter(Boolean));
    const collectionIsRepresented = collectionId =>
      (configuration.collectionProductIds[collectionId] ?? []).some(productId =>
        productIdsInCart.has(productId),
      );

    return (
      configuration.productIds.every(id => productIdsInCart.has(id)) &&
      configuration.collectionIds.every(collectionIsRepresented)
    );
  }

  return matchingLines.length > 0;
}

/**
 * @param {CartInput["cart"]["lines"]} lines
 * @param {Configuration} configuration
 * @returns {boolean}
 */
function meetsMinimums(lines, configuration) {
  if (configuration.minQuantity > 0) {
    const quantity = lines.reduce((total, line) => total + (line.quantity ?? 0), 0);
    if (quantity < configuration.minQuantity) {
      return false;
    }
  }

  if (configuration.minSubtotal > 0) {
    const subtotal = lines.reduce(
      (total, line) => total + Number(line.cost.subtotalAmount.amount),
      0,
    );
    if (subtotal < configuration.minSubtotal) {
      return false;
    }
  }

  return true;
}

/**
 * @param {Configuration} configuration
 */
function buildValue(configuration) {
  if (configuration.valueType === "fixedAmount") {
    return {fixedAmount: {amount: configuration.value}};
  }
  return {percentage: {value: Math.min(configuration.value, 100)}};
}

/**
 * @param {CartInput["cart"]["lines"][number]} line
 * @returns {string | null}
 */
function productIdOf(line) {
  return line.merchandise.__typename === PRODUCT_VARIANT
    ? line.merchandise.product.id
    : null;
}
