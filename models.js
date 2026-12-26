import mongoose from "mongoose";
const { Schema, model } = mongoose;
const account = new Schema(
  {
    email: { type: String, unique: true },
    hash: String,
    role: String,
    profile: Object,
    status: String,
    disabled: Boolean,
    version: { type: Number, default: 0 },
    demo: Number,
    notes: [String],
    reviews: [Object],
    files: [{ kind: String, mime: String, data: Buffer }],
    slots: [Date],
  },
  { timestamps: true, optimisticConcurrency: true },
);
export const User = model("User", account);
const booking = new Schema(
  {
    doctor: String,
    patient: String,
    name: String,
    clinic: String,
    fee: Number,
    time: Date,
    mode: String,
    status: String,
    active: Boolean,
    order: String,
    payment: String,
    refund: String,
    refundStatus: String,
    reminded: Boolean,
  },
  { timestamps: true, optimisticConcurrency: true },
);
booking.index(
  { doctor: 1, time: 1 },
  { unique: true, partialFilterExpression: { active: true } },
);
export const Visit = model("Visit", booking);
export const Code = model(
  "Code",
  new Schema({
    key: { type: String, unique: true },
    digest: String,
    expires: { type: Date, expires: 0 },
  }),
);
export const Site = model("Site", {
  _id: String,
  specialties: [String],
  about: String,
  contact: String,
});
export const specialties =
  "General Physician,Cardiologist,Dermatologist,Gynecologist,Pediatrician,Neurologist,Orthopedic,Dentist,Ophthalmologist,Gastroenterologist,Psychiatrist,ENT Specialist".split(
    ",",
  );
