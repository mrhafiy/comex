import { PROTOCOL } from "./constants";
export const cmxToGrams = (c: number) => Number((c / PROTOCOL.CMX_PER_GRAM).toFixed(4));
export const gramsToCmx = (g: number) => Number((g * PROTOCOL.CMX_PER_GRAM).toFixed(2));
export const calcBuyUsd = (c: number, u: number) => Number((c * u).toFixed(2));
export const calcBuybackUsd = (c: number, u: number) => Number((c * u * (1 - PROTOCOL.SELL_SPREAD_PCT / 100)).toFixed(2));
export const verifySolvencyInvariant = (s: number, w: number) => s <= w * PROTOCOL.CMX_PER_GRAM;
