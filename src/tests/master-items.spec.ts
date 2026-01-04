import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { writeExcelReport, type ExcelRow } from "../utils/excelReporter.js";

const results: ExcelRow[] = [];

function nowISO() {
  return new Date().toISOString();
}

test.afterAll(async () => {
  const file = await writeExcelReport(results, "master-items-report.xlsx");
  console.log(`Excel report created: ${file}`);
});

test("Master Items list page should load and show Create button + table", async ({ page }) => {
  const start = Date.now();
  const screenshotDir = path.resolve("reports/screenshots");
  fs.mkdirSync(screenshotDir, { recursive: true });
  let screenshotPath: string | undefined;

  try {
    await page.goto("/master-items", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/master-items/i);

    // Create button
    const createBtn = page.locator('a.btn.btn-secondary[href*="/master-items/form/new"]');
    await expect(createBtn).toBeVisible();
    await expect(createBtn).toContainText(/\+ Master Items Baru/i);

    // Table exists
    await expect(page.locator("#table")).toBeVisible();

    screenshotPath = path.join(screenshotDir, `master-items-list-PASS-${Date.now()}.png`);
    await page.screenshot({ path: screenshotPath, fullPage: true });

    results.push({
      timestamp: nowISO(),
      testName: "Master Items list page should load and show Create button + table",
      status: "PASSED",
      url: page.url(),
      timeMs: Date.now() - start,
      screenshotPath
    });
  } catch (err: any) {
    screenshotPath = path.join(screenshotDir, `master-items-list-FAIL-${Date.now()}.png`);
    await page.screenshot({ path: screenshotPath, fullPage: true }).catch(() => {});
    results.push({
      timestamp: nowISO(),
      testName: "Master Items list page should load and show Create button + table",
      status: "FAILED",
      url: page.url(),
      timeMs: Date.now() - start,
      screenshotPath,
      error: err?.message || String(err)
    });
    throw err;
  }
});
