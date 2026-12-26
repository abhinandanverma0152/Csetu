import { configured, connect } from "../../runtime.mjs";
export default async function () {
  if (configured()) await (await connect()).reminders();
  return new Response(null, { status: 204 });
}
