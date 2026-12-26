import "dotenv/config";
import express from "express";
import mongoose from "mongoose";
import cookie from "cookie-parser";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import multer from "multer";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import mail from "nodemailer";
import axios from "axios";
import PDF from "pdfkit";
import { z } from "zod";
import * as india from "india-states-districts";
import { User, Visit, Site, Code, specialties } from "./models.js";
const E = process.env,
  prod = E.NODE_ENV === "production" || E.CARE_FUNCTION === "1",
  demo = !prod && E.DEMO === "true",
  secret = E.JWT_SECRET;
if (!secret || secret.length < 32)
  throw Error("Set JWT_SECRET (32+ characters)");
const app = express(),
  api = express.Router();
export default app;
const check = (ok, message = "Access denied", status = 403) => {
  if (!ok) throw Object.assign(Error(message), { status });
};
const text = z.string().trim().min(1).max(200),
  email = z.string().trim().toLowerCase().email(),
  password = z
    .string()
    .min(10)
    .refine((p) => Buffer.byteLength(p) <= 72);
const personal = z.object({
  name: text,
  mobile: z.string().regex(/^[6-9]\d{9}$/),
  gender: text,
  dob: z.iso.date().refine((d) => new Date(d) < new Date()),
  address: text,
  state: text.refine(india.stateExists),
  district: text,
  city: text,
  pin: z.string().regex(/^[1-9]\d{5}$/),
});
const medical = personal.extend({
  registration: text,
  council: text,
  stateRegistration: text,
  qualification: text,
  college: text,
  specialty: text,
  experience: z.coerce.number().int().min(0).max(80),
  clinic: text,
  fee: z.coerce.number().int().positive().max(100000),
  mode: z.enum(["Online", "In clinic", "Both"]),
});
const config = () => Site.findById("main");
const send = async (email, mobile, message) => {
  const jobs = [];
  if (E.SMTP_URL)
    jobs.push(
      mail.createTransport(E.SMTP_URL).sendMail({
        from: E.FROM,
        to: email,
        subject: "CareSetu update",
        text: message,
      }),
    );
  if (E.SMS_URL && mobile)
    jobs.push(
      axios.post(
        E.SMS_URL,
        { to: "+91" + mobile, message },
        { headers: { Authorization: "Bearer " + E.SMS_TOKEN }, timeout: 8000 },
      ),
    );
  await Promise.all(jobs);
};
async function notify(id, message) {
  const u = await User.findByIdAndUpdate(id, {
    $push: { notes: { $each: [message], $slice: -40 } },
  });
  if (u)
    await send(u.email, u.profile?.mobile, message).catch(() =>
      console.warn("Notification delivery failed"),
    );
}
function validSignature(body, sig, key) {
  if (!key || typeof sig !== "string" || !/^[a-f0-9]{64}$/.test(sig))
    return false;
  return crypto.timingSafeEqual(
    crypto.createHmac("sha256", key).update(body).digest(),
    Buffer.from(sig, "hex"),
  );
}
app.post(
  "/api/razorpay/webhook",
  express.raw({ type: "application/json" }),
  async (q, r) => {
    check(
      Buffer.isBuffer(q.body) &&
        validSignature(
          q.body,
          q.get("x-razorpay-signature"),
          E.RAZOR_WEBHOOK_SECRET,
        ),
    );
    const event = JSON.parse(q.body);
    if (event.event === "payment.captured") {
      const p = event.payload.payment.entity;
      const v = await Visit.findOne({ order: text.parse(p.order_id) });
      check(v, "Unknown order", 404);
      await recordPayment(v, p);
    }
    if (["refund.processed", "refund.failed"].includes(event.event)) {
      const refund = event.payload.refund.entity;
      await Visit.updateOne(
        {
          payment: text.parse(refund.payment_id),
          refund: text.parse(refund.id),
        },
        { $set: { refundStatus: refund.status } },
      );
    }
    r.json({ ok: true });
  },
);
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        "script-src": ["'self'", "https://checkout.razorpay.com"],
        "frame-src": ["https://*.razorpay.com"],
        "connect-src": ["'self'", "https://*.razorpay.com"],
      },
    },
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
  }),
  cookie(),
  express.json({ limit: "32kb" }),
);
app.use("/api", api);
api.use(rateLimit({ windowMs: 60000, limit: 250 }), async (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (req.method !== "GET") check(req.get("X-Care") === "1");
  try {
    const t = jwt.verify(req.cookies.session, secret, {
      algorithms: ["HS256"],
    });
    req.u = await User.findOne({
      _id: t.id,
      version: t.v,
      disabled: { $ne: true },
    }).select("-files.data");
  } catch {}
  next();
});
const role =
  (...roles) =>
  (q, r, n) => {
    check(
      q.u &&
        (!roles.length || roles.includes(q.u.role)) &&
        q.u.status !== "Suspended",
    );
    n();
  };
const safe = (u) =>
  u && {
    ...u.toObject(),
    hash: undefined,
    files: u.files.map((f) => ({ kind: f.kind, _id: f.id })),
  };
const login = (r, u) =>
  r
    .cookie(
      "session",
      jwt.sign({ id: u.id, v: u.version }, secret, { expiresIn: "8h" }),
      { httpOnly: true, sameSite: "strict", secure: prod, maxAge: 28800000 },
    )
    .json(safe(u));
const guard = rateLimit({ windowMs: 600000, limit: 20 });
const digest = (key, c) =>
  crypto
    .createHmac("sha256", secret)
    .update(key + c)
    .digest("hex");
api.get("/session", async (q, r) =>
  r.json({
    user: safe(q.u),
    site: await config(),
    states: Object.fromEntries(
      india
        .getAllStates()
        .sort()
        .map((s) => [s, india.getDistrictsByState(s)]),
    ),
    otp: E.OTP === "true",
    demo,
    pay: !!E.RAZOR_KEY,
  }),
);
api.post("/code", guard, async (q, r) => {
  const e = email.parse(q.body.email),
    purpose = z.enum(["reset", "register"]).parse(q.body.purpose),
    key = purpose + e,
    c = String(crypto.randomInt(100000, 1000000));
  check(E.SMTP_URL || demo, "Email delivery is not configured", 503);
  await Code.updateOne(
    { key },
    { digest: digest(key, c), expires: new Date(Date.now() + 600000) },
    { upsert: true },
  );
  if (demo && !E.SMTP_URL) console.log("Local test code", c);
  else
    await send(
      e,
      null,
      "Your " + purpose + " code is " + c + ". Valid for ten minutes.",
    );
  r.json({});
});
async function verify(key, code) {
  check(
    await Code.findOneAndDelete({
      key,
      digest: digest(key, text.parse(code)),
      expires: { $gt: new Date() },
    }),
    "Invalid or expired code",
    400,
  );
}
api.post("/reset", guard, async (q, r) => {
  const e = email.parse(q.body.email),
    p = password.parse(q.body.password);
  await verify("reset" + e, q.body.code);
  await User.updateOne(
    { email: e },
    { $set: { hash: await bcrypt.hash(p, 12) }, $inc: { version: 1 } },
  );
  r.json({});
});
api.post("/login", guard, async (q, r) => {
  const u = await User.findOne({ email: email.parse(q.body.email) });
  check(
    u &&
      !u.disabled &&
      password.safeParse(q.body.password).success &&
      (await bcrypt.compare(q.body.password, u.hash)),
    "Invalid email or password",
    401,
  );
  login(r, u);
});
api.post("/logout", async (q, r) => {
  if (q.u) await User.updateOne({ _id: q.u.id }, { $inc: { version: 1 } });
  r.clearCookie("session").json({});
});
const kinds = ["photo", "certificate", "degree", "identity", "support"];
const upload = multer({
  limits: { files: 5, fileSize: 2500000, fields: 40, fieldSize: 1024 },
}).fields(kinds.map((name) => ({ name, maxCount: 1 })));
function files(q) {
  return Object.entries(q.files || {}).map(([kind, [f]]) => {
    const data = f.buffer,
      hex = data.subarray(0, 8).toString("hex"),
      mime = hex.startsWith("ffd8ff")
        ? "image/jpeg"
        : hex === "89504e470d0a1a0a"
          ? "image/png"
          : hex.startsWith("255044462d")
            ? "application/pdf"
            : null;
    check(
      mime && (kind !== "photo" || mime.startsWith("image")),
      "Use JPEG, PNG or a PDF document",
      400,
    );
    return { kind, mime, data };
  });
}
api.post("/register", guard, upload, async (q, r) => {
  const b = q.body,
    e = email.parse(b.email),
    role = z.enum(["patient", "doctor"]).parse(b.role),
    doc = role === "doctor",
    profile = (doc ? medical : personal).parse(b),
    docs = files(q);
  check(
    b.consent === "yes" && b.password === b.confirm,
    "Check consent and passwords",
    400,
  );
  if (doc)
    check(
      (await config()).specialties.includes(profile.specialty) &&
        kinds.slice(0, 4).every((k) => docs.some((f) => f.kind === k)),
      "Missing documents or invalid specialty",
      400,
    );
  const hash = await bcrypt.hash(password.parse(b.password), 12);
  if (E.OTP === "true") await verify("register" + e, b.code);
  const u = await User.create({
    email: e,
    hash,
    role,
    profile,
    files: doc ? docs : [],
    status: doc ? "Pending Verification" : "Active",
  });
  await notify(u.id, "Registration successful. " + u.status);
  login(r, u);
});
api.post("/profile", role("doctor", "patient"), upload, async (q, r) => {
  const u = await User.findById(q.u.id),
    doc = u.role === "doctor";
  check(u.status !== "Suspended");
  const next = (doc ? medical : personal).parse(q.body);
  if (doc) {
    const docs = files(q);
    if (
      docs.length ||
      Object.keys(next).some(
        (k) => !["fee", "mode"].includes(k) && next[k] !== u.profile[k],
      )
    )
      u.status = "Pending Verification";
    for (const f of docs) {
      u.files = u.files.filter((x) => x.kind !== f.kind);
      u.files.push(f);
    }
  }
  u.profile = next;
  await u.save();
  r.json(safe(u));
});
api.get("/file/:id/:fid", async (q, r) => {
  const u = await User.findById(q.params.id),
    f = u?.files.id(q.params.fid);
  check(
    f &&
      (q.u?.role === "admin" ||
        q.u?.id === u.id ||
        (f.kind === "photo" && u.status === "Verified")),
  );
  if (f.kind !== "photo")
    r.attachment(
      f.kind +
        (f.mime === "application/pdf"
          ? ".pdf"
          : f.mime === "image/png"
            ? ".png"
            : ".jpg"),
    );
  r.type(f.mime).send(f.data);
});
api.get("/doctors", async (q, r) => {
  const docs = await User.find({
    role: "doctor",
    status: { $in: demo ? ["Verified", "Demo"] : ["Verified"] },
    disabled: { $ne: true },
  }).select("-files.data");
  const busy = new Set(
    (await Visit.find({ active: true, time: { $gte: new Date() } })).map(
      (v) => v.doctor + v.time.toISOString(),
    ),
  );
  r.json(
    docs.map((u) => {
      const {
        name,
        state,
        district,
        city,
        pin,
        qualification,
        registration,
        council,
        experience,
        clinic,
        fee,
        specialty,
        mode,
      } = u.profile;
      return {
        id: u.id,
        name,
        state,
        district,
        city,
        pin,
        qualification,
        registration,
        council,
        experience,
        clinic,
        fee,
        specialty,
        mode,
        demo: u.demo,
        photo:
          u.demo != null
            ? "/" + u.demo + ".webp"
            : "/api/file/" +
              u.id +
              "/" +
              u.files.find((f) => f.kind === "photo")?.id,
        slots: u.slots
          .filter((t) => t > Date.now() && !busy.has(u.id + t.toISOString()))
          .sort((a, b) => a - b),
      };
    }),
  );
});
api.get("/accounts", role("admin"), async (q, r) =>
  r.json(
    (await User.find({ role: { $ne: "admin" } }).select("-files.data")).map(
      safe,
    ),
  ),
);
api.post("/review/:id", role("admin"), async (q, r) => {
  const u = await User.findById(q.params.id),
    { status, reference, version } = q.body;
  check(
    u?.role === "doctor" && u.demo == null && u.__v === version,
    "Reload the application",
    409,
  );
  if (status === "Verified")
    check(
      u.status === "Under Review" &&
        q.body.checked === true &&
        text.parse(reference).length >= 6,
      "Review documents and record the council match first",
      400,
    );
  u.status = z
    .enum(["Under Review", "Rejected", "Verified", "Suspended"])
    .parse(status);
  u.reviews.push({
    status,
    reference: text.parse(reference),
    admin: q.u.id,
    date: new Date(),
  });
  await u.save();
  await notify(u.id, status + " — " + reference);
  r.json({});
});
api.post("/patient/:id", role("admin"), async (q, r) => {
  await User.updateOne(
    { _id: q.params.id, role: "patient" },
    {
      $set: { disabled: z.boolean().parse(q.body.disabled) },
      $inc: { version: 1 },
    },
  );
  r.json({});
});
api.post("/site", role("admin"), async (q, r) =>
  r.json(
    await Site.findByIdAndUpdate(
      "main",
      z
        .object({
          about: text,
          contact: email,
          specialties: z.array(text).min(1),
        })
        .parse(q.body),
      { new: true },
    ),
  ),
);
const future = (t) =>
  z.coerce
    .date()
    .refine((d) => d > Date.now() && +d % 60000 === 0)
    .parse(t);
api.post("/slots", role("doctor"), async (q, r) => {
  check(q.u.status === "Verified");
  const time = future(q.body.time);
  if (q.body.remove)
    check(
      !(await Visit.exists({ doctor: q.u.id, time, active: true })),
      "Slot is booked",
      409,
    );
  await User.updateOne(
    { _id: q.u.id, status: "Verified" },
    { [q.body.remove ? "$pull" : "$addToSet"]: { slots: time } },
  );
  r.json({});
});
const tell = (v) =>
  Promise.all(
    [v.patient, v.doctor].map((id) =>
      notify(
        id,
        "Appointment " +
          v.status +
          " · " +
          v.time.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) +
          " IST",
      ),
    ),
  );
async function available(id, time) {
  const d = await User.findOne({
    _id: id,
    role: "doctor",
    status: { $in: demo ? ["Verified", "Demo"] : ["Verified"] },
    slots: time,
  });
  check(d, "Doctor or slot unavailable", 409);
  return d.profile;
}
api.post("/visits", role("patient"), async (q, r) => {
  const time = future(q.body.time),
    doctor = text.parse(q.body.doctor),
    { name, clinic, fee, mode } = await available(doctor, time);
  const choice = z.enum(["In clinic", "Online"]).parse(q.body.mode);
  check(mode === "Both" || choice === mode);
  const v = await Visit.create({
    patient: q.u.id,
    doctor,
    name,
    clinic,
    fee,
    time,
    mode: choice,
    status: "Pending",
    active: true,
  });
  await tell(v);
  r.json(v);
});
const scope = (u) => (u.role === "admin" ? {} : { [u.role]: u.id });
api.get("/visits", role(), async (q, r) => {
  const list = await Visit.find(scope(q.u)).sort({ time: -1 });
  const people = await User.find({
    _id: { $in: list.map((v) => v.patient) },
  }).select("profile.name profile.mobile");
  r.json(
    list.map((v) => ({
      ...v.toObject(),
      person: people.find((p) => p.id === v.patient)?.profile,
    })),
  );
});
const own = async (q) => {
  const v = await Visit.findOne({ _id: q.params.id, ...scope(q.u) });
  check(v);
  return v;
};
api.post("/visits/:id", role(), async (q, r) => {
  const v = await own(q),
    s = z
      .enum(["Cancelled", "Rescheduled", "Confirmed", "Completed"])
      .parse(q.body.status);
  check(v.active && v.status !== "Completed", "Appointment closed", 409);
  if (s === "Rescheduled") {
    const time = future(q.body.time);
    await available(v.doctor, time);
    check(+time !== +v.time);
    v.time = time;
    v.reminded = false;
  } else if (s === "Cancelled") v.active = false;
  else {
    check(
      q.u.role !== "patient" &&
        (await User.exists({
          _id: v.doctor,
          status: { $in: demo ? ["Verified", "Demo"] : ["Verified"] },
        })),
    );
    check(
      s === "Completed"
        ? v.status === "Confirmed" && v.time <= Date.now()
        : ["Pending", "Rescheduled"].includes(v.status),
      "Invalid transition",
      409,
    );
  }
  v.status = s;
  await v.save();
  await tell(v);
  r.json(v);
});
const razor = axios.create({
  baseURL: "https://api.razorpay.com/v1/",
  timeout: 12000,
  auth: { username: E.RAZOR_KEY, password: E.RAZOR_SECRET },
});
api.post("/order/:id", role("patient"), async (q, r) => {
  const v = await own(q);
  check(
    E.RAZOR_KEY && E.RAZOR_SECRET && v.status === "Confirmed" && !v.payment,
  );
  if (!v.order) {
    const { data } = await razor.post("orders", {
      amount: v.fee * 100,
      currency: "INR",
      receipt: v.id,
    });
    v.order = data.id;
    await v.save();
  }
  r.json({
    key: E.RAZOR_KEY,
    order_id: v.order,
    amount: v.fee * 100,
    currency: "INR",
  });
});
api.post("/paid/:id", role("patient"), async (q, r) => {
  const v = await own(q),
    id = text.parse(q.body.razorpay_payment_id);
  check(
    v.order &&
      validSignature(
        v.order + "|" + id,
        q.body.razorpay_signature,
        E.RAZOR_SECRET,
      ),
  );
  const { data: p } = await razor.get("payments/" + encodeURIComponent(id));
  await recordPayment(v, p);
  r.json({});
});
async function recordPayment(v, p) {
  check(
    p.status === "captured" &&
      p.order_id === v.order &&
      p.amount === v.fee * 100 &&
      p.currency === "INR",
    "Payment capture pending",
    409,
  );
  const result = await Visit.updateOne(
    { _id: v.id, payment: { $exists: false } },
    { $set: { payment: text.parse(p.id) }, $inc: { __v: 1 } },
  );
  if (result.modifiedCount)
    await notify(v.patient, "Payment received INR " + v.fee);
}
api.post("/refund/:id", role("admin"), async (q, r) => {
  const v = await own(q);
  check(v.payment && !v.refund && v.status === "Cancelled");
  const { data } = await razor.post(
    "payments/" + encodeURIComponent(v.payment) + "/refund",
    { amount: v.fee * 100 },
    { headers: { "X-Refund-Idempotency": v.id } },
  );
  v.refund = data.id;
  v.refundStatus = data.status;
  await v.save();
  await notify(v.patient, "Refund requested for INR " + v.fee);
  r.json({});
});
api.get("/receipt/:id", role(), async (q, r) => {
  const v = await own(q),
    pdf = new PDF();
  r.attachment("appointment.pdf");
  pdf.pipe(r);
  pdf
    .fontSize(22)
    .text("CareSetu | Appointment receipt")
    .moveDown()
    .fontSize(13)
    .text(
      [
        v.id,
        v.name,
        v.clinic,
        v.time.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) + " IST",
        v.mode,
        v.status,
        "INR " + v.fee,
        v.payment || "Payment not recorded",
        v.refundStatus || "",
      ].join("\n\n"),
    );
  pdf.end();
});
api.use((q, r) => r.sendStatus(404));
app.use(express.static("dist"));
app.get("/{*path}", (q, r) => r.sendFile(process.cwd() + "/dist/index.html"));
app.use((e, q, r, n) => {
  const duplicate = e.code === 11000 || e.name === "VersionError";
  r.status(duplicate ? 409 : e.status || 400).json({
    message: duplicate
      ? "Email or time already taken, or record changed. Refresh and retry."
      : e.issues
        ? e.issues[0].path.join(".") + " — " + e.issues[0].message
        : e.status && !e.response
          ? e.message
          : "Request failed. Check fields and file sizes.",
  });
});
export async function init() {
  await mongoose.connect(E.MONGO_URI, {
    maxPoolSize: 5,
    serverSelectionTimeoutMS: 8000,
  });
  await Promise.all([Visit.init(), User.init(), Code.init()]);
  await Site.updateOne(
    { _id: "main" },
    {
      $setOnInsert: {
        specialties,
        contact: "care@example.invalid",
        about:
          "CareSetu connects patients across India with doctors for online and in-clinic appointments.",
      },
    },
    { upsert: true },
  );
  if (
    E.ADMIN_EMAIL &&
    E.ADMIN_PASSWORD &&
    !(await User.exists({ email: E.ADMIN_EMAIL.toLowerCase() }))
  )
    await User.create({
      email: email.parse(E.ADMIN_EMAIL),
      hash: await bcrypt.hash(password.parse(E.ADMIN_PASSWORD), 12),
      role: "admin",
      profile: { name: "Administrator" },
    });
  if (!demo && (await User.exists({ demo: { $exists: true } })))
    throw Error("Use a separate database without fixtures");
  if (demo && !(await User.exists({ role: "doctor" }))) {
    const hash = await bcrypt.hash(crypto.randomUUID(), 12);
    for (const [i, name] of [
      "Dr. Aditi Rao",
      "Dr. Arjun Mehta",
      "Dr. Meera Singh",
      "Dr. Kabir Shah",
    ].entries()) {
      const city = ["Bengaluru", "Mumbai", "New Delhi", "Lucknow"][i];
      await User.create({
        demo: i,
        email: "sample" + i + "@example.invalid",
        hash,
        role: "doctor",
        status: "Demo",
        profile: {
          name,
          city,
          district: ["Bengaluru Urban", "Mumbai City", "New Delhi", "Lucknow"][
            i
          ],
          state: ["Karnataka", "Maharashtra", "Delhi", "Uttar Pradesh"][i],
          pin: ["560001", "400001", "110001", "226001"][i],
          specialty: specialties[i],
          clinic: "Sample Clinic " + (i + 1),
          fee: 400 + i * 100,
          mode: "Both",
          qualification: "MBBS, MD (demo)",
          experience: 7 + i,
          registration: "DEMO ONLY",
          council: "Fictional",
        },
        slots: Array.from(
          { length: 21 },
          (_, j) =>
            new Date(
              Math.floor(Date.now() / 86400000) * 86400000 +
                (1 + Math.floor(j / 3)) * 86400000 +
                (5 + (j % 3)) * 3600000,
            ),
        ),
      });
    }
  }
}
export async function reminders() {
  try {
    const now = Date.now();
    for (const v of await Visit.find({
      status: "Confirmed",
      reminded: { $ne: true },
      time: { $gt: new Date(now), $lte: new Date(now + 86400000) },
    })) {
      if (
        (
          await Visit.updateOne(
            {
              _id: v.id,
              reminded: { $ne: true },
              status: "Confirmed",
              time: v.time,
            },
            { reminded: true },
          )
        ).modifiedCount
      )
        await notify(
          v.patient,
          "Reminder: " +
            v.time.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) +
            " IST",
        );
    }
  } catch {
    console.warn("Reminder task failed");
  }
}
if (E.NODE_ENV !== "test" && E.CARE_FUNCTION !== "1") {
  await init();
  setInterval(reminders, 60000);
  app.listen(E.PORT || 3000, () => console.log("CareSetu running"));
}
