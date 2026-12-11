import {describe, expect, it} from "vitest";

import {cartLinesDiscountsGenerateRun} from "./cart_lines_discounts_generate_run";

const SELECTED_PRODUCT = "gid://shopify/Product/1";
const OTHER_PRODUCT = "gid://shopify/Product/2";
const SELECTED_COLLECTION = "gid://shopify/Collection/10";

function line({
  id = "gid://shopify/CartLine/0",
  productId = OTHER_PRODUCT,
  quantity = 1,
  amount = 100,
} = {}) {
  return {
    id,
    quantity,
    cost: {subtotalAmount: {amount}},
    merchandise: {
      __typename: "ProductVariant",
      product: {id: productId},
    },
  };
}

function input({lines = [line()], configuration = {}, discountClasses = ["ORDER"]} = {}) {
  return {
    cart: {lines},
    discount: {
      discountClasses,
      metafield: {
        jsonValue: {
          valueType: "percentage",
          value: 10,
          matchMode: "any",
          exclude: false,
          productIds: [SELECTED_PRODUCT],
          collectionIds: [],
          collectionProductIds: {},
          minSubtotal: 0,
          minQuantity: 0,
          ...configuration,
        },
      },
    },
  };
}

function orderDiscount(result) {
  return result.operations[0]?.orderDiscountsAdd;
}

describe("cartLinesDiscountsGenerateRun", () => {
  it("no aplica nada si el descuento no tiene la clase de pedido", () => {
    const result = cartLinesDiscountsGenerateRun(
      input({discountClasses: ["PRODUCT"]}),
    );

    expect(result.operations).toHaveLength(0);
  });

  it("no aplica nada si el descuento no está configurado", () => {
    const result = cartLinesDiscountsGenerateRun({
      cart: {lines: [line()]},
      discount: {discountClasses: ["ORDER"], metafield: null},
    });

    expect(result.operations).toHaveLength(0);
  });

  it("no aplica nada si el valor configurado es 0", () => {
    const result = cartLinesDiscountsGenerateRun(input({configuration: {value: 0}}));

    expect(result.operations).toHaveLength(0);
  });

  it("aplica el porcentaje al subtotal cuando el carrito contiene un producto seleccionado", () => {
    const result = cartLinesDiscountsGenerateRun(
      input({lines: [line(), line({id: "gid://shopify/CartLine/1", productId: SELECTED_PRODUCT})]}),
    );

    expect(orderDiscount(result)).toMatchObject({
      selectionStrategy: "FIRST",
      candidates: [
        {
          targets: [{orderSubtotal: {excludedCartLineIds: []}}],
          value: {percentage: {value: 10}},
        },
      ],
    });
  });

  it("no aplica nada cuando ningún producto del carrito está seleccionado", () => {
    const result = cartLinesDiscountsGenerateRun(input({lines: [line()]}));

    expect(result.operations).toHaveLength(0);
  });

  it("reconoce productos de una colección seleccionada a través de la expansión", () => {
    const configuration = {
      productIds: [],
      collectionIds: [SELECTED_COLLECTION],
      collectionProductIds: {[SELECTED_COLLECTION]: [OTHER_PRODUCT]},
    };

    const inCollection = cartLinesDiscountsGenerateRun(
      input({lines: [line({productId: OTHER_PRODUCT})], configuration}),
    );
    expect(inCollection.operations).toHaveLength(1);

    const outOfCollection = cartLinesDiscountsGenerateRun(
      input({lines: [line({productId: SELECTED_PRODUCT})], configuration}),
    );
    expect(outOfCollection.operations).toHaveLength(0);
  });

  it("no aplica nada si la colección seleccionada no tiene productos expandidos", () => {
    const result = cartLinesDiscountsGenerateRun(
      input({
        lines: [line()],
        configuration: {
          productIds: [],
          collectionIds: [SELECTED_COLLECTION],
          collectionProductIds: {},
        },
      }),
    );

    expect(result.operations).toHaveLength(0);
  });

  it("en modo `all` exige que estén todos los productos y colecciones seleccionados", () => {
    const COLLECTION_PRODUCT = "gid://shopify/Product/3";
    const configuration = {
      matchMode: "all",
      productIds: [SELECTED_PRODUCT, OTHER_PRODUCT],
      collectionIds: [SELECTED_COLLECTION],
      collectionProductIds: {[SELECTED_COLLECTION]: [COLLECTION_PRODUCT]},
    };

    const incomplete = cartLinesDiscountsGenerateRun(
      input({lines: [line({productId: SELECTED_PRODUCT})], configuration}),
    );
    expect(incomplete.operations).toHaveLength(0);

    const complete = cartLinesDiscountsGenerateRun(
      input({
        lines: [
          line({productId: SELECTED_PRODUCT}),
          line({id: "gid://shopify/CartLine/1", productId: OTHER_PRODUCT}),
          line({id: "gid://shopify/CartLine/2", productId: COLLECTION_PRODUCT}),
        ],
        configuration,
      }),
    );
    expect(complete.operations).toHaveLength(1);
  });

  it("en modo excluir aplica solo si el carrito no contiene la selección", () => {
    const configuration = {exclude: true};

    const withSelection = cartLinesDiscountsGenerateRun(
      input({lines: [line({productId: SELECTED_PRODUCT})], configuration}),
    );
    expect(withSelection.operations).toHaveLength(0);

    const withoutSelection = cartLinesDiscountsGenerateRun(
      input({lines: [line()], configuration}),
    );
    expect(withoutSelection.operations).toHaveLength(1);
  });

  it("aplica el descuento sin restricción cuando no hay productos ni colecciones seleccionados", () => {
    const result = cartLinesDiscountsGenerateRun(
      input({configuration: {productIds: [], collectionIds: []}}),
    );

    expect(result.operations).toHaveLength(1);
  });

  it("respeta el subtotal mínimo de las líneas seleccionadas", () => {
    const configuration = {minSubtotal: 150};
    const lines = [
      line({productId: SELECTED_PRODUCT, amount: 100}),
      line({id: "gid://shopify/CartLine/1", amount: 500}),
    ];

    expect(cartLinesDiscountsGenerateRun(input({lines, configuration})).operations).toHaveLength(0);

    const enoughLines = [
      line({productId: SELECTED_PRODUCT, amount: 100}),
      line({id: "gid://shopify/CartLine/1", productId: SELECTED_PRODUCT, amount: 60}),
    ];
    expect(
      cartLinesDiscountsGenerateRun(input({lines: enoughLines, configuration})).operations,
    ).toHaveLength(1);
  });

  it("respeta las unidades mínimas de las líneas seleccionadas", () => {
    const configuration = {minQuantity: 3};

    expect(
      cartLinesDiscountsGenerateRun(
        input({lines: [line({productId: SELECTED_PRODUCT, quantity: 2})], configuration}),
      ).operations,
    ).toHaveLength(0);

    expect(
      cartLinesDiscountsGenerateRun(
        input({lines: [line({productId: SELECTED_PRODUCT, quantity: 3})], configuration}),
      ).operations,
    ).toHaveLength(1);
  });

  it("admite importes fijos y limita el porcentaje a 100", () => {
    const fixed = cartLinesDiscountsGenerateRun(
      input({
        lines: [line({productId: SELECTED_PRODUCT})],
        configuration: {valueType: "fixedAmount", value: 25},
      }),
    );
    expect(orderDiscount(fixed).candidates[0].value).toEqual({fixedAmount: {amount: 25}});

    const percentage = cartLinesDiscountsGenerateRun(
      input({lines: [line({productId: SELECTED_PRODUCT})], configuration: {value: 150}}),
    );
    expect(orderDiscount(percentage).candidates[0].value).toEqual({percentage: {value: 100}});
  });

  it("acepta la configuración serializada como cadena JSON", () => {
    const result = cartLinesDiscountsGenerateRun({
      cart: {lines: [line({productId: SELECTED_PRODUCT})]},
      discount: {
        discountClasses: ["ORDER"],
        metafield: {
          jsonValue: JSON.stringify({
            valueType: "percentage",
            value: 15,
            productIds: [SELECTED_PRODUCT],
          }),
        },
      },
    });

    expect(orderDiscount(result).candidates[0].value).toEqual({percentage: {value: 15}});
  });
});
