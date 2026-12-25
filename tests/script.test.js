import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import sample from "../src/preview.json" with { type: "json" };
const code = readFileSync(
  new URL("../google-apps-script/Code.gs", import.meta.url),
  "utf8",
);
function fixture() {
  let restricted = true,
    locked = false,
    cache,
    version = 0;
  const props = new Map([["ADMIN_EMAIL", "admin@example.org"]]),
    notes = {},
    mail = [];
  const context = vm.createContext({
    Date,
    Session: {
      getEffectiveUser: () => ({ getEmail: () => "admin@example.org" }),
    },
    MailApp: {
      getRemainingDailyQuota: () => 50,
      sendEmail: (m) => mail.push(m),
    },
    ScriptApp: {
      getService: () => ({ getUrl: () => "https://example.org/exec" }),
    },
    HtmlService: { createHtmlOutput: (s) => ({ addMetaTag: () => s }) },
    DriveApp: {
      Access: { PRIVATE: "private" },
      getFileById: () => ({
        getSharingAccess: () => (restricted ? "private" : "public"),
      }),
    },
    SpreadsheetApp: { openById: () => ss, flush: () => {} },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => props.get(k),
        setProperty: (k, v) => props.set(k, v),
      }),
    },
    CacheService: {
      getScriptCache: () => ({
        get: () => cache,
        put: (k, s) => (cache = s),
        remove: () => (cache = null),
      }),
    },
    LockService: {
      getScriptLock: () => ({
        waitLock: () => {
          assert.equal(locked, false);
          locked = true;
        },
        hasLock: () => locked,
        releaseLock: () => (locked = false),
      }),
    },
    Utilities: {
      getUuid: () => String(++version),
      newBlob: (s) => ({ getBytes: () => Buffer.from(s) }),
      formatDate: () => "2026-12-24",
    },
    ContentService: {
      MimeType: { JSON: "json" },
      createTextOutput: (s) => ({ setMimeType: () => JSON.parse(s) }),
    },
  });
  vm.runInContext(code, context);
  const headers = vm.runInContext("FIELDS", context);
  const tables = { Leads: [vm.runInContext("LEADS", context)] };
  const card = {
    ...sample.Stays[0],
    status: "PARTNER",
    whatsapp_number: "9123456789",
    owner_email: "owner@example.org",
    private_comment: "secret",
  };
  for (const [key, list] of Object.entries(headers)) {
    const columns = [...list.split(" "), "owner_email", "private_comment"];
    const rows =
      key === "Stays"
        ? [card, { ...card, id: "Hidden", status: "HIDDEN" }]
        : [sample[key][0]];
    tables[key] = [columns, ...rows.map((r) => columns.map((k) => r[k] ?? ""))];
  }
  function range(data) {
    return {
      getValues: () => data,
      getDisplayValues: () => structuredClone(data),
      getFormulas: () =>
        data.map((r) =>
          r.map((_, i) =>
            ["maps_url", "source_url"].includes(data[0][i])
              ? '=HYPERLINK("https://literal.example","Label")'
              : "",
          ),
        ),
      getRichTextValues: () => data.map((r) => r.map(() => null)),
    };
  }
  const ss = {
    getId: () => 1,
    getSheetByName: (name) => {
      const rows = tables[name];
      return {
        getDataRange: () => range(rows),
        getRangeList: (ids) => ({
          setValue: (v) =>
            ids.forEach(
              (k) => (rows[+k.slice(1) - 1][k[0] === "M" ? 12 : 11] = v),
            ),
        }),
        getLastRow: () => rows.length,
        appendRow: (row) => {
          assert.ok(locked);
          rows.push(row);
        },
        getRange: (i, j, h = 1, w = 1) => ({
          setNote: (v) => (notes[i] = v),
          getNotes: () => Array.from({ length: h }, (_, k) => [notes[i + k]]),
          getValue: () => rows[i - 1][j - 1],
          setValue: (v) => (rows[i - 1][j - 1] = v),
          createTextFinder: (id) => ({
            matchEntireCell: () => ({
              findNext: () => ({ getRow: () => 2, getNote: () => notes[2] }),
            }),
          }),
          ...range(
            rows.slice(i - 1, i + h - 1).map((r) => r.slice(j - 1, j - 1 + w)),
          ),
          getRichTextValue: () => ({
            getLinkUrl: () =>
              rows[0][j - 1] === "maps_url" ? "https://rich.example" : null,
          }),
        }),
      };
    },
  };
  const body = {
    category: "Stays",
    partner_id: card.id,
    partner_name: card.hotel_name,
    location_hub: card.location_hub,
    destination: "919123456789",
    customer_name: "=1+2",
    customer_phone: "9123456789",
    selected_places: ["Ryali"],
    arrival_time: "Standard (12 PM)",
    rooms: 1,
    guests: 2,
    check_in_date: "2027-01-14",
    check_out_date: "2027-01-17",
    flexible_dates: true,
    request_id: "test-1234567890-abcdef",
  };
  return {
    api: context,
    notes,
    mail,
    setPrivate: (v) => (restricted = v),
    tables,
    post: (extra = {}) =>
      context.doPost({
        postData: { contents: JSON.stringify({ ...body, ...extra }) },
      }),
  };
}
test("GET supports both legacy and two-photo stays", () => {
  const { api, tables } = fixture();
  const [headers, row] = tables.Stays;
  row[headers.indexOf("image_url")] = "https://example.org/legacy.jpg";
  assert.equal(
    api.doGet().Stays[0].room_image_url,
    "https://example.org/legacy.jpg",
  );
  headers.push("room_image_url", "exterior_image_url");
  row.push("https://example.org/room.jpg", "https://example.org/front.jpg");
  api.onEdit();
  const stay = api.doGet().Stays[0];
  assert.equal(stay.room_image_url, "https://example.org/room.jpg");
  assert.equal(stay.image_url, "https://example.org/legacy.jpg");
  assert.equal(stay.exterior_image_url, "https://example.org/front.jpg");
});
test("GET uses all directory columns, rich links, formula fallback and cache invalidation", () => {
  const { api } = fixture();
  const data = api.doGet();
  assert.equal(data.Stays.length, 1);
  assert.equal(data.Stays[0].maps_url, "https://rich.example");
  assert.equal(data.Stays[0].source_url, "https://literal.example");
  assert.equal(data.Stays[0].private_comment, "secret");
  assert.equal(data.Leads, undefined);
  assert.equal(data.Stays[0].owner_email, "owner@example.org");
  assert.equal(
    api.doGet({ parameter: { version: data.version } }).unchanged,
    true,
  );
  api.onEdit();
  assert.notEqual(api.doGet().version, data.version);
});
test("Clean private 20-column leads, atomic IDs, idempotent retry and formula escaping", () => {
  const { tables, post } = fixture();
  assert.equal(post().lead_id, "#GDV-001");
  assert.equal(post().lead_id, "#GDV-001");
  assert.equal(tables.Leads.length, 2);
  const row = tables.Leads[1];
  assert.equal(row.length, 20);
  assert.equal(row[2], "'=1+2");
  assert.equal(row[10], "Ryali");
  assert.match(row[18], /Q2\*R2/);
  assert.equal(row[12], "PENDING");
  assert.equal(row[11], "NEW");
  assert.equal(
    post({ request_id: "another-123456789-abc" }).lead_id,
    "#GDV-002",
  );
});
test("Public spreadsheets, stale partners and malformed booking inputs fail closed", () => {
  const { post, tables, setPrivate } = fixture();
  setPrivate(false);
  assert.ok(post().error);
  setPrivate(true);
  for (const bad of [
    { destination: "919999999998" },
    { customer_phone: "Verify on call" },
    { partner_id: "Hidden" },
    { check_in_date: "2027-02-31" },
    { check_out_date: "2027-01-14" },
    { category: "Food" },
  ])
    assert.ok(post(bad).error);
  assert.equal(tables.Leads.length, 1);
});

test("Owner link authorization and single two-hour reminder", () => {
  const { api, notes, mail, tables, post } = fixture();
  post();
  assert.equal(mail.length, 2);
  assert.match(mail[1].htmlBody, /status=NOT_AVAILABLE/);
  const q = {
    action: "ack",
    id: "GDV-001",
    status: "NOT_AVAILABLE",
    token: "bad",
  };
  api.doGet({ parameter: q });
  assert.equal(tables.Leads[1][11], "NEW");
  tables.Leads[1][1] = new Date(Date.now() - 7300000);
  api.checkUnansweredLeads();
  api.checkUnansweredLeads();
  assert.equal(mail.length, 3);
  assert.equal(tables.Leads[1][11], "REMINDED");
  q.token = JSON.parse(notes[2]).token;
  api.doGet({ parameter: q });
  assert.equal(tables.Leads[1][11], "REMINDED");
  q.confirm = "1";
  api.doGet({ parameter: q });
  api.doGet({ parameter: q });
  assert.equal(tables.Leads[1][11], "NEEDS_BACKUP");
  assert.equal(mail.length, 4);
});

test("Explicit clock times accepted, invalid hours rejected", () => {
  const { post, tables } = fixture();
  assert.ok(post({ type: "lead", check_in_time: "17:45" }).lead_id);
  assert.equal(tables.Leads[1][14], "17:45");
  assert.ok(post({ type: "lead", check_in_time: "25:60" }).error);
});

test("Verification waits for mail quota and analytics excludes paid commission", () => {
  const { api, post, tables, mail } = fixture();
  post();
  const row = tables.Leads[1];
  row[7] = "2026-12-24";
  api.MailApp.getRemainingDailyQuota = () => 0;
  api.sendCustomerVerificationChecks();
  assert.equal(row[12], "PENDING");
  api.MailApp.getRemainingDailyQuota = () => 10;
  api.sendCustomerVerificationChecks();
  api.sendCustomerVerificationChecks();
  assert.equal(row[12], "CHECK_SENT");
  assert.equal(mail.length, 3);
  assert.match(mail.at(-1).htmlBody, /Reply%20YES%20or%20NO/);
  row[18] = 120;
  api.sendDailyAnalyticsDigest();
  assert.match(mail.at(-1).htmlBody, /₹120\.00/);
  row[19] = "PAID";
  api.sendDailyAnalyticsDigest();
  assert.doesNotMatch(mail.at(-1).htmlBody, /₹120\.00/);
});

test("Queries and listing requests have independent sequences", () => {
  const { api, post, tables, mail } = fixture();
  tables.Business_Requests = [vm.runInContext("REQUESTS", api)];
  assert.equal(
    post({
      type: "QuErY",
      topic: "Trip / Route Help",
      name: "Hari",
      contact: "hi@example.org",
      message: "Route?",
    }).requestId,
    "QUERY-001",
  );
  assert.equal(
    post({
      type: "BUSINESS_REQUEST",
      owner_name: "Hari",
      owner_phone: "9123456789",
      owner_email: "hi@example.org",
      business_name: "Example",
      category: "Stays",
      address: "Main Road",
      price: "500",
      highlights: "Rooms",
      link: "https://example.org",
    }).requestId,
    "BIZ-001",
  );
  assert.equal(tables.Business_Requests[2][3], "PENDING");
  assert.equal(mail.length, 2);
});

test("Setup migrates old lead columns with backup and creates sorted views", () => {
  const { api } = fixture();
  const formulas = {};
  let backup = false;
  let data = [
    ["Timestamp", "Lead_ID", "Hub", "Business_Name", "Status"],
    [new Date(), "#GDV-001", "Ryali", "Example", "FULL"],
  ];
  const range = {
    getValues: () => structuredClone(data),
    getNotes: () => data.map(() => ["", "token"]),
    clearFormat() {
      return this;
    },
    clearNote() {
      return this;
    },
    setValues(v) {
      data = v;
    },
    setNotes(v) {
      assert.equal(v[0][0], "token");
    },
    setNumberFormat() {},
  };
  api.SpreadsheetApp.getActiveSpreadsheet = () => ({
    getId: () => 1,
    getSheetByName: (name) => ({
      getLastRow: () => (name.endsWith("_Leads") ? 0 : 1),
      getDataRange: () => range,
      getRange: () =>
        name === "Leads"
          ? range
          : {
              getValues: () => [vm.runInContext("REQUESTS", api)],
              setFormula: (v) => (formulas[name] = v),
            },
      getMaxRows: () => 1000,
      getMaxColumns: () => 26,
      clearContents() {},
      setFrozenRows() {},
      copyTo: () => ({ setName: () => (backup = true) }),
    }),
  });
  api.setupAnalyticsTabs();
  assert.ok(backup);
  assert.equal(data[0].length, 20);
  assert.equal(data[1][0], "#GDV-001");
  assert.equal(data[1][11], "NEEDS_BACKUP");
  assert.match(data[1][18], /Q2\*R2/);
  assert.match(formulas.Stays_Leads, /order by H asc/);
  assert.match(formulas.Cabs_Leads, /order by H asc/);
  assert.match(formulas.Food_Trips_Leads, /order by B desc/);
});
