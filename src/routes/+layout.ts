// Keep client-side rendering during Step 1 while stores still touch window/localStorage/Pi SDK.
// Individual static routes (privacy, terms, risk, contact) can opt into prerender = true.
export const ssr = false;
