import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import mongoose from "mongoose";
import crypto from "node:crypto";
process.env.NODE_ENV = "test";
process.env.DEMO = "false";
process.env.RAZOR_WEBHOOK_SECRET = crypto.randomUUID();
process.env.OTP = "false";
process.env.SMTP_URL = process.env.SMS_URL = "";
process.env.JWT_SECRET = crypto.randomUUID();
process.env.MONGO_URI =
  (process.env.TEST_MONGO_BASE || "mongodb://127.0.0.1:27017/") +
  "test_" +
  crypto.randomBytes(6).toString("hex");
process.env.ADMIN_EMAIL = "admin@example.org";
const password = (process.env.ADMIN_PASSWORD = crypto.randomUUID());
const { default: app, init } = await import("./server.js");
const a = request.agent(app),
  p = request.agent(app),
  d = request.agent(app);
const post = (agent, url) => agent.post("/api/" + url).set("X-Care", "1");
const form = {
  email: "p@example.org",
  password,
  confirm: password,
  name: "Example",
  mobile: "9999999999",
  address: "Test",
  state: "Delhi",
  city: "Delhi",
  district: "New Delhi",
  pin: "110001",
  gender: "Other",
  dob: "1990-06-06",
  consent: "yes",
  role: "patient",
};
test("isolated MongoDB workflows", async (t) => {
  await init();
  try {
    await t.test("registration, authentication, authorization", async () => {
      assert.equal(
        Object.keys((await p.get("/api/session")).body.states).length,
        36,
      );
      await post(p, "register").send(form).expect(200);
      await p.get("/api/accounts").expect(403);
      await post(a, "login")
        .send({ email: process.env.ADMIN_EMAIL, password: "wrong" })
        .expect(401);
      await post(a, "login")
        .send({ email: process.env.ADMIN_EMAIL, password })
        .expect(200);
    });
    let doctor;
    await t.test(
      "private documents and explicit credential review",
      async () => {
        const req = post(d, "register").field({
          ...form,
          role: "doctor",
          email: "d@example.org",
          registration: "TEST",
          council: "Test",
          stateRegistration: "Test",
          college: "Test",
          qualification: "Test",
          experience: 2,
          fee: 500,
          clinic: "Test",
          specialty: "Cardiologist",
          mode: "Both",
        });
        for (const k of ["photo", "degree", "identity", "certificate"])
          req.attach(k, "public/test.png");
        doctor = (await req.expect(200)).body;
        assert.equal(doctor.status, "Pending Verification");
        assert.equal((await p.get("/api/doctors")).body.length, 0);
        await p
          .get(
            "/api/file/" +
              doctor._id +
              "/" +
              doctor.files.find((x) => x.kind === "identity")._id,
          )
          .expect(403);
        const review = "review/" + doctor._id;
        await post(a, review)
          .send({ status: "Verified", version: 0 })
          .expect(400);
        await post(a, review)
          .send({ status: "Under Review", reference: "Checking", version: 0 })
          .expect(200);
        await post(a, review)
          .send({
            status: "Verified",
            reference: "TEST ONLY",
            checked: true,
            version: 1,
          })
          .expect(200);
      },
    );
    await t.test(
      "concurrent booking, confirmation, rescheduling and release",
      async () => {
        const time = new Date(Math.ceil(Date.now() / 60000) * 60000 + 3600000),
          other = new Date(+time + 3600000);
        for (const t of [time, other])
          await post(d, "slots").send({ time: t }).expect(200);
        const book = () =>
          post(p, "visits").send({ doctor: doctor._id, time, mode: "Online" });
        const results = await Promise.all([book(), book()]);
        assert.deepEqual(results.map((x) => x.status).sort(), [200, 409]);
        const path = "visits/" + results.find((x) => x.status === 200).body._id;
        await post(p, path).send({ status: "Confirmed" }).expect(403);
        await post(d, path).send({ status: "Confirmed" }).expect(200);
        await post(p, path)
          .send({ status: "Rescheduled", time: other })
          .expect(200);
        await post(p, path).send({ status: "Cancelled" }).expect(200);
        await book().expect(200);
      },
    );
    await t.test("reject unsigned payment callbacks", async () => {
      await request(app)
        .post("/api/razorpay/webhook")
        .send({ event: "payment.captured" })
        .expect(403);
    });
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
