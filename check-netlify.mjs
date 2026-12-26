import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { handler } from "./netlify/functions/api.mjs";
const call = (path, httpMethod = "GET") =>
  handler({ path, httpMethod, headers: {}, body: null }, {});
delete process.env.JWT_SECRET;
assert.equal(JSON.parse((await call("/api/session")).body).setup, true);
assert.equal((await call("/api/login", "POST")).statusCode, 503);
process.env.JWT_SECRET = randomUUID();
process.env.MONGO_URI = "mongodb://127.0.0.1:27017/test_" + randomUUID();
process.env.ADMIN_EMAIL = process.env.ADMIN_PASSWORD = "";
try {
  const res = await call("/.netlify/functions/api/session");
  assert.equal(res.statusCode, 200, res.body.slice(0, 100));
  assert.equal(Object.keys(JSON.parse(res.body).states).length, 36);
  assert.deepEqual(JSON.parse((await call("/api/doctors")).body), []);
  console.log("Netlify preview and MongoDB API passed");
} finally {
  if (mongoose.connection.name === process.env.MONGO_URI.split("/").at(-1))
    await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
