import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { writeExcelReport, type ExcelRow } from "../utils/excelReporter.js";

const results: ExcelRow[] = [];

function nowISO() {
    return new Date().toISOString();
}

function fileSafeTimestamp() {
    // Windows-safe: no ":" characters
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(
        d.getMinutes()
    )}${pad(d.getSeconds())}`;
}

function ensureDir(dirPath: string) {
    fs.mkdirSync(dirPath, { recursive: true });
}

async function sleep(ms: number) {
    await new Promise((r) => setTimeout(r, ms));
}

async function takeShot(page: any, name: string) {
    const dir = path.resolve("reports/screenshots");
    ensureDir(dir);
    const file = path.join(dir, `${name}-${Date.now()}.png`);
    await page.screenshot({ path: file, fullPage: true }).catch(() => { });
    return file;
}

async function record(
    testName: string,
    status: "PASSED" | "FAILED",
    page: any,
    start: number,
    screenshotPath?: string,
    error?: string
) {
    results.push({
        timestamp: nowISO(),
        testName,
        status,
        url: page.url(),
        timeMs: Date.now() - start,
        screenshotPath,
        error,
    });
}

/**
 * HTML5 validation is native:
 * assert form-level validity (reliable across browsers).
 */
async function expectFormInvalid(page: any) {
    const isValid = await page.evaluate(() => {
        const form = document.querySelector("form") as HTMLFormElement | null;
        return form ? form.checkValidity() : true;
    });
    expect(isValid).toBe(false);
}

async function gotoCreate(page: any) {
    await page.goto("/master-items/form/new", { waitUntil: "domcontentloaded" });
    await expect(page.locator('input[name="nama"]')).toBeVisible({ timeout: 10_000 });
}

async function clickSubmit(page: any) {
    await page.getByRole("button", { name: /submit/i }).click();
    await page.waitForLoadState("domcontentloaded");
}

/**
 * Fill a base-valid payload, with overrides for negative cases.
 * supplier/jenis can be "" to keep --Pilih--
 */
async function fillBase(
    page: any,
    overrides?: Partial<{
        nama: string;
        harga_beli: string;
        laba: string;
        supplier: string; // "" means --Pilih--
        jenis: string; // "" means --Pilih--
    }>
) {
    const unique = Date.now();
    const data = {
        nama: `NEG Base ${unique}`,
        harga_beli: "12000",
        laba: "15",
        supplier: "Tokopaedi",
        jenis: "Obat",
        ...overrides,
    };

    await page.locator('input[name="nama"]').fill(data.nama);
    await page.locator('input[name="harga_beli"]').fill(data.harga_beli);
    await page.locator('input[name="laba"]').fill(data.laba);

    if (data.supplier === "") {
        await page.locator('select[name="supplier"]').selectOption({ value: "" });
    } else {
        await page.locator('select[name="supplier"]').selectOption({ label: data.supplier });
    }

    if (data.jenis === "") {
        await page.locator('select[name="jenis"]').selectOption({ value: "" });
    } else {
        await page.locator('select[name="jenis"]').selectOption({ label: data.jenis });
    }

    return data;
}

/**
 * Returns how many rows match after filtering by name in the list page.
 * If > 0 -> record exists => BUG for negative tests.
 */
async function checkCreatedCountInList(page: any, namaValue: string): Promise<number> {
    await page.goto("/master-items", { waitUntil: "domcontentloaded" });
    await page.locator("#filter-nama").fill("");
    await page.locator("#filter-nama").fill(namaValue);
    await page.locator(".btn-get-data").click();
    await page.waitForTimeout(1500);
    const row = page.locator("#table tbody tr").filter({ hasText: namaValue });
    return await row.count();
}

/**
 * If record exists -> BUG:
 * - record to Excel (FAILED)
 * - screenshot
 * - throw to make Playwright test NOT PASSED
 */
async function failIfCreated(params: {
    page: any;
    start: number;
    caseName: string;
    namaValue: string;
    bugMessage: string;
}) {
    const { page, start, caseName, namaValue, bugMessage } = params;

    const createdCount = await checkCreatedCountInList(page, namaValue);
    if (createdCount > 0) {
        const shot = await takeShot(page, `${caseName}-BUG`);
        await record(`${caseName} (BUG: created)`, "FAILED", page, start, shot, bugMessage);
        throw new Error(bugMessage);
    }
}

/**
 * Write excel with retries to avoid EBUSY when file is open/locked.
 */
async function writeExcelWithRetry(rows: ExcelRow[], baseName: string, maxRetries = 5) {
    const ts = fileSafeTimestamp();
    const fileName = `${baseName}-${ts}.xlsx`;

    let lastErr: any;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            const out = await writeExcelReport(rows, fileName);
            return out;
        } catch (err: any) {
            lastErr = err;
            const msg = err?.message || String(err);

            // Typical Windows lock message: EBUSY / EPERM
            if (/EBUSY|EPERM|locked|resource busy/i.test(msg) && attempt < maxRetries) {
                await sleep(700 * attempt);
                continue;
            }
            throw err;
        }
    }
    throw lastErr;
}

test.afterAll(async () => {
    // IMPORTANT: use unique filename to avoid Excel lock issues
    const file = await writeExcelWithRetry(results, "master-items-negative-report");
    console.log(`Excel report created: ${file}`);
});

test.describe("Negative Suite - Create Master Item (BUG => NOT PASSED)", () => {
    test("NEG-01: required empty should be blocked (HTML5 validation)", async ({ page }) => {
        const start = Date.now();
        try {
            await gotoCreate(page);
            await page.getByRole("button", { name: /submit/i }).click();
            await expectFormInvalid(page);

            const shot = await takeShot(page, "NEG-01-PASS");
            await record("NEG-01: required empty blocked", "PASSED", page, start, shot);
        } catch (err: any) {
            const shot = await takeShot(page, "NEG-01-FAIL");
            await record("NEG-01: required empty blocked", "FAILED", page, start, shot, err?.message || String(err));
            throw err;
        }
    });

    test("NEG-02: partial required should be blocked", async ({ page }) => {
        const start = Date.now();
        try {
            await gotoCreate(page);

            await page.locator('input[name="nama"]').fill("NEG partial");
            await page.getByRole("button", { name: /submit/i }).click();
            await expectFormInvalid(page);

            const shot = await takeShot(page, "NEG-02-PASS");
            await record("NEG-02: partial required blocked", "PASSED", page, start, shot);
        } catch (err: any) {
            const shot = await takeShot(page, "NEG-02-FAIL");
            await record("NEG-02: partial required blocked", "FAILED", page, start, shot, err?.message || String(err));
            throw err;
        }
    });

    test("NEG-03: supplier/jenis not selected (--Pilih--) should be blocked", async ({ page }) => {
        const start = Date.now();
        try {
            await gotoCreate(page);

            await fillBase(page, { supplier: "", jenis: "" });
            await page.getByRole("button", { name: /submit/i }).click();
            await expectFormInvalid(page);

            const shot = await takeShot(page, "NEG-03-PASS");
            await record("NEG-03: supplier/jenis empty blocked", "PASSED", page, start, shot);
        } catch (err: any) {
            const shot = await takeShot(page, "NEG-03-FAIL");
            await record("NEG-03: supplier/jenis empty blocked", "FAILED", page, start, shot, err?.message || String(err));
            throw err;
        }
    });

    test("NEG-04: harga_beli negative should be rejected (if created => BUG)", async ({ page }) => {
        const start = Date.now();
        try {
            await gotoCreate(page);

            const data = await fillBase(page, { harga_beli: "-5000" });
            await clickSubmit(page);

            const onForm = page.url().includes("/master-items/form/new");
            const hasAlert = (await page.locator(".alert").count()) > 0;

            if (onForm || hasAlert) {
                const shot = await takeShot(page, "NEG-04-PASS");
                await record("NEG-04: harga_beli negative rejected", "PASSED", page, start, shot);
                return;
            }

            await failIfCreated({
                page,
                start,
                caseName: "NEG-04",
                namaValue: data.nama,
                bugMessage: `BUG: harga_beli negative accepted & created record. nama="${data.nama}"`,
            });

            const shot = await takeShot(page, "NEG-04-PASS");
            await record("NEG-04: harga_beli negative rejected", "PASSED", page, start, shot);
        } catch (err: any) {
            const shot = await takeShot(page, "NEG-04-FAIL");
            await record("NEG-04: harga_beli negative rejected", "FAILED", page, start, shot, err?.message || String(err));
            throw err;
        }
    });

    test("NEG-05: laba negative should be rejected (if created => BUG)", async ({ page }) => {
        const start = Date.now();
        try {
            await gotoCreate(page);

            const data = await fillBase(page, { laba: "-10" });
            await clickSubmit(page);

            const onForm = page.url().includes("/master-items/form/new");
            const hasAlert = (await page.locator(".alert").count()) > 0;

            if (onForm || hasAlert) {
                const shot = await takeShot(page, "NEG-05-PASS");
                await record("NEG-05: laba negative rejected", "PASSED", page, start, shot);
                return;
            }

            await failIfCreated({
                page,
                start,
                caseName: "NEG-05",
                namaValue: data.nama,
                bugMessage: `BUG: laba negative accepted & created record. nama="${data.nama}"`,
            });

            const shot = await takeShot(page, "NEG-05-PASS");
            await record("NEG-05: laba negative rejected", "PASSED", page, start, shot);
        } catch (err: any) {
            const shot = await takeShot(page, "NEG-05-FAIL");
            await record("NEG-05: laba negative rejected", "FAILED", page, start, shot, err?.message || String(err));
            throw err;
        }
    });

    test("NEG-06: laba > 100 should be rejected (if created => BUG)", async ({ page }) => {
        const start = Date.now();
        try {
            await gotoCreate(page);

            const data = await fillBase(page, { laba: "1000" });
            await clickSubmit(page);

            const onForm = page.url().includes("/master-items/form/new");
            const hasAlert = (await page.locator(".alert").count()) > 0;

            if (onForm || hasAlert) {
                const shot = await takeShot(page, "NEG-06-PASS");
                await record("NEG-06: laba > 100 rejected", "PASSED", page, start, shot);
                return;
            }

            await failIfCreated({
                page,
                start,
                caseName: "NEG-06",
                namaValue: data.nama,
                bugMessage: `BUG: laba > 100 accepted & created record. nama="${data.nama}"`,
            });

            const shot = await takeShot(page, "NEG-06-PASS");
            await record("NEG-06: laba > 100 rejected", "PASSED", page, start, shot);
        } catch (err: any) {
            const shot = await takeShot(page, "NEG-06-FAIL");
            await record("NEG-06: laba > 100 rejected", "FAILED", page, start, shot, err?.message || String(err));
            throw err;
        }
    });

    test("NEG-07: harga_beli overflow should show SQLSTATE[22003] (and not create)", async ({ page }) => {
        const start = Date.now();
        const unique = Date.now();
        const namaValue = `NEG Overflow ${unique}`;
        const hugeHarga = "864264872364876";

        try {
            await gotoCreate(page);

            await page.locator('input[name="nama"]').fill(namaValue);

            // Set huge value via DOM for input type=number
            const hargaInput = page.locator('input[name="harga_beli"]');
            await hargaInput.evaluate((el, val) => {
                const input = el as HTMLInputElement;
                input.value = val as string;
                input.dispatchEvent(new Event("input", { bubbles: true }));
                input.dispatchEvent(new Event("change", { bubbles: true }));
            }, hugeHarga);

            await expect(hargaInput).toHaveValue(hugeHarga);

            await page.locator('input[name="laba"]').fill("15");
            await page.locator('select[name="supplier"]').selectOption({ label: "Tokopaedi" });
            await page.locator('select[name="jenis"]').selectOption({ label: "Obat" });

            await clickSubmit(page);

            await expect(page.locator("body")).toContainText(/SQLSTATE\s*\[22003\]/i, { timeout: 10_000 });

            const shot = await takeShot(page, "NEG-07-PASS");
            await record("NEG-07: overflow shows SQLSTATE[22003]", "PASSED", page, start, shot);

            await failIfCreated({
                page,
                start,
                caseName: "NEG-07",
                namaValue,
                bugMessage: `BUG: overflow case created record. nama="${namaValue}"`,
            });
        } catch (err: any) {
            const shot = await takeShot(page, "NEG-07-FAIL");
            await record("NEG-07: overflow shows SQLSTATE[22003]", "FAILED", page, start, shot, err?.message || String(err));
            throw err;
        }
    });

    test("NEG-08: nama too long should be rejected (if created => BUG)", async ({ page }) => {
        const start = Date.now();
        const unique = Date.now();
        const longName = "A".repeat(300) + `_${unique}`;

        try {
            await gotoCreate(page);

            const data = await fillBase(page, { nama: longName });
            await clickSubmit(page);

            const onForm = page.url().includes("/master-items/form/new");
            const hasAlert = (await page.locator(".alert").count()) > 0;

            if (onForm || hasAlert) {
                const shot = await takeShot(page, "NEG-08-PASS");
                await record("NEG-08: nama too long rejected", "PASSED", page, start, shot);
                return;
            }

            await failIfCreated({
                page,
                start,
                caseName: "NEG-08",
                namaValue: data.nama,
                bugMessage: `BUG: nama too long accepted & created record. nama="${data.nama}"`,
            });

            const shot = await takeShot(page, "NEG-08-PASS");
            await record("NEG-08: nama too long rejected", "PASSED", page, start, shot);
        } catch (err: any) {
            const shot = await takeShot(page, "NEG-08-FAIL");
            await record("NEG-08: nama too long rejected", "FAILED", page, start, shot, err?.message || String(err));
            throw err;
        }
    });
});

