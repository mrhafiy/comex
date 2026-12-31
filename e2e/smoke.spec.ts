import { test, expect } from "@playwright/test";

test("app loads and navigates between Buy, Shop, P2P, and Vault tabs", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));

  await page.goto("/");
  await expect(page.getByText("COMEX Jewellers")).toBeVisible();

  // First-time visitors see the Welcome guide modal blocking the dock.
  const skipBtn = page.getByRole("button", { name: "Skip", exact: true });
  if (await skipBtn.isVisible().catch(() => false)) {
    await skipBtn.click();
  }

  for (const label of ["Shop", "P2P", "Vault", "Buy"]) {
    await page.getByRole("button", { name: label, exact: true }).click();
    await expect(page.getByRole("button", { name: label, exact: true })).toHaveAttribute(
      "aria-current",
      "page"
    );
  }

  expect(errors).toEqual([]);
});

test("hash deep links open the right tab directly", async ({ page }) => {
  await page.goto("/#/stores");
  await expect(page.getByRole("button", { name: "Shop", exact: true })).toHaveAttribute(
    "aria-current",
    "page"
  );
});
