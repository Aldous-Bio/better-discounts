/**
 * Contrato común entre las extensiones de admin (que escriben la configuración)
 * y las Functions (que la leen). Un cambio aquí afecta a todos los descuentos.
 *
 * Ojo: la input query (`*.graphql`) y los `shopify.extension.toml` no pueden
 * importar este módulo, así que `$app` / `function-configuration` también están
 * escritos ahí y deben mantenerse iguales a mano.
 */

/** Namespace del metafield de la app donde se guarda la configuración. */
export const CONFIG_NAMESPACE = "$app";

/** Clave del metafield de configuración (declarado en shopify.app.toml). */
export const CONFIG_KEY = "function-configuration";

/**
 * Clases de descuento. La UI de admin las usa en minúsculas
 * (`discounts.updateDiscountClasses`) y las Functions en mayúsculas
 * (`input.discount.discountClasses`).
 */
export const DISCOUNT_CLASS = {
  order: {admin: "order", function: "ORDER"},
  product: {admin: "product", function: "PRODUCT"},
};
