import { createSignal } from "solid-js";

export default (props) => {
  const [range, setRange] = createSignal("30D");
  const [hoverIdx, setHoverIdx] = createSignal(null);
  // GoldChart implementation...
};
