const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const ts = require("typescript");
const vm = require("node:vm");

function compile(relative, globals = {}) {
  const source = fs.readFileSync(path.join(__dirname, "..", relative), "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(output, { exports, TextEncoder, ...globals });
  return exports;
}

function loadRoute(fetch) {
  const directory = compile("src/lib/tech-provider/directory.ts");
  return compile("src/app/api/tech-provider/directory/[...action]/route.ts", {
    require: (name) => name === "@/lib/tech-provider/directory" ? directory : require(name),
    fetch, FormData, URLSearchParams, AbortSignal,
    process: { env: { PEAKDATA_API_BASE_URL: "https://peakdata.example/api/v2" } },
  });
}

function request(method, action, options = {}) {
  const url = new URL("https://pml.example/api/tech-provider/directory/" + action.join("/"));
  if (options.organization !== "") url.searchParams.set("organization_id", options.organization || "org-1");
  for (const [key, value] of Object.entries(options.query || {})) url.searchParams.set(key, value);
  const headers = new Headers(options.authorization === "" ? {} : { Authorization: "Bearer test-token" });
  return [{ method, headers, nextUrl: url, signal: new AbortController().signal,
    json: async () => options.body, formData: async () => options.body }, { params: { action } }];
}

test("a tag update uses the shared label API and preserves contact names", async () => {
  const route = loadRoute(async (url, init) => {
    assert.equal(url, "https://peakdata.example/api/v1/organization/org-1/contact/label");
    assert.equal(init.method, "PATCH");
    assert.equal(init.headers.Authorization, "Bearer test-token");
    assert.equal(init.cache, "no-store");
    assert.deepEqual(JSON.parse(init.body), { contact_id: 15, label: "" });
    return Response.json({ id: 15, first_name: "Asha", label: "" });
  });
  const response = await route.PATCH(...request("PATCH", ["contacts", "15", "details"], { body: { label: "" } }));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).first_name, "Asha");
});

test("contact search builds fixed organization-scoped filters", async () => {
  const route = loadRoute(async (url) => {
    const address = new URL(url);
    assert.equal(address.pathname, "/api/v2/organization/org-2/contact");
    assert.equal(address.searchParams.get("eq__status"), "ACTIVE");
    assert.equal(address.searchParams.get("eq__is_deleted"), "false");
    assert.equal(address.searchParams.get("ilike__last_name"), "A\\_B");
    assert.equal(address.searchParams.get("eq__label"), "Member");
    assert.equal(address.searchParams.get("orderby"), "id ASC");
    return Response.json({ data: [], count: 0 });
  });
  const response = await route.GET(...request("GET", ["contacts"], { organization: "org-2", query: {
    field: "last", search: "A_B", tag: "Member", status: "ACTIVE", orderby: "ignored",
  } }));
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control"), /no-store/);
});

test("CSV import verifies the group before passing the complete file to Peakdata", async () => {
  const csv = "MSISDN,FIRST_NAME\n254700000001,Asha\n";
  const body = new FormData();
  body.append("contacts", new Blob([csv], { type: "text/csv" }), "import.csv");
  const route = loadRoute(async (url, init) => {
    const address = new URL(url);
    if (init.method === "GET") {
      assert.equal(address.pathname, "/api/v2/organization/org-1/group");
      assert.equal(address.searchParams.get("eq__groups.id"), "7");
      return Response.json({ data: [{ id: 7 }] });
    }
    assert.equal(address.pathname, "/api/v2/organization/org-1/contact/upload");
    assert.equal(init.body.get("group_id"), "7");
    assert.equal(init.body.get("service"), "WHATSAPP");
    assert.equal(await init.body.get("contacts").text(), csv);
    return new Response(null, { status: 201 });
  });
  const response = await route.POST(...request("POST", ["contacts", "import"], { query: { group_id: "7" }, body }));
  assert.equal(response.status, 201);
});

test("directory validates routes and identifiers before forwarding", async () => {
  const route = loadRoute(() => assert.fail("Unexpected request to Peakdata"));
  assert.equal((await route.GET(...request("GET", ["contacts"], { authorization: "" }))).status, 401);
  assert.equal((await route.GET(...request("GET", ["contacts"], { organization: "" }))).status, 400);
  assert.equal((await route.GET(...request("GET", ["contacts"], { query: { field: "organization_id" } }))).status, 400);
  assert.equal((await route.PATCH(...request("PATCH", ["contacts", "9999999999999999", "details"], { body: { label: "A" } }))).status, 404);
});

test("attaching existing contacts uses the group's scoped membership route", async () => {
  const route = loadRoute(async (url, init) => {
    assert.equal(url, "https://peakdata.example/api/v2/organization/org-1/groups/3/contacts");
    assert.deepEqual(JSON.parse(init.body), [{ contact_id: 5, status_id: "ACTIVE" }]);
    return new Response(null, { status: 200 });
  });
  const response = await route.POST(...request("POST", ["groups", "3", "members"], { body: { contact_ids: [5, 5] } }));
  assert.equal(response.status, 200);
});
