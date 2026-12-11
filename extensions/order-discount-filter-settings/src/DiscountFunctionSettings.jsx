import "@shopify/ui-extensions/preact";
import {render} from "preact";
import {useEffect, useMemo, useState} from "preact/hooks";

import {CONFIG_KEY, CONFIG_NAMESPACE, DISCOUNT_CLASS} from "@better-discounts/discount-config";

const METAFIELD_NAMESPACE = CONFIG_NAMESPACE;
const METAFIELD_KEY = CONFIG_KEY;
const ORDER_DISCOUNT_CLASS = DISCOUNT_CLASS.order.admin;

// La Function lee la configuración desde un metafield, y Shopify no entrega a las
// functions metafields de más de 10 KB. Cada GID de producto ocupa ~40 bytes, así
// que limitamos cuántos productos de colecciones se guardan.
const MAX_COLLECTION_PRODUCTS = 200;

const DEFAULT_CONFIGURATION = {
  valueType: "percentage",
  value: 10,
  matchMode: "any",
  exclude: false,
  productIds: [],
  collectionIds: [],
  collectionProductIds: {},
  minSubtotal: 0,
  minQuantity: 0,
};

export default async () => {
  render(<App />, document.body);
};

function App() {
  const {i18n} = shopify;
  const {
    configuration,
    savedConfiguration,
    updateConfiguration,
    products,
    collections,
    pickProducts,
    pickCollections,
    removeResource,
    save,
    reset,
    loading,
    error,
    setError,
    collectionProductCount,
  } = useDiscountConfiguration();

  if (loading) {
    return <s-text>{i18n.translate("loading")}</s-text>;
  }

  const isPercentage = configuration.valueType === "percentage";
  const hasSelection = products.length + collections.length > 0;

  const handleSubmit = event => {
    if (!(configuration.value > 0)) {
      setError(i18n.translate("errors.value"));
      return;
    }
    setError(undefined);
    event.waitUntil?.(save());
  };

  return (
    <s-function-settings onSubmit={handleSubmit} onReset={reset}>
      {error ? <s-banner tone="critical">{error}</s-banner> : null}

      <s-section heading={i18n.translate("value.heading")}>
        <s-stack gap="base">
          <s-select
            label={i18n.translate("value.type")}
            name="valueType"
            value={configuration.valueType}
            defaultValue={savedConfiguration.valueType}
            onChange={event => updateConfiguration({valueType: event.currentTarget.value})}
          >
            <s-option value="percentage">{i18n.translate("value.percentage")}</s-option>
            <s-option value="fixedAmount">{i18n.translate("value.fixedAmount")}</s-option>
          </s-select>

          <s-number-field
            label={
              isPercentage
                ? i18n.translate("value.percentageLabel")
                : i18n.translate("value.amountLabel")
            }
            name="value"
            min={0}
            max={isPercentage ? 100 : undefined}
            suffix={isPercentage ? "%" : undefined}
            value={String(configuration.value)}
            defaultValue={String(savedConfiguration.value)}
            onChange={event => updateConfiguration({value: Number(event.currentTarget.value)})}
          />
        </s-stack>
      </s-section>

      <s-section heading={i18n.translate("condition.heading")}>
        <s-stack gap="base">
          <s-checkbox
            label={i18n.translate("condition.exclude")}
            name="exclude"
            checked={configuration.exclude}
            onChange={() => updateConfiguration({exclude: !configuration.exclude})}
          />

          {configuration.exclude ? null : (
            <s-select
              label={i18n.translate("condition.mode")}
              name="matchMode"
              value={configuration.matchMode}
              defaultValue={savedConfiguration.matchMode}
              onChange={event => updateConfiguration({matchMode: event.currentTarget.value})}
            >
              <s-option value="any">{i18n.translate("condition.any")}</s-option>
              <s-option value="all">{i18n.translate("condition.all")}</s-option>
            </s-select>
          )}

          <s-stack direction="inline" gap="base">
            <s-button onClick={pickProducts}>{i18n.translate("condition.addProducts")}</s-button>
            <s-button onClick={pickCollections}>
              {i18n.translate("condition.addCollections")}
            </s-button>
          </s-stack>

          {hasSelection ? null : (
            <s-banner tone="warning">{i18n.translate("condition.empty")}</s-banner>
          )}

          {collections.length > 0 ? (
            <s-stack gap="small-100">
              <s-paragraph>
                {i18n.translate("condition.expanded", {count: collectionProductCount})}
              </s-paragraph>
              <s-paragraph>{i18n.translate("condition.note")}</s-paragraph>
            </s-stack>
          ) : null}

          {collectionProductCount > MAX_COLLECTION_PRODUCTS ? (
            <s-banner tone="warning">
              {i18n.translate("condition.tooManyProducts", {max: MAX_COLLECTION_PRODUCTS})}
            </s-banner>
          ) : null}

          <ResourceList
            heading={i18n.translate("condition.products")}
            adminPath="products"
            removeLabel={i18n.translate("condition.remove")}
            resources={products}
            onRemove={id => removeResource("products", id)}
          />
          <ResourceList
            heading={i18n.translate("condition.collections")}
            adminPath="collections"
            removeLabel={i18n.translate("condition.remove")}
            resources={collections}
            onRemove={id => removeResource("collections", id)}
          />
        </s-stack>

        <s-box display="none">
          <s-text-field
            label=""
            name="productIds"
            value={products.map(({id}) => id).join(",")}
            defaultValue={savedConfiguration.productIds.join(",")}
          />
          <s-text-field
            label=""
            name="collectionIds"
            value={collections.map(({id}) => id).join(",")}
            defaultValue={savedConfiguration.collectionIds.join(",")}
          />
        </s-box>
      </s-section>

      <s-section heading={i18n.translate("minimums.heading")}>
        <s-stack gap="base">
          <s-paragraph>{i18n.translate("minimums.help")}</s-paragraph>
          <s-number-field
            label={i18n.translate("minimums.subtotal")}
            name="minSubtotal"
            min={0}
            value={String(configuration.minSubtotal)}
            defaultValue={String(savedConfiguration.minSubtotal)}
            onChange={event =>
              updateConfiguration({minSubtotal: Number(event.currentTarget.value)})
            }
          />
          <s-number-field
            label={i18n.translate("minimums.quantity")}
            name="minQuantity"
            min={0}
            step={1}
            value={String(configuration.minQuantity)}
            defaultValue={String(savedConfiguration.minQuantity)}
            onChange={event =>
              updateConfiguration({minQuantity: Number(event.currentTarget.value)})
            }
          />
        </s-stack>
      </s-section>
    </s-function-settings>
  );
}

function ResourceList({heading, resources, adminPath, removeLabel, onRemove}) {
  if (resources.length === 0) {
    return null;
  }

  return (
    <s-stack gap="small-100">
      <s-text type="strong">{heading}</s-text>
      {resources.map(resource => (
        <s-stack
          key={resource.id}
          direction="inline"
          alignItems="center"
          justifyContent="space-between"
        >
          <s-link
            href={`shopify://admin/${adminPath}/${resource.id.split("/").pop()}`}
            target="_blank"
          >
            {resource.title}
          </s-link>
          <s-button
            variant="tertiary"
            accessibilityLabel={removeLabel}
            onClick={() => onRemove(resource.id)}
          >
            <s-icon type="x-circle" />
          </s-button>
        </s-stack>
      ))}
    </s-stack>
  );
}

function useDiscountConfiguration() {
  const {applyMetafieldChange, data, discounts, i18n, query, resourcePicker} = shopify;

  const initialConfiguration = useMemo(
    () =>
      parseConfiguration(
        data?.metafields?.find(metafield => metafield.key === METAFIELD_KEY)?.value,
      ),
    [data?.metafields],
  );

  const [savedConfiguration, setSavedConfiguration] = useState(initialConfiguration);
  const [configuration, setConfiguration] = useState(initialConfiguration);
  const [products, setProducts] = useState([]);
  const [collections, setCollections] = useState([]);
  const [collectionProductIds, setCollectionProductIds] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState();

  // Esta function solo genera descuentos de pedido, asi que nos aseguramos de
  // que el descuento tenga activada esa clase.
  const discountClasses = discounts?.discountClasses?.value ?? [];
  const discountClassesKey = discountClasses.join(",");
  useEffect(() => {
    if (discountClasses.includes(ORDER_DISCOUNT_CLASS)) {
      return;
    }
    Promise.resolve(
      discounts?.updateDiscountClasses?.([...discountClasses, ORDER_DISCOUNT_CLASS]),
    ).then(result => {
      if (result && result.success === false) {
        setError(i18n.translate("errors.discountClass"));
      }
    });
  }, [discountClassesKey, discounts, i18n]);

  useEffect(() => {
    let cancelled = false;

    async function loadResourceTitles() {
      setLoading(true);
      const [selectedProducts, selectedCollections, expandedCollections] = await Promise.all([
        fetchResources(initialConfiguration.productIds, query),
        fetchResources(initialConfiguration.collectionIds, query),
        fetchCollectionProductIds(initialConfiguration.collectionIds, query),
      ]);

      if (cancelled) {
        return;
      }

      setProducts(selectedProducts);
      setCollections(selectedCollections);
      setCollectionProductIds(expandedCollections);
      setConfiguration(initialConfiguration);
      setSavedConfiguration(initialConfiguration);
      setLoading(false);
    }

    loadResourceTitles();

    return () => {
      cancelled = true;
    };
  }, [initialConfiguration, query]);

  const updateConfiguration = changes => {
    setConfiguration(current => ({...current, ...changes}));
  };

  const pickProducts = async () => {
    const selection = await resourcePicker({
      type: "product",
      multiple: true,
      action: "select",
      selectionIds: products.map(({id}) => ({id})),
    });
    if (selection) {
      setProducts(selection.map(({id, title}) => ({id, title})));
    }
  };

  const pickCollections = async () => {
    const selection = await resourcePicker({
      type: "collection",
      multiple: true,
      action: "select",
      selectionIds: collections.map(({id}) => ({id})),
    });
    if (!selection) {
      return;
    }

    const selectedCollections = selection.map(({id, title}) => ({id, title}));
    setCollections(selectedCollections);
    setCollectionProductIds(
      await fetchCollectionProductIds(
        selectedCollections.map(({id}) => id),
        query,
      ),
    );
  };

  const removeResource = (type, id) => {
    if (type === "products") {
      setProducts(current => current.filter(resource => resource.id !== id));
      return;
    }

    setCollections(current => current.filter(resource => resource.id !== id));
    setCollectionProductIds(current => {
      const {[id]: removed, ...rest} = current;
      return rest;
    });
  };

  const save = async () => {
    const nextConfiguration = {
      ...configuration,
      productIds: products.map(({id}) => id),
      collectionIds: collections.map(({id}) => id),
      collectionProductIds: capCollectionProductIds(collectionProductIds),
    };

    const result = await applyMetafieldChange({
      type: "updateMetafield",
      namespace: METAFIELD_NAMESPACE,
      key: METAFIELD_KEY,
      value: JSON.stringify(nextConfiguration),
      valueType: "json",
    });

    if (result?.type === "error") {
      setError(result.message || i18n.translate("errors.save"));
      return;
    }

    setError(undefined);
    setConfiguration(nextConfiguration);
    setSavedConfiguration(nextConfiguration);
    setCollectionProductIds(nextConfiguration.collectionProductIds);
  };

  const reset = () => {
    setConfiguration(savedConfiguration);
    setProducts(current => current.filter(({id}) => savedConfiguration.productIds.includes(id)));
    setCollections(current =>
      current.filter(({id}) => savedConfiguration.collectionIds.includes(id)),
    );
    setCollectionProductIds(savedConfiguration.collectionProductIds ?? {});
    setError(undefined);
  };

  return {
    configuration,
    savedConfiguration,
    updateConfiguration,
    products,
    collections,
    collectionProductCount: countIds(collectionProductIds),
    pickProducts,
    pickCollections,
    removeResource,
    save,
    reset,
    loading,
    error,
    setError,
  };
}

function parseConfiguration(rawValue) {
  try {
    const parsed = JSON.parse(rawValue || "{}");
    return {
      ...DEFAULT_CONFIGURATION,
      ...parsed,
      value: Number(parsed.value ?? DEFAULT_CONFIGURATION.value),
      minSubtotal: Number(parsed.minSubtotal ?? 0),
      minQuantity: Number(parsed.minQuantity ?? 0),
      productIds: parsed.productIds ?? [],
      collectionIds: parsed.collectionIds ?? [],
      collectionProductIds: parsed.collectionProductIds ?? {},
    };
  } catch {
    return {...DEFAULT_CONFIGURATION};
  }
}

/**
 * Resuelve los productos de cada colección seleccionada. La Function no puede
 * consultar la pertenencia a colecciones (requeriría variables en la input query,
 * que impiden que el descuento se ofrezca en el admin), así que la expansión se
 * hace aquí y se guarda en la configuración.
 */
async function fetchCollectionProductIds(collectionIds, adminApiQuery) {
  if (!collectionIds || collectionIds.length === 0) {
    return {};
  }

  const entries = await Promise.all(
    collectionIds.map(async id => {
      const result = await adminApiQuery(
        `#graphql
          query CollectionProductIds($id: ID!) {
            collection(id: $id) {
              products(first: 250) {
                nodes {
                  id
                }
              }
            }
          }
        `,
        {variables: {id}},
      );

      const nodes = result?.data?.collection?.products?.nodes ?? [];
      return [id, nodes.map(({id: productId}) => productId)];
    }),
  );

  return Object.fromEntries(entries);
}

/** Recorta la expansión para que el metafield siga siendo legible por la Function. */
function capCollectionProductIds(collectionProductIds) {
  const capped = {};
  let remaining = MAX_COLLECTION_PRODUCTS;

  for (const [collectionId, productIds] of Object.entries(collectionProductIds)) {
    capped[collectionId] = productIds.slice(0, Math.max(0, remaining));
    remaining -= capped[collectionId].length;
  }

  return capped;
}

function countIds(collectionProductIds) {
  return Object.values(collectionProductIds).reduce((total, ids) => total + ids.length, 0);
}

async function fetchResources(ids, adminApiQuery) {
  if (!ids || ids.length === 0) {
    return [];
  }

  const result = await adminApiQuery(
    `#graphql
      query GetResourceTitles($ids: [ID!]!) {
        nodes(ids: $ids) {
          id
          ... on Product {
            title
          }
          ... on Collection {
            title
          }
        }
      }
    `,
    {variables: {ids}},
  );

  return (result?.data?.nodes ?? [])
    .filter(Boolean)
    .map(({id, title}) => ({id, title: title ?? id}));
}
