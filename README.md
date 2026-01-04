# Medify Automation

Playwright end-to-end tests for the Medify project.

## 🔧 Prerequisites

- Node.js (>=14)
- npm / yarn / pnpm
- Git (optional, for source control)

## ⚙️ Setup

1. Install dependencies

```bash
npm install
```

2. Install Playwright browsers

```bash
npx playwright install
```

(If running in CI or containers, use `npx playwright install --with-deps`)

## ▶️ Running tests

- Run all tests:

```bash
npx playwright test
```

- Run a single spec:

```bash
npx playwright test tests/master-items.spec.ts
```

- Run tests headed (for debugging):

```bash
npx playwright test --headed
```

- Run tests in debug mode:

```bash
npx playwright test --debug
```

## 📊 Reports

Test reports and traces are generated under `reports/` and Playwright's default `playwright-report/` / `test-results/`. To view an HTML report:

```bash
npx playwright show-report
```

> Note: The repo currently contains `reports/html/index.html` under the `reports/` directory.

## 🔁 CI Recommendations

In CI, use:

```bash
npm ci
npx playwright install --with-deps
npx playwright test
```

Ensure Playwright browsers are installed in your CI environment.

## 🧰 Project structure (partial)

- `tests/` — Playwright test files
- `src/` — test helpers / fixtures
- `reports/` — generated reports, traces, and screenshots
- `playwright.config.ts` — Playwright configuration

## Contributing

Contributions welcome. Please open an issue or submit a PR.

## License

Specify a license (e.g., `MIT`).
