// The words behind every "How it works" guide. Keep them short and in shop language, and change
// them whenever the matching screen or rule changes.
import rules from "../../shared/rules.json" with { type: "json" };

export type HelpId = "buy" | "shop" | "p2p" | "vault" | "stores" | "desk";

export interface HelpTopic {
  id: HelpId;
  label: string;
  title: string;
  steps: string[];
  faqs: { q: string; a: string[] }[];
}

const buyBackLess = Math.round((1 - rules.buybackRate) * 100);
const memberFee = Math.round(rules.p2pFeeRate * 100);
const passOff = Math.round(rules.holderFeeDiscount * 100);

export const HELP: HelpTopic[] = [
  {
    id: "buy",
    label: "Buy & Sell",
    title: "Buying and selling gold",
    steps: [
      "Sign in with Pi.",
      "Pick how much gold you want, from 0.01g.",
      "Tap Buy, then Pay Now, and confirm in your Pi Wallet.",
      "Find your order in your Vault."
    ],
    faqs: [
      { q: "What is CMXGOLD?", a: ["It's how we count your gold: 100 CMXGOLD is 1g."] },
      {
        q: "What price do I pay?",
        a: ["Today's gold price, shown before you pay.", "If the price moves before you pay, nothing is charged, so check it and try again."]
      },
      {
        q: "How do I sell back?",
        a: [
          `Choose Sell Back and pick an amount; we pay ${buyBackLess}% below today's price.`,
          "Send that gold to the COMEX address shown, with the note if there is one.",
          "Paste the transfer reference and confirm.",
          "We check it, then send your payout."
        ]
      },
      {
        q: "Can I keep the gold in my own Pi Wallet?",
        a: [
          "Yes. In your Vault, open My Details and add your wallet address.",
          "Then add CMXGOLD to your wallet with the code shown there.",
          "Until then, your order waits for our team to send it."
        ]
      },
      {
        q: "How do monthly plans work?",
        a: [
          "Approve the plan in your Pi Wallet, and each payment adds gold worth what you paid.",
          "Keep enough π in your wallet for each renewal.",
          "Tap Extend Plan when it shows to keep the plan going.",
          "Stop anytime; your plan stays until the date shown."
        ]
      }
    ]
  },
  {
    id: "shop",
    label: "Shop",
    title: "Getting real gold",
    steps: [
      "Pick a piece and tap Select.",
      "Choose Buy with Pi, or Redeem CMXGOLD to use gold you already hold.",
      "Choose Shop Pickup or Delivery.",
      "Check the total, then confirm."
    ],
    faqs: [
      { q: "What is the workmanship charge?", a: ["It's the cost of making the piece, and it's included in the price shown."] },
      {
        q: "How does Redeem work?",
        a: ["Send the gold to the COMEX address shown and paste the transfer reference.", "Then you pay only workmanship and any delivery."]
      },
      {
        q: "How does delivery work?",
        a: ["Add your name, phone and address, then pick a courier.", "Each courier shows its fee and whether it's insured."]
      },
      {
        q: "How do I collect from a partner store?",
        a: [
          "Your pickup PIN is kept on this phone, under Shop, Vendors, Orders.",
          "Give it only when the piece is in your hand.",
          "Lost it? Tap New PIN."
        ]
      },
      {
        q: "Something wrong with a store piece?",
        a: [
          "Before you give your PIN, tap Report Issue under Shop, Vendors, Orders.",
          "Film yourself opening it without cuts, and add the video link."
        ]
      }
    ]
  },
  {
    id: "p2p",
    label: "P2P",
    title: "Buying from members",
    steps: [
      "First set up your wallet to hold CMXGOLD, in Vault under My Details.",
      "Tap Buy on an offer.",
      "Send the exact π shown from your Pi Wallet, with the note.",
      "Tap Check Payment to get your gold."
    ],
    faqs: [
      {
        q: "How do I sell my gold?",
        a: [
          "Open Post Offer and set your price in π.",
          "Send the gold to the COMEX address shown, paste the transfer reference and post.",
          "The buyer pays your wallet directly, then we send them the gold."
        ]
      },
      { q: "What does it cost?", a: [`We keep ${memberFee}% of the gold sold, and nothing if the seller holds a Genesis pass.`] },
      {
        q: "Can I cancel?",
        a: ["Sellers can cancel while nobody has bought, and the gold is sent back.", "Buyers can cancel before paying."]
      },
      {
        q: "I paid but have no gold",
        a: [
          "Check your wallet can hold CMXGOLD, then tap Check Payment again.",
          "Still nothing? Tap Get Help and our team checks it."
        ]
      },
      { q: "Can I buy several offers at once?", a: ["Finish one purchase before you start the next."] }
    ]
  },
  {
    id: "vault",
    label: "Vault",
    title: "Your vault",
    steps: [
      "Orders lists what you've bought, sold or redeemed.",
      "My Details keeps your name, phone, address and wallet.",
      "Rewards holds your Genesis pass and member votes."
    ],
    faqs: [
      {
        q: "What does my order status mean?",
        a: [
          "Checking your payment: we're confirming it first.",
          "In progress: we're working on it.",
          "On the way: it has been sent.",
          "Done: your order is complete."
        ]
      },
      { q: "What is My QR for?", a: ["Show it at the counter so our team can find you."] },
      { q: "How do rewards work?", a: ["Each purchase earns a little gold back, and double with a Genesis pass."] },
      {
        q: "What does the Genesis pass give me?",
        a: [
          `${passOff}% off workmanship on COMEX pieces, double rewards and votes, and pieces made for holders.`,
          "No COMEX fee when you sell to a member.",
          "Perks stay while the pass is in your wallet. It is not gold or an investment."
        ]
      }
    ]
  },
  {
    id: "stores",
    label: "Stores",
    title: "Selling as a store",
    steps: [
      "Tap Open Store and send your details.",
      "Once COMEX approves you, choose a store plan.",
      "List your pieces with their weight and workmanship.",
      "At the counter, tap Hand Over, enter the buyer's PIN and confirm."
    ],
    faqs: [
      { q: "When am I paid?", a: ["COMEX pays your share after the handover is confirmed.", "Your orders show Payment due, then Paid to you."] },
      { q: "What does COMEX keep?", a: ["A share of each sale, shown on your store card."] },
      { q: "Why isn't my piece showing?", a: ["Pieces you ask COMEX to check appear after approval."] },
      { q: "The PIN isn't accepted", a: ["Check the order code, then ask the buyer for a new PIN.", "After five wrong tries, contact COMEX."] }
    ]
  },
  {
    id: "desk",
    label: "Team",
    title: "Running the desk",
    steps: [
      "Open Orders and start with any marked Checking payment.",
      "Confirm the money arrived before you hand over gold.",
      "Add the bar serial or tracking number, then tap Complete Order."
    ],
    faqs: [
      { q: "An order says Check wallet first", a: ["The gold may already have been sent.", "Look at the wallet history before you send anything."] },
      { q: "Who can tap Payment OK?", a: ["Only the owner, after checking the payment."] },
      {
        q: "When do I collect renewals?",
        a: [
          "Once a week, under Team (owner only), with the Pi Wallet that receives plan payments.",
          "A plan collected too late stops renewing."
        ]
      },
      {
        q: "Where are approvals and disputes?",
        a: [
          "Under Shop, Vendors, Admin.",
          "Check the buyer's video, then choose Pay Store or Refund Buyer.",
          "After sending money, record it with Mark Paid."
        ]
      }
    ]
  }
];

/** The team guide is for the team only. */
export const helpTopics = (isTeam: boolean) => HELP.filter((t) => isTeam || t.id !== "desk");

export const helpForScreen = (screen: string): HelpId => (HELP.find((t) => t.id === screen)?.id ?? "buy");
