import Svg, { Circle, Text as SvgText } from "react-native-svg";

import { OrderFulfillment } from "../types/order";

/**
 * A compact donut showing how much of an order's requested quantity has been
 * allocated. The green arc is allocated demand, the muted track is the share
 * still outstanding.
 */
export function OrderFulfillmentPie({
  fulfillment,
  size = 44,
}: {
  fulfillment: Pick<
    OrderFulfillment,
    "percentFulfilled" | "allocatedQuantity" | "remainingQuantity" | "requestedQuantity"
  >;
  size?: number;
}) {
  const percent = Math.min(100, Math.max(0, Math.round(fulfillment.percentFulfilled)));
  const radius = 18;
  const circumference = 2 * Math.PI * radius;
  const allocated = (percent / 100) * circumference;

  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      accessibilityLabel={`${percent}% fulfilled: ${fulfillment.allocatedQuantity} of ${fulfillment.requestedQuantity} units allocated`}
    >
      <Circle
        cx="20"
        cy="20"
        r={radius}
        fill="none"
        stroke="#E4E4E7"
        strokeWidth={2}
      />
      <Circle
        cx="20"
        cy="20"
        r={radius}
        fill="none"
        stroke="#10b981ff"
        strokeWidth={1}
        strokeLinecap="round"
        strokeDasharray={`${allocated} ${circumference - allocated}`}
        rotation={-90}
        origin="20, 20"
      />
      <SvgText
        x="20"
        y="23.5"
        textAnchor="middle"
        fontSize={10}
        fontWeight="500"
        fill="#111827"
      >
        {/* {`${percent}%`} */}
        {`${fulfillment.allocatedQuantity}/${fulfillment.requestedQuantity}`}
      </SvgText>
    </Svg>
  );
}
