// The picture guides: each step lights up a real button on a real screen. `find` and `open` are
// data-tour names in the components. `open` may only show or switch a view, never pay or save.
import type { TabId } from "../types/comex";
import type { HelpId } from "./help";
import rules from "../../shared/rules.json" with { type: "json" };

export type TourId = HelpId | "welcome";

export interface TourStep {
  screen?: TabId;
  /** The first of these that is on screen gets the light; with none, the step is left out. */
  find: string[];
  open?: string[];
  title: string;
  text: string;
}

const buyBackLess = Math.round((1 - rules.buybackRate) * 100);

export const TOURS: Record<TourId, TourStep[]> = {
  welcome: [
    { screen: "buy", find: ["buy-qty"], title: "Start from 0.01g", text: "Pick how much gold you want." },
    { screen: "buy", find: ["trade-pay"], open: ["buy-go"], title: "Pay with Pi", text: "Sign in, tap Pay Now, then confirm in your Pi Wallet." },
    { screen: "shop", find: ["shop-select"], open: ["shop-boutique"], title: "Get real gold", text: "Tap Select on any piece to order it." },
    { screen: "p2p", find: ["p2p-buy", "p2p-list"], title: "Buy from members", text: "Tap Buy on an offer, send the π, then tap Check Payment." },
    { screen: "vault", find: ["vault-tabs", "vault-signin"], title: "Your vault", text: "Your orders, details and rewards are here." },
    { find: ["help"], title: "See it again", text: "Tap ? for help on any screen." }
  ],
  buy: [
    { screen: "buy", find: ["buy-side"], title: "Buy or sell", text: `Sell Back pays ${buyBackLess}% below today's price.` },
    { screen: "buy", find: ["buy-qty"], title: "Pick your gold", text: "Choose an amount, from 0.01g." },
    { screen: "buy", find: ["buy-go"], title: "Tap to continue", text: "The button shows the amount you picked." },
    { screen: "buy", find: ["trade-pay"], open: ["buy-go"], title: "Pay", text: "Sign in, tap Pay Now, then confirm in your Pi Wallet." },
    { screen: "buy", find: ["buy-plan"], title: "Save every month", text: "Pick a plan to add gold regularly." },
    { find: ["nav-vault"], title: "Find your gold", text: "Your orders are in Vault." }
  ],
  shop: [
    { screen: "shop", find: ["shop-select"], open: ["shop-boutique"], title: "Pick a piece", text: "Tap Select to see the total." },
    { screen: "shop", find: ["checkout-pay"], open: ["shop-boutique", "shop-select"], title: "How to pay", text: "Pay with Pi, or use gold you already hold." },
    { screen: "shop", find: ["checkout-way"], open: ["shop-boutique", "shop-select"], title: "Pickup or delivery", text: "Collect it at the shop, or have it sent." },
    { screen: "shop", find: ["checkout-confirm"], open: ["shop-boutique", "shop-select"], title: "Check and confirm", text: "See the total first, then tap here." },
    { screen: "shop", find: ["shop-vendors"], title: "Partner stores", text: "More shops are under Vendors." }
  ],
  p2p: [
    { screen: "vault", find: ["vault-details", "vault-signin"], title: "Wallet first", text: "Add your Pi Wallet under My Details." },
    { screen: "p2p", find: ["p2p-buy", "p2p-list"], title: "Tap Buy", text: "You'll see the exact π to send, with a note." },
    { screen: "p2p", find: ["p2p-check", "p2p-list"], title: "Then check payment", text: "After sending, tap Check Payment to get your gold." },
    { screen: "p2p", find: ["p2p-post"], title: "Sell your own", text: "Tap Post Offer and set your price." }
  ],
  vault: [
    { screen: "vault", find: ["vault-signin"], title: "Sign in first", text: "Then you'll see your gold and orders." },
    { screen: "vault", find: ["vault-orders"], title: "Your orders", text: "Follow each one until it's done." },
    { screen: "vault", find: ["vault-details"], title: "My Details", text: "Your name, address and Pi Wallet." },
    { screen: "vault", find: ["vault-rewards"], title: "Rewards", text: "Your Genesis pass and member votes." }
  ],
  stores: [
    { screen: "shop", find: ["store-open"], open: ["shop-vendors"], title: "Open your store", text: "Send your details; COMEX approves new stores." },
    { screen: "shop", find: ["store-tabs"], open: ["shop-vendors"], title: "Sales and pieces", text: "List pieces under Seller, and check Orders." },
    { screen: "shop", find: ["store-handover", "store-tabs"], open: ["shop-vendors"], title: "Hand over", text: "At the counter, tap Hand Over and enter the buyer's PIN." }
  ],
  desk: [
    { screen: "desk", find: ["desk-orders"], open: ["desk-tab-orders"], title: "Check payments first", text: "Confirm the money arrived before you hand over gold." },
    { screen: "desk", find: ["desk-complete", "desk-orders"], open: ["desk-tab-orders"], title: "Finish the order", text: "Add the bar serial or tracking, then tap Complete Order." },
    { screen: "desk", find: ["desk-add"], open: ["desk-tab-catalog"], title: "Add pieces", text: "New items for the shop go here." }
  ]
};
