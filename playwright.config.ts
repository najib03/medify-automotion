import { defineConfig } from "@playwright/test";

export default defineConfig({
    testDir: "./src/tests",
    timeout: 60_000,
    retries: 0,
    reporter: [
        ["html", { outputFolder: "reports/html", open: "never" }],
        ["list"]
    ],
    use: {
        baseURL: "https://qa-test.medifyapp.com",
        headless: true,
        screenshot: "only-on-failure",
        video: "retain-on-failure",
        trace: "retain-on-failure"
    },
    outputDir: "reports/.playwright-artifacts"
});
