import "@shopify/ui-extensions/preact";
import {render} from "preact";
import {useEffect, useMemo, useState} from "preact/hooks";
import {CONFIG_KEY, CONFIG_NAMESPACE, DISCOUNT_CLASS} from "@better-discounts/discount-config";

export default async () => {
  render(<App />, document.body);
};

function App() {
  const {
    applyExtensionMetafieldChange,
    i18n,
    initialConfig,
    config,
    onMinQuantityChange,
    onPercentageChange,
    resetForm,
  } = useExtensionData();

  const [error, setError] = useState();

  return (
    <s-function-settings
      onSubmit={event => {
        event.waitUntil?.(applyExtensionMetafieldChange());
      }}
      onReset={resetForm}
    >
      <s-heading>{i18n.translate("title")}</s-heading>
      <s-section>
        <s-stack gap="base">
          {error ? <s-banner tone="critical">{error}</s-banner> : null}
          <s-number-field
            label={i18n.translate("minQuantity")}
            name="minQuantity"
            value={String(config.minQuantity)}
            defaultValue={String(initialConfig.minQuantity)}
            min={2}
            onChange={event => onMinQuantityChange(event.currentTarget.value)}
          />
          <s-number-field
            label={i18n.translate("percentage")}
            name="percentage"
            value={String(config.percentage)}
            defaultValue={String(initialConfig.percentage)}
            min={0}
            max={100}
            onChange={event => onPercentageChange(event.currentTarget.value)}
            suffix="%"
          />
        </s-stack>
      </s-section>
    </s-function-settings>
  );
}

function useExtensionData() {
  const {applyMetafieldChange, i18n, data, discounts} = shopify;

  const initialConfig = useMemo(
    () =>
      parseMetafield(
        data?.metafields?.find(
          metafield => metafield.key === CONFIG_KEY,
        )?.value,
      ),
    [data?.metafields],
  );

  const [config, setConfig] = useState(initialConfig);

  useEffect(() => {
    const discountClasses = discounts?.discountClasses?.value ?? [];
    if (discountClasses.length !== 1 || discountClasses[0] !== DISCOUNT_CLASS.product.admin) {
      discounts?.updateDiscountClasses?.([DISCOUNT_CLASS.product.admin]);
    }
  }, [discounts?.discountClasses?.value]);

  const onMinQuantityChange = value => {
    setConfig(prev => ({...prev, minQuantity: Number(value)}));
  };

  const onPercentageChange = value => {
    setConfig(prev => ({...prev, percentage: Number(value)}));
  };

  const resetForm = () => {
    setConfig(initialConfig);
  };

  async function applyExtensionMetafieldChange() {
    await applyMetafieldChange({
      type: "updateMetafield",
      namespace: CONFIG_NAMESPACE,
      key: CONFIG_KEY,
      value: JSON.stringify({
        minQuantity: config.minQuantity,
        percentage: config.percentage,
      }),
      valueType: "json",
    });
  }

  return {
    applyExtensionMetafieldChange,
    i18n,
    initialConfig,
    config,
    onMinQuantityChange,
    onPercentageChange,
    resetForm,
  };
}

function parseMetafield(value) {
  try {
    const parsed = JSON.parse(value || "{}");
    return {
      minQuantity: Number(parsed.minQuantity ?? 2),
      percentage: Number(parsed.percentage ?? 5),
    };
  } catch {
    return {minQuantity: 2, percentage: 5};
  }
}
