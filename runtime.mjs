let connection;
export function configured() {
  return !!process.env.MONGO_URI && (process.env.JWT_SECRET?.length || 0) >= 32;
}
export function connect() {
  process.env.CARE_FUNCTION = "1";
  return (connection ??= import("./server.js")
    .then(async (mod) => {
      await mod.init();
      return mod;
    })
    .catch((err) => {
      connection = undefined;
      throw err;
    }));
}
