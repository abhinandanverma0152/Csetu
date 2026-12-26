import { configured, connect } from "../../runtime.mjs";
import { specialties } from "../../specialties.js";

const json = (value, status = 200) =>
  Response.json(value, { status, headers: { "cache-control": "no-store" } });
let handle;
export default async function api(request, context) {
  try {
    const url = new URL(request.url);
    const path = url.pathname.replace(
      /^\/\.netlify\/functions\/api(?=\/|$)/,
      "/api",
    );
    if (!configured()) {
      if (request.method === "GET" && path === "/api/session")
        return json({
          setup: true,
          site: {
            specialties,
            about: "CareSetu appointment scheduling preview",
            contact: "",
          },
          states: {},
        });
      if (request.method === "GET" && path === "/api/doctors") return json([]);
      return json(
        { message: "Database and authentication setup required." },
        503,
      );
    }
    if (!handle) {
      const [{ default: serverless }, mod] = await Promise.all([
        import("serverless-http"),
        connect(),
      ]);
      handle = serverless(mod.default, {
        // Express body parsers skip streams whose adapter socket is marked unreadable.
        request(req) {
          req.socket.readable = true;
          delete req.body;
        },
        binary: ["image/jpeg", "image/png", "application/pdf"],
      });
    }
    const headers = Object.fromEntries(request.headers);
    const payload = Buffer.from(await request.arrayBuffer());
    delete headers["transfer-encoding"];
    headers["content-length"] = String(payload.length);
    delete headers["x-forwarded-for"];
    delete headers["forwarded"];
    const result = await handle(
      {
        path,
        httpMethod: request.method,
        headers,
        requestContext: { identity: { sourceIp: context.ip || "127.0.0.1" } },
        queryStringParameters: Object.fromEntries(url.searchParams),
        body: payload.toString("base64"),
        isBase64Encoded: true,
      },
      {},
    );
    const out = new Headers(result.headers);
    for (const [key, values] of Object.entries(
      result.multiValueHeaders || {},
    )) {
      out.delete(key);
      for (const value of values) out.append(key, value);
    }
    for (const key of ["transfer-encoding", "connection", "content-length"])
      out.delete(key);
    const empty =
      request.method === "HEAD" || [204, 205, 304].includes(result.statusCode);
    return new Response(
      empty
        ? null
        : result.isBase64Encoded
          ? Buffer.from(result.body, "base64")
          : result.body,
      { status: result.statusCode, headers: out },
    );
  } catch (error) {
    console.error("CareSetu API", error.name, error.code, context.requestId);
    return json(
      { message: "API unavailable. Check function logs and MongoDB access." },
      503,
    );
  }
}
