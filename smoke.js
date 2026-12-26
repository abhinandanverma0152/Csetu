import { chromium } from "playwright-core";
const b = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await b.newPage();
  p.setDefaultTimeout(4000);
  p.on("pageerror", console.error);
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 180));
  });
  for (const width of [1366, 390]) {
    await p.setViewportSize({ width, height: 950 });
    await p.goto("http://localhost:3000", { waitUntil: "networkidle" });
    await p.screenshot({ path: "/tmp/" + width + ".jpg" });
    await p.getByRole("button", { name: "Accessibility settings" }).click();
    await p.getByText("Dark", { exact: true }).click();
    await p.keyboard.press("Escape");
    await p.reload({ waitUntil: "networkidle" });
    console.log(await p.locator("html").getAttribute("class"));
    await p.getByText("Search Doctors").click();
    await p.locator(".card").first().click();
    await p.getByText("Book appointment").click();
    await p.getByText("Welcome back").waitFor();
  }
  await p.goto("http://localhost:3000/register");
  for (const [k, v] of Object.entries({
    name: "Sample",
    email: "sample" + Date.now() + "@example.org",
    mobile: "9999999999",
    dob: "1990-01-01",
    city: "Delhi",
    district: "New Delhi",
    address: "Sample",
    pin: "110001",
    password: "testing-example",
    confirm: "testing-example",
  }))
    await p.locator("[name=" + k + "]").fill(v);
  await p.locator("[name=state]").selectOption("Delhi");
  await p.locator("[name=district]").fill("New Delhi");
  await p.locator("[name=gender]").selectOption("Other");
  await p.locator("[name=consent]").check();
  await p.getByText("Create account", { exact: true }).click();
  await p.getByText("Find doctors").click();
  await p.locator(".card").first().click();
  await p.getByText("Book appointment").click();
  await p.locator("main button[aria-pressed]").first().click();
  await p.locator("main .row").last().locator("button").first().click();
  await p.getByText("Request appointment").click();
  await p.getByText("Download receipt").waitFor();
  console.log("Patient booking passed");
} finally {
  await b.close();
}
