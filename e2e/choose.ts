import type { Locator } from "@playwright/test";

/** Opens a Guestpaper dropdown and picks the option with this value. */
export async function choose(combobox: Locator, value: string) {
  await combobox.click();
  await combobox.page().locator('[role="listbox"]:visible [role="option"][data-value="' + value + '"]').click();
}
