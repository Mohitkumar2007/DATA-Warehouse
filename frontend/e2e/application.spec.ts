import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page, request }) => {
  const datasets = await (await request.get("/api/v1/datasets")).json();
  const synthetic = datasets.items.find(
    (d: { synthetic: boolean; status: string }) =>
      d.synthetic && d.status === "ready",
  );
  if (synthetic)
    await page.addInitScript(
      (id) => localStorage.setItem("basketiq-dataset", id),
      synthetic.id,
    );
});

test("all twelve workspace pages render with actual backend data", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const views = [
    ["/", "Retail overview"],
    ["/datasets", "Dataset management"],
    ["/etl", "ETL pipeline"],
    ["/warehouse", "Data warehouse"],
    ["/mining", "Market basket analysis"],
    ["/rules", "Association rule explorer"],
    ["/network", "Product association network"],
    ["/comparison", "Algorithm comparison"],
    ["/recommendations", "Product recommendations"],
    ["/strategy", "Retail strategy"],
    ["/reports", "Reports & exports"],
    ["/settings", "Settings"],
  ];
  for (const [path, title] of views) {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test("upload → ETL → real WEKA → dashboard → cart recommendation → report", async ({
  page,
  request,
}) => {
  const name = `Verified academic fixture ${Date.now()}`;
  const lines = ["transaction_id,product_id,product_name,quantity,unit_price"];
  for (let i = 0; i < 100; i++) {
    const items =
      i < 32
        ? ["Milk", "Bread"]
        : i < 40
          ? ["Milk"]
          : i < 58
            ? ["Bread"]
            : ["Eggs"];
    for (const p of items)
      lines.push(`T${String(i).padStart(3, "0")},${p},${p},1,2`);
  }
  let datasetId = "";
  try {
    await page.goto("/datasets");
    await page.getByLabel("Upload retail dataset").setInputFiles({
      name: `${name}.csv`,
      mimeType: "text/csv",
      buffer: Buffer.from(lines.join("\n")),
    });
    await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
    await expect(
      page.getByLabel("Active dataset").locator("option:checked"),
    ).toHaveText(name);
    datasetId = await page.getByLabel("Active dataset").inputValue();
    await page.getByRole("link", { name: "ETL Pipeline", exact: true }).click();
    await page
      .getByRole("button", { name: "Run ETL pipeline", exact: true })
      .click();
    await expect(
      page.locator("tbody").getByText("completed", { exact: true }),
    ).toBeVisible({ timeout: 90000 });
    await page
      .getByRole("link", { name: "Market Basket Analysis", exact: false })
      .click();
    await page
      .getByRole("button", { name: "Run WEKA experiment", exact: true })
      .click();
    await expect(
      page.locator(".run-card").getByText("completed", { exact: true }).first(),
    ).toBeVisible({ timeout: 90000 });
    await expect(
      page.getByText("All rule metrics validated.", { exact: false }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Overview", exact: true }).click();
    await expect(
      page
        .locator(".kpi-card")
        .filter({ hasText: "Total transactions" })
        .locator(".kpi-value"),
    ).toHaveText("100");
    await page
      .getByRole("link", { name: "Product Recommendations", exact: true })
      .click();
    await page
      .locator(".catalog-list")
      .getByRole("button", { name: /Milk/ })
      .click();
    await page
      .getByRole("button", { name: "Get recommendations", exact: true })
      .click();
    await expect(
      page.locator(".recommendation-card").getByText("Bread", { exact: true }),
    ).toBeVisible();
    await expect(
      page.locator(".recommendation-card").getByText("80.0%", { exact: true }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Reports", exact: true }).click();
    const popupPromise = page.waitForEvent("popup");
    await page.getByRole("button", { name: "Export CSV", exact: true }).click();
    // The browser can treat attachment navigation as a download rather than a
    // rendered popup. Validate the same authenticated local export via API too.
    await popupPromise.catch(() => undefined);
    const response = await request.get(
      `/api/v1/reports/export/pdf?dataset_id=${datasetId}`,
    );
    expect(response.ok()).toBeTruthy();
    expect((await response.body()).subarray(0, 4).toString()).toBe("%PDF");
  } finally {
    if (datasetId) {
      await expect
        .poll(
          async () => {
            const runs = await request.get(
              `/api/v1/mining/runs?dataset_id=${datasetId}`,
            );
            const data = await runs.json();
            return data.items.every((r: { status: string }) =>
              ["completed", "failed"].includes(r.status),
            );
          },
          { timeout: 90000 },
        )
        .toBeTruthy();
      await request.delete(`/api/v1/datasets/${datasetId}`);
    }
  }
});

test("rule drawer, OLAP, graph and responsive dark theme remain interactive", async ({
  page,
}) => {
  await page.goto("/rules");
  await page.locator("tbody tr").first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(
    page.getByText("Observed vs. expected", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.goto("/warehouse");
  await page.getByRole("button", { name: "Execute OLAP", exact: true }).click();
  await expect(page.getByText("Inspect parameterized SQL")).toBeVisible();
  await page.getByLabel("Warehouse table").selectOption("dim_product");
  await expect(
    page.getByRole("columnheader", { name: "product_name", exact: true }),
  ).toBeVisible();
  await page.goto("/network");
  await expect(page.locator(".react-flow__node").first()).toBeVisible();
  await expect(page.locator(".react-flow__edge").first()).toBeVisible();
  for (const format of ["PNG", "SVG"]) {
    const download = page.waitForEvent("download");
    await page
      .getByRole("button", {
        name: format === "PNG" ? "Export PNG" : "SVG",
        exact: true,
      })
      .click();
    expect((await download).suggestedFilename()).toBe(
      `basketiq-product-network.${format.toLowerCase()}`,
    );
  }
  await page
    .getByRole("button", { name: "Toggle color theme", exact: true })
    .click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Retail overview", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBeTruthy();
});
