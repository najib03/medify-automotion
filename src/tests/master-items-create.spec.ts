import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { writeExcelReport, type ExcelRow } from "../utils/excelReporter.js";

const results: ExcelRow[] = [];

function nowISO() {
  return new Date().toISOString();
}

function ensureDir(dirPath: string) {
  fs.mkdirSync(dirPath, { recursive: true });
}

/**
 * Wait DataTables redraw:
 * - #loading-filter (custom)
 * - #table_processing (DataTables)
 * - small delay for DOM update
 */
async function clickFilterAndWait(page: any) {
  const btn = page.locator(".btn-get-data");
  const loadingFilter = page.locator("#loading-filter");
  const tableProcessing = page.locator("#table_processing"); // DataTables standard

  await btn.click();

  // Wait custom loading if exists
  if (await loadingFilter.count()) {
    await loadingFilter.waitFor({ state: "visible", timeout: 2000 }).catch(() => { });
    await loadingFilter.waitFor({ state: "hidden", timeout: 15000 }).catch(() => { });
  }

  // Wait DataTables processing if exists
  if (await tableProcessing.count()) {
    await tableProcessing.waitFor({ state: "visible", timeout: 2000 }).catch(() => { });
    await tableProcessing.waitFor({ state: "hidden", timeout: 15000 }).catch(() => { });
  }

  // Small tick for table redraw
  await page.waitForTimeout(500);
}

/**
 * Retry find row text in DataTables after applying filter-nama
 */
async function expectRowVisibleWithRetry(page: any, nama: string, screenshotDir: string) {
  const maxAttempts = 6;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    // Ensure filter value is set
    const filter = page.locator("#filter-nama");
    await filter.fill(""); // clear
    await filter.fill(nama);

    await clickFilterAndWait(page);

    // Wait table body attached
    await page.waitForSelector("#table tbody", { state: "attached", timeout: 10000 });

    const row = page.locator("#table tbody tr").filter({ hasText: nama });

    if (await row.count()) {
      await expect(row.first()).toBeVisible({ timeout: 5000 });
      return; // success
    }

    // backoff before next retry
    await page.waitForTimeout(1200);

    if (attempt === maxAttempts) {
      const debugShot = path.join(screenshotDir, `verify-not-found-${Date.now()}.png`);
      await page.screenshot({ path: debugShot, fullPage: true }).catch(() => { });
      throw new Error(
        `Row not found after filtering (attempts=${maxAttempts}). name="${nama}". Debug screenshot: ${debugShot}`
      );
    }
  }
}

test.afterAll(async () => {
  const file = await writeExcelReport(results, "master-items-create-report.xlsx");
  console.log(`Excel report created: ${file}`);
});

test("Create Master Item - submit success and appears in list filter", async ({ page }) => {
  const start = Date.now();
  const screenshotDir = path.resolve("reports/screenshots");
  ensureDir(screenshotDir);

  const unique = Date.now();
  const payload = {
    nama: `Auto Item ${unique}`,
    harga_beli: "12000",
    laba: "15",
    supplier: "Tokopaedi",
    jenis: "Obat"
  };

  let screenshotPath: string | undefined;

  try {
    // 1) Open list page
    await page.goto("/master-items", { waitUntil: "domcontentloaded" });

    // 2) Click create button (stable selector from HTML)
    const createBtn = page.locator('a.btn.btn-secondary[href*="/master-items/form/new"]');
    await expect(createBtn).toBeVisible({ timeout: 10000 });
    await createBtn.click();
    await page.waitForLoadState("domcontentloaded");

    // 3) Ensure create form exists
    await expect(page.locator('input[name="nama"]')).toBeVisible({ timeout: 10_000 });

    // 4) Fill form
    await page.locator('input[name="nama"]').fill(payload.nama);
    await page.locator('input[name="harga_beli"]').fill(payload.harga_beli);
    await page.locator('input[name="laba"]').fill(payload.laba);

    await page.locator('select[name="supplier"]').selectOption({ label: payload.supplier });
    await page.locator('select[name="jenis"]').selectOption({ label: payload.jenis });

    // 5) Submit
    await page.getByRole("button", { name: /submit/i }).click();
    await page.waitForLoadState("domcontentloaded");

    // 6) Go back to list
    await page.goto("/master-items", { waitUntil: "domcontentloaded" });

    // 7) Verify appears via filter with retry (DataTables async safe)
    await expectRowVisibleWithRetry(page, payload.nama, screenshotDir);

    screenshotPath = path.join(screenshotDir, `create-item-PASS-${unique}.png`);
    await page.screenshot({ path: screenshotPath, fullPage: true });

    results.push({
      timestamp: nowISO(),
      testName: "Create Master Item - submit success and appears in list filter",
      status: "PASSED",
      url: page.url(),
      timeMs: Date.now() - start,
      screenshotPath
    });
  } catch (err: any) {
    screenshotPath = path.join(screenshotDir, `create-item-FAIL-${Date.now()}.png`);
    await page.screenshot({ path: screenshotPath, fullPage: true }).catch(() => { });
    results.push({
      timestamp: nowISO(),
      testName: "Create Master Item - submit success and appears in list filter",
      status: "FAILED",
      url: page.url(),
      timeMs: Date.now() - start,
      screenshotPath,
      error: err?.message || String(err)
    });
    throw err;
  }
});
