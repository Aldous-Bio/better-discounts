import { DiscountClass } from "../generated/api";

const DEFAULT_CONFIG = {
  minQuantity: 2,
  percentage: 5.0,
};

export function cartLinesDiscountsGenerateRun(input) {
  if (!input.discount.discountClasses.includes(DiscountClass.Product)) {
    return { operations: [] };
  }

  const config = parseConfig(input.discount.metafield?.value);

  const linesBySku = new Map();
  for (const line of input.cart.lines) {
    if (line.merchandise.__typename !== "ProductVariant") continue;

    const sku = line.merchandise.sku;
    if (!sku) continue;

    const group = linesBySku.get(sku) ?? [];
    group.push(line);
    linesBySku.set(sku, group);
  }

  const candidates = [];
  for (const group of linesBySku.values()) {
    const totalQuantity = group.reduce((sum, line) => sum + line.quantity, 0);
    if (totalQuantity < config.minQuantity) continue;

    candidates.push({
      targets: group.map(line => ({ cartLine: { id: line.id } })),
      value: {
        percentage: { value: config.percentage },
      },
    });
  }

  if (candidates.length === 0) {
    return { operations: [] };
  }

  return {
    operations: [
      {
        productDiscountsAdd: {
          candidates,
          selectionStrategy: "ALL",
        },
      },
    ],
  };
}

function parseConfig(rawValue) {
  try {
    const parsed = JSON.parse(rawValue || "{}");
    return {
      minQuantity: Number(parsed.minQuantity ?? DEFAULT_CONFIG.minQuantity),
      percentage: Number(parsed.percentage ?? DEFAULT_CONFIG.percentage),
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}
