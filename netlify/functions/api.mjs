import serverless from "serverless-http";
import { configured, connect } from "../../runtime.mjs";
import { specialties } from "../../models.js";
import * as india from "india-states-districts";
function json(statusCode, value) {
  return {
    statusCode,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
    },
    body: JSON.stringify(value),
  };
}
let handle;
export async function handler(event, context) {
  context.callbackWaitsForEmptyEventLoop = false;
  const path = event.path.replace(
    /^\/\.netlify\/functions\/api(?=\/|$)/,
    "/api",
  );
  if (!configured()) {
    if (event.httpMethod === "GET" && path === "/api/session")
      return json(200, {
        setup: true,
        site: {
          specialties,
          about: "CareSetu appointment scheduling preview",
          contact: "",
        },
        states: Object.fromEntries(
          india.getAllStates().map((s) => [s, india.getDistrictsByState(s)]),
        ),
      });
    if (event.httpMethod === "GET" && path === "/api/doctors")
      return json(200, []);
    return json(503, {
      message: "Database and authentication setup required.",
    });
  }
  try {
    const mod = await connect();
    handle ??= serverless(mod.default, {
      binary: ["image/*", "application/pdf"],
    });
    const sourceIp =
      event.headers["x-nf-client-connection-ip"] ||
      event.requestContext?.identity?.sourceIp ||
      "127.0.0.1";
    return await handle(
      {
        ...event,
        path,
        requestContext: { ...event.requestContext, identity: { sourceIp } },
      },
      context,
    );
  } catch (e) {
    console.error("API startup or request failed", e.name);
    return json(503, {
      message:
        "API unavailable. Check MongoDB access and function configuration.",
    });
  }
}
