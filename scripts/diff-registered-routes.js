const oldApp = require("../src/app.js.pre-split-attempt-2");
const newApp = require("../src/app.js");

function listRoutes(app) {
  const routes = [];
  if (!app._router || !app._router.stack) return routes;
  app._router.stack.forEach((layer) => {
    if (layer.route) {
      const methods = Object.keys(layer.route.methods).join(",").toUpperCase();
      routes.push(`${methods} ${layer.route.path}`);
    } else if (layer.name === "router" && layer.handle.stack) {
      layer.handle.stack.forEach((sub) => {
        if (sub.route) {
          const methods = Object.keys(sub.route.methods).join(",").toUpperCase();
          routes.push(`${methods} ${sub.route.path}`);
        }
      });
    }
  });
  return routes.sort();
}

const oldRoutes = new Set(listRoutes(oldApp));
const newRoutes = new Set(listRoutes(newApp));

const missing = [...oldRoutes].filter((r) => !newRoutes.has(r));
const added = [...newRoutes].filter((r) => !oldRoutes.has(r));

console.log(`Old app: ${oldRoutes.size} routes`);
console.log(`New app: ${newRoutes.size} routes`);
console.log(`\nMISSING (in old, not in new) — ${missing.length}:`);
missing.forEach((r) => console.log("  " + r));
console.log(`\nADDED (in new, not in old) — ${added.length}:`);
added.forEach((r) => console.log("  " + r));
