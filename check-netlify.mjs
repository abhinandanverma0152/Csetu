import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import handler from "./netlify/functions/api.mjs";
const call = (path, httpMethod = "GET") =>
  handler(new Request("https://example.org" + path, { method: httpMethod }), {
    ip: "127.0.0.1",
  });
delete process.env.JWT_SECRET;
assert.equal((await (await call("/api/session")).json()).setup, true);
assert.equal((await call("/api/login", "POST")).status, 503);
process.env.JWT_SECRET = randomUUID();
process.env.MONGO_URI = "mongodb://127.0.0.1:27017/test_" + randomUUID();
process.env.ADMIN_EMAIL = "admin@example.org";
process.env.ADMIN_PASSWORD = randomUUID();
try {
  const res = await call("/.netlify/functions/api/session");
  assert.equal(res.status, 200, res.statusText);
  assert.equal(Object.keys((await res.json()).states).length, 36);
  assert.deepEqual(await (await call("/api/doctors")).json(), []);
  const login = await handler(
    new Request("https://example.org/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Care": "1" },
      body: JSON.stringify({
        email: process.env.ADMIN_EMAIL,
        password: process.env.ADMIN_PASSWORD,
      }),
    }),
    { ip: "127.0.0.1" },
  );
  assert.equal(login.status, 200);
  assert.match(login.headers.get("set-cookie"), /HttpOnly/);
  console.log("Netlify preview and MongoDB API passed");
} finally {
  if (mongoose.connection.name === process.env.MONGO_URI.split("/").at(-1))
    await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
