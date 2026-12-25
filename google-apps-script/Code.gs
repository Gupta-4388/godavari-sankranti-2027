const FIELDS = {
  Places:
    "id location_hub place_name_en place_name_te category timings famous_for nearby_spots maps_url source_url status image_url",
  Stays:
    "id location_hub hotel_name tier rating reviews_count indicative_price_inr facilities address phone whatsapp_number maps_url source_url status partner_perk image_url",
  Agencies:
    "id location_hub agency_name rating reviews_count vehicles_and_services operating_hours base_address phone whatsapp_number maps_url source_url status partner_perk service_tier image_url",
  Food_Highlights:
    "id location_hub restaurant_name sub_category rating reviews_count cost_for_two_inr famous_for timings address phone maps_url source_url status image_url",
};
const LEADS =
  "lead_id timestamp customer_name customer_phone location_hub category partner_name check_in_date check_out_date flexible_dates selected_places owner_status customer_confirmed notes check_in_time owner_email booking_amount commission_pct commission_due payout_status".split(
    " ",
  );
const REQUESTS =
  "request_id timestamp type approval_status owner_name owner_phone owner_email business_name category address price highlights link topic name contact message".split(
    " ",
  );
const CACHE_KEY = "guide.public.v6",
  ZONE = "Asia/Kolkata";
const STAY_PHOTOS = ["room_image_url", "exterior_image_url"];
function admin_() {
  const addr =
    PropertiesService.getScriptProperties().getProperty("ADMIN_EMAIL");
  if (!email_(addr)) throw Error("Set ADMIN_EMAIL in Script Properties");
  return addr.trim();
}
function email_(v) {
  return /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(v || "");
}
function locked_(work) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    return work();
  } finally {
    try {
      SpreadsheetApp.flush();
    } finally {
      lock.releaseLock();
    }
  }
}
function commission_(n) {
  return (
    "=IF(AND(ISNUMBER(Q" +
    n +
    "),ISNUMBER(R" +
    n +
    ")), Q" +
    n +
    "*R" +
    n +
    '/100, "")'
  );
}
function meta_(s) {
  try {
    return JSON.parse(s) || {};
  } catch {
    return {};
  }
}
function setupGuide() {
  setupAnalyticsTabs();
}
function setupAnalyticsTabs() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!private_(ss)) throw Error("Set sharing to Restricted.");
  admin_();
  locked_(() => {
    PropertiesService.getScriptProperties().setProperty("SHEET_ID", ss.getId());
    const get = (name) => ss.getSheetByName(name) || ss.insertSheet(name);
    const sheet = get("Leads"),
      requests = get("Business_Requests");
    if (!requests.getLastRow()) requests.appendRow(REQUESTS);
    if (
      requests.getRange(1, 1, 1, REQUESTS.length).getValues()[0].join() !==
      REQUESTS.join()
    )
      throw Error(
        "Back up and rename the previous Business_Requests sheet first.",
      );
    if (!sheet.getLastRow()) sheet.appendRow(LEADS);
    const range = sheet.getDataRange(),
      data = range.getValues(),
      original = data.shift(),
      headers = original.map((k) => String(k).trim().toLowerCase());
    if (original.slice(0, LEADS.length).join() !== LEADS.join()) {
      if (!headers.includes("lead_id") || !headers.includes("timestamp"))
        throw Error(
          "Leads needs lead_id and timestamp headers. Review the existing tab first.",
        );
      const oldNotes = range.getNotes().slice(1);
      sheet.copyTo(ss).setName("Leads_backup_" + Date.now());
      const aliases = {
        location_hub: "hub",
        partner_name: "business_name",
        check_in_date: "check_in",
        check_out_date: "check_out",
        owner_status: "status",
      };
      const rows = data.map((r, i) => {
        const old = Object.fromEntries(headers.map((h, k) => [h, r[k]])),
          m = meta_(oldNotes[i][headers.indexOf("lead_id")]);
        const out = LEADS.map((h) => old[h] ?? old[aliases[h]] ?? "");
        if (!out[0]) return out;
        out[10] = out[10] || m.places || "";
        out[11] =
          { FULL: "NEEDS_BACKUP", REPLIED: "REPLIED" }[out[11]] ||
          out[11] ||
          "NEW";
        out[12] = out[12] || "PENDING";
        out[13] = [
          old.notes,
          m.notes,
          old.guests_or_vehicle,
          old.nights_or_days && "Nights/days: " + old.nights_or_days,
        ]
          .filter(Boolean)
          .join(" · ");
        out[18] = commission_(i + 2);
        return out.map((v, j) =>
          j !== 18 && typeof v === "string" && v.startsWith("=") ? "'" + v : v,
        );
      });
      if (sheet.getMaxColumns() < 20)
        sheet.insertColumnsAfter(
          sheet.getMaxColumns(),
          20 - sheet.getMaxColumns(),
        );
      sheet
        .getRange(1, 1, rows.length + 1, 20)
        .clearFormat()
        .clearNote()
        .setValues([LEADS, ...rows]);
      if (rows.length)
        sheet
          .getRange(2, 1, rows.length, 1)
          .setNotes(oldNotes.map((r) => [r[headers.indexOf("lead_id")]]));
    }
    sheet.setFrozenRows(1);
    for (const [col, fmt] of [
      ["B", "yyyy-mm-dd hh:mm:ss"],
      ["D", "@"],
      ["H", "yyyy-mm-dd"],
      ["I", "yyyy-mm-dd"],
      ["O", "@"],
      ["S", "₹#,##0.00"],
    ])
      sheet.getRange(col + "2:" + col).setNumberFormat(fmt);
    for (const [name, pattern, order] of [
      ["Stays_Leads", "stays?", "H asc"],
      ["Cabs_Leads", "cabs?", "H asc"],
      ["Food_Trips_Leads", "food|trips?", "B desc"],
    ]) {
      const view = get(name);
      if (
        view.getLastRow() &&
        !/^=QUERY\(/i.test(view.getRange("A1").getFormula())
      )
        view.copyTo(ss).setName(name + "_backup_" + Date.now());
      view.clearContents();
      if (view.getMaxRows() < sheet.getMaxRows())
        view.insertRowsAfter(
          view.getMaxRows(),
          sheet.getMaxRows() - view.getMaxRows(),
        );
      view
        .getRange("A1")
        .setFormula(
          "=QUERY(Leads!A:T,\"select * where lower(F) matches '" +
            pattern +
            "' order by " +
            order +
            '",1)',
        );
      view.setFrozenRows(1);
    }
    onEdit();
  });
}
function setupDirectory() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!private_(ss)) throw Error("Set sharing to Restricted.");
  seedGuide_(ss);
  ensureStayPhotos_(ss.getSheetByName("Stays"));
  updateGuideRows_(ss);
  onEdit();
}

function ensureStayPhotos_(sheet) {
  const width = sheet.getLastColumn();
  const headers = sheet
    .getRange(1, 1, 1, width)
    .getDisplayValues()[0]
    .map((s) => s.trim());
  const missing = STAY_PHOTOS.filter((k) => !headers.includes(k));
  if (!missing.length) return;
  const max = sheet.getMaxColumns();
  if (width + missing.length > max)
    sheet.insertColumnsAfter(max, width + missing.length - max);
  sheet.getRange(1, width + 1, 1, missing.length).setValues([missing]);
}
function private_(ss) {
  return (
    DriveApp.getFileById(ss.getId()).getSharingAccess() ===
    DriveApp.Access.PRIVATE
  );
}
function book_() {
  return SpreadsheetApp.openById(
    PropertiesService.getScriptProperties().getProperty("SHEET_ID"),
  );
}
function checkHeaders_(sheet) {
  if (
    !sheet ||
    sheet.getRange(1, 1, 1, LEADS.length).getDisplayValues()[0].join("|") !==
      LEADS.join("|")
  )
    throw Error("Check Leads headers");
}
function onEdit(e) {
  if (
    !e ||
    !e.range ||
    Object.prototype.hasOwnProperty.call(FIELDS, e.range.getSheet().getName())
  )
    CacheService.getScriptCache().remove(CACHE_KEY);
}
function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(
    ContentService.MimeType.JSON,
  );
}
function readTab_(ss, key, internal = false) {
  const sheet = ss.getSheetByName(key);
  if (!sheet) throw Error("Missing " + key);
  const range = sheet.getDataRange();
  const values = range.getDisplayValues();
  const headers = values.shift().map((x) => x.trim());
  const fields = headers.filter(Boolean);
  const links = range.getRichTextValues();
  const formulas = range.getFormulas();
  const ids = new Set();
  const rows = [];
  values.forEach((cells, i) => {
    const status = String(cells[headers.indexOf("status")] || "LISTED")
      .trim()
      .toUpperCase();
    if (status === "HIDDEN") return;
    const row = {};
    fields.forEach((k) => {
      const j = headers.indexOf(k);
      if (j < 0) return;
      let value = cells[j].trim();
      if (/_url$/.test(k) || /^=\s*HYPERLINK/i.test(formulas[i + 1][j])) {
        const formula = formulas[i + 1][j];
        let url = links[i + 1][j] && links[i + 1][j].getLinkUrl();
        if (/^=\s*HYPERLINK\s*\(/i.test(formula)) {
          const rich = sheet.getRange(i + 2, j + 1).getRichTextValue();
          url = (rich && rich.getLinkUrl()) || url;
          const literal = formula.match(
            /^=\s*HYPERLINK\s*\(\s*"((?:""|[^"])*)"/i,
          );
          if (!url && literal) url = literal[1].replace(/""/g, '"');
        }
        value = url || value;
      }
      row[k] = value;
    });
    if (key === "Stays") {
      row.exterior_image_url =
        row.exterior_image_url ||
        (row.room_image_url && row.image_url !== row.room_image_url
          ? row.image_url
          : "") ||
        "";
      row.room_image_url =
        row.room_image_url ||
        (row.image_url !== row.exterior_image_url ? row.image_url : "") ||
        "";
      row.image_url =
        row.image_url || row.room_image_url || row.exterior_image_url;
    }
    row.status = status;
    if (!row.id && !row.location_hub) return;
    if (row.id && ids.has(row.id)) throw Error("Duplicate " + key + " id");
    ids.add(row.id);
    rows.push(row);
  });
  return rows;
}
function directory_(ss) {
  const payload = { version: Utilities.getUuid() };
  Object.keys(FIELDS).forEach((k) => (payload[k] = readTab_(ss, k)));
  const body = JSON.stringify(payload);
  if (Utilities.newBlob(body).getBytes().length < 99000)
    CacheService.getScriptCache().put(CACHE_KEY, body, 120);
  return payload;
}
function doGet(e) {
  if (e?.parameter?.action === "ack") return ack_(e.parameter);
  try {
    const cache = CacheService.getScriptCache();
    const fresh = e?.parameter?.fresh === "1";
    let hit = fresh ? null : cache.get(CACHE_KEY);
    if (!hit) {
      const lock = LockService.getScriptLock();
      lock.waitLock(15000);
      try {
        hit =
          (!fresh && cache.get(CACHE_KEY)) ||
          JSON.stringify(directory_(book_()));
      } finally {
        lock.releaseLock();
      }
    }
    const data = JSON.parse(hit);
    return json_(
      !fresh && e && e.parameter && e.parameter.version === data.version
        ? { unchanged: true }
        : data,
    );
  } catch (err) {
    return json_({
      error: "Directory unavailable. Check setup and sheet headers.",
    });
  }
}
function indianWhatsApp_(value) {
  const digits = String(value || "").replace(/[+\s-]/g, "");
  return /^(?:91)?[1-9]\d{9}$/.test(digits)
    ? digits.length === 10 ? "91" + digits : digits
    : "";
}
function number_(v) {
  const n = String(v || "").trim();
  return /^[1-9]\d{9,11}$/.test(n) && !/^(\d)\1+$/.test(n)
    ? n.length === 10
      ? "91" + n
      : n
    : "";
}
function safe_(value) {
  const str = String(value || "")
    .replace(/[\x00-\x1f]/g, " ")
    .trim();
  return /^[=+@-]/.test(str) ? "'" + str : str;
}
function validDate_(v) {
  return (
    typeof v === "string" &&
    /^20\d\d-\d\d-\d\d$/.test(v) &&
    !isNaN(Date.parse(v)) &&
    new Date(v).toISOString().slice(0, 10) === v
  );
}
function escape_(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
function chat_(n, msg, label) {
  return (
    '<a href="https://wa.me/' +
    number_(n) +
    "?text=" +
    encodeURIComponent(msg) +
    '">' +
    label +
    "</a>"
  );
}
function sendMail_(to, subject, htmlBody) {
  try {
    if (!email_(to) || !(MailApp.getRemainingDailyQuota() > 0)) return false;
    MailApp.sendEmail({
      to,
      subject,
      htmlBody,
      body: htmlBody.replace(/<[^>]+>/g, " "),
    });
    return true;
  } catch (err) {
    console.error("Delivery failed: " + subject);
    return false;
  }
}
function button_(url, label, color) {
  return (
    '<a target="_top" style="display:block;padding:17px;margin:14px 0;border-radius:12px;text-align:center;font:bold 18px sans-serif;color:white;text-decoration:none;background:' +
    color +
    '" href="' +
    escape_(url) +
    '">' +
    escape_(label) +
    "</a>"
  );
}
function page_(title, body = "") {
  return HtmlService.createHtmlOutput(
    '<main style="max-width:460px;margin:8vh auto;padding:18px;font:18px/1.6 sans-serif;color:#173e35"><b>Godavari Sankranti 2027 Guide</b><h2>' +
      escape_(title) +
      "</h2>" +
      body +
      "</main>",
  ).addMetaTag("viewport", "width=device-width,initial-scale=1");
}
function ackUrl_(id, status, token) {
  return (
    ScriptApp.getService().getUrl() +
    "?action=ack&id=" +
    id.replace(/^#/, "") +
    "&status=" +
    status +
    "&token=" +
    encodeURIComponent(token)
  );
}
function details_(headers, row) {
  return headers
    .map(
      (k, i) =>
        "<div><strong>" + k + "</strong> " + escape_(row[i] ?? "") + "</div>",
    )
    .join("");
}
function notify_(r, wa, token) {
  const id = r[0],
    msg = "Namaskaram! Following up on " + id + " with " + r[6] + ".";
  sendMail_(
    admin_(),
    "New inquiry " + id,
    details_(
      LEADS,
      r.map((v, i) => (i === 18 ? "" : v)),
    ) +
      chat_(r[3], msg, "WhatsApp traveler") +
      " · " +
      (wa ? chat_(wa, msg, "WhatsApp owner") : "Owner WhatsApp unavailable"),
  );
  if (!r[15]) return;
  const lines = [
    id + " · " + r[5] + " · " + r[6],
    r[2] + " · " + r[4],
    r[7] + (r[8] ? " – " + r[8] : "") + " · " + r[14],
    r[13] || r[10] || "Please confirm details",
    "Call or send a Telugu voice note · కాల్ చేయండి లేదా తెలుగులో వాయిస్ మెసేజ్ పంపండి.",
  ];
  sendMail_(
    r[15],
    "Godavari Guide · " + id,
    button_(
      "tel:+" + number_(r[3]),
      "📞 Call Customer / కస్టమర్‌కు కాల్ చేయండి: " + r[3],
      "#174a72",
    ) +
      lines.map(escape_).join("<br>") +
      button_(
        ackUrl_(id, "CONFIRMED", token),
        "✅ Booking Done / బుకింగ్ ఓకే",
        "#136a42",
      ) +
      button_(
        ackUrl_(id, "NOT_AVAILABLE", token),
        "❌ Not Available / ఖాళీ లేదు",
        "#aa3026",
      ),
  );
}
function ack_(q) {
  const invalid = () => page_("Invalid link / లింక్ చెల్లదు");
  if (
    !/^#?GDV-\d{3,}$/.test(q.id) ||
    !["CONFIRMED", "NOT_AVAILABLE"].includes(q.status) ||
    !q.token
  )
    return invalid();
  try {
    return locked_(() => {
      const ss = book_();
      if (!private_(ss)) return invalid();
      const sh = ss.getSheetByName("Leads");
      checkHeaders_(sh);
      const data = sh.getDataRange().getValues(),
        id = "#" + q.id.replace(/^#/, ""),
        i = data.findIndex(
          (r) => String(r[0]).replace(/^#/, "") === id.slice(1),
        );
      if (i < 1) return invalid();
      const r = data[i],
        meta = meta_(sh.getRange(i + 1, 1).getNotes()[0][0]);
      if (meta.token !== q.token) return invalid();
      const backup = q.status === "NOT_AVAILABLE",
        status = backup ? "NEEDS_BACKUP" : "CONFIRMED";
      if (["NEEDS_BACKUP", "CONFIRMED"].includes(r[11]))
        return page_(id + " · Already recorded / ఇప్పటికే నమోదు అయింది");
      if (q.confirm !== "1")
        return page_(
          id +
            " · " +
            (backup
              ? "Need backup? / మరో ఏర్పాటు కావాలా?"
              : "Booking done? / బుకింగ్ అయిందా?"),
          button_(
            ackUrl_(id, q.status, q.token) + "&confirm=1",
            "అవును, నిర్ధారించండి / Yes, Confirm",
            "#136a42",
          ) +
            "<button style=\"width:100%;padding:18px;background:#f5eada;border:0;border-radius:12px;font-size:18px\" onclick=\"document.querySelector('main').textContent='No change / మార్పు లేదు';window.close()\">పొరపాటున నొక్కాను — వెనక్కి వెళ్ళు / Tapped by mistake — Undo</button>",
        );
      sh.getRange(i + 1, 12).setValue(status);
      SpreadsheetApp.flush();
      if (backup)
        sendMail_(
          admin_(),
          "Backup needed · " + id,
          escape_(r[6] + " · " + r[4]) +
            "<br>" +
            chat_(
              r[3],
              "Namaskaram " +
                r[2] +
                "! For " +
                id +
                ", may I help you find nearby alternatives in " +
                r[4] +
                "?",
              "Offer nearby options",
            ),
        );
      return page_(
        id +
          " · " +
          (backup
            ? "Backup requested / ప్రత్యామ్నాయం కోసం అభ్యర్థన పంపబడింది"
            : "Booking confirmed / బుకింగ్ నమోదైంది"),
      );
    });
  } catch {
    return invalid();
  }
}
function dateKey_(v) {
  return v instanceof Date
    ? Utilities.formatDate(v, ZONE, "yyyy-MM-dd")
    : String(v || "").slice(0, 10);
}
function category_(v) {
  return {
    stay: "Stays",
    stays: "Stays",
    cab: "Cabs",
    cabs: "Cabs",
    food: "Food",
    trip: "Food",
    trips: "Food",
  }[String(v).toLowerCase()];
}
function batch_(run) {
  return locked_(() => {
    const ss = book_();
    if (!private_(ss)) throw Error("Restricted workbook required");
    const sh = ss.getSheetByName("Leads");
    checkHeaders_(sh);
    return run(
      sh,
      sh
        .getDataRange()
        .getValues()
        .slice(1)
        .map((r, i) => ({ r, n: i + 2 }))
        .filter((x) => x.r[0]),
    );
  });
}
function followups_(verify) {
  batch_((sh, rows) => {
    const now = new Date(),
      today = dateKey_(now),
      yesterday = dateKey_(new Date(+now - 86400000));
    const due = rows.filter(({ r }) =>
      verify
        ? r[12] === "PENDING" &&
          (dateKey_(r[7]) === today ||
            (dateKey_(r[7]) === yesterday && /^(cabs?|food)$/i.test(r[5])))
        : r[11] === "NEW" && r[1] && now - new Date(r[1]) > 7200000,
    );
    if (!due.length) return;
    const body = due
      .map(
        ({ r }) =>
          "<p>" +
          escape_(r[0] + " · " + r[2] + " · " + r[6]) +
          " " +
          chat_(
            r[3],
            verify
              ? "Namaskaram " +
                  r[2] +
                  "! Quick check on your " +
                  r[0] +
                  " booking with " +
                  r[6] +
                  " — did it go smoothly? Reply YES or NO"
              : "Namaskaram " +
                  r[2] +
                  "! Did " +
                  r[6] +
                  " reply about " +
                  r[0] +
                  "? Can we help?",
            "WhatsApp traveler",
          ) +
          "</p>",
      )
      .join("");
    if (
      sendMail_(
        admin_(),
        verify
          ? "Customer verification · " + today
          : "Unanswered inquiries · " + due.length,
        body,
      )
    )
      sh.getRangeList(due.map((x) => (verify ? "M" : "L") + x.n)).setValue(
        verify ? "CHECK_SENT" : "REMINDED",
      );
  });
}
function checkUnansweredLeads() {
  followups_(false);
}
function sendCustomerVerificationChecks() {
  followups_(true);
}
function sendDailyAnalyticsDigest() {
  batch_((sh, rows) => {
    const day = dateKey_(new Date());
    function report(label, list) {
      let html =
        "<h3>" +
        label +
        "</h3><table cellpadding='5'><tr><th>Category</th><th>Confirmed</th><th>Pending</th><th>Needs backup</th><th>Commission due</th></tr>";
      for (const name of ["Stays", "Cabs", "Food", "Total"]) {
        const group = list.filter(
          ({ r }) => name === "Total" || category_(r[5]) === name,
        );
        const count = (status) =>
            group.filter(({ r }) => r[11] === status).length,
          c = count("CONFIRMED"),
          b = count("NEEDS_BACKUP");
        const sum = group.reduce(
          (s, { r }) => s + (/^paid$/i.test(r[19]) ? 0 : Number(r[18]) || 0),
          0,
        );
        html +=
          "<tr><td>" +
          name +
          "</td><td>" +
          c +
          "</td><td>" +
          (group.length - c - b) +
          "</td><td>" +
          b +
          "</td><td>₹" +
          sum.toFixed(2) +
          "</td></tr>";
      }
      return html + "</table>";
    }
    sendMail_(
      admin_(),
      "Godavari Guide · " + day,
      report(
        "Today · " + day,
        rows.filter(({ r }) => dateKey_(r[1]) === day),
      ) + report("All time", rows),
    );
  });
}

function nextId_(sheet, prefix, key, request) {
  const props = PropertiesService.getScriptProperties(),
    n = sheet.getLastRow();
  let last = Number(props.getProperty(key) || 0);
  if (n > 1) {
    const col = sheet.getRange(2, 1, n - 1, 1),
      ids = col.getDisplayValues(),
      notes = col.getNotes();
    for (let i = 0; i < ids.length; i++) {
      const id = String(ids[i][0]).replace(/^#/, "");
      if (!id.startsWith(prefix + "-")) continue;
      if (request && meta_(notes[i][0]).request === request)
        return { id, retry: true };
      last = Math.max(last, Number(id.split("-")[1]) || 0);
    }
  }
  return {
    id: prefix + "-" + String(last + 1).padStart(3, "0"),
    seq: last + 1,
  };
}
function request_(ss, p) {
  const biz = p.type === "business_request";
  const keys = biz ? REQUESTS.slice(4, 13) : REQUESTS.slice(13);
  if (
    keys.some(
      (k) =>
        typeof p[k] !== "string" ||
        !p[k].trim() ||
        p[k].length > (k === "message" ? 900 : 260),
    )
  )
    throw Error();
  if (
    biz
      ? !/^\d{10}$/.test(p.owner_phone) ||
        !email_(p.owner_email) ||
        !/^https?:\/\//i.test(p.link)
      : !email_(p.contact) && !/^\d{10}$/.test(p.contact)
  )
    throw Error();
  const sh = ss.getSheetByName("Business_Requests");
  if (
    !sh ||
    sh.getRange(1, 1, 1, REQUESTS.length).getValues()[0].join() !==
      REQUESTS.join()
  )
    throw Error();
  const key = biz ? "LAST_BIZ" : "LAST_QUERY",
    next = nextId_(sh, biz ? "BIZ" : "QUERY", key);
  const row = [
    next.id,
    new Date(),
    p.type.toUpperCase(),
    "PENDING",
    ...REQUESTS.slice(4).map((k) => (keys.includes(k) ? safe_(p[k]) : "")),
  ];
  sh.appendRow(row);
  SpreadsheetApp.flush();
  PropertiesService.getScriptProperties().setProperty(key, String(next.seq));
  sendMail_(admin_(), "Godavari Guide · " + next.id, details_(REQUESTS, row));
  return json_({ ok: true, requestId: next.id });
}
function doPost(e) {
  try {
    if (!e.postData || e.postData.contents.length > 12000) throw Error();
    const p = JSON.parse(e.postData.contents),
      type = String(p.type || "lead")
        .trim()
        .toLowerCase();
    if (p.website || !["lead", "query", "business_request"].includes(type))
      throw Error();
    return locked_(() => {
      const ss = book_();
      if (!private_(ss)) throw Error();
      admin_();
      if (type !== "lead") return request_(ss, { ...p, type });
      const cat = category_(p.category),
        stay = cat === "Stays",
        cab = cat === "Cabs",
        time = p.check_in_time || p.arrival_time || "Flexible";
      if (
        !cat ||
        !safe_(p.customer_name) ||
        typeof p.customer_name !== "string" ||
        p.customer_name.length > 60 ||
        !/^\d{10}$/.test(p.customer_phone) ||
        !number_(p.customer_phone) ||
        !validDate_(p.check_in_date) ||
        p.check_in_date < dateKey_(new Date()) ||
        (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time) &&
          ![
            "Standard (12 PM)",
            "Early Morning (6–10 AM)",
            "Evening (4–8 PM)",
            "Late Night",
            "Flexible",
          ].includes(time))
      )
        throw Error();
      const positive = (v, max) => /^[1-9]\d*$/.test(v) && +v <= max;
      if (
        stay &&
        (!validDate_(p.check_out_date) ||
          p.check_out_date <= p.check_in_date ||
          !positive(p.rooms, 100) ||
          !positive(p.guests, 100) ||
          +p.rooms > +p.guests)
      )
        throw Error();
      if (
        cab &&
        (!positive(p.days, 365) ||
          !positive(p.guests, 100) ||
          !safe_(p.pickup) ||
          !safe_(p.route) ||
          !["Sedan", "Innova / SUV", "Bike / Scooty"].includes(p.vehicle))
      )
        throw Error();
      const tab = stay
        ? "Stays"
        : cab
          ? "Agencies"
          : /^trip/i.test(p.category)
            ? "Places"
            : "Food_Highlights";
      const partner = readTab_(ss, tab, true).find(
        (r) =>
          (!p.partner_id || r.id === p.partner_id) &&
          r.location_hub === p.location_hub &&
          (r.hotel_name ||
            r.agency_name ||
            r.restaurant_name ||
            r.place_name_en) === p.partner_name,
      );
      if (!partner) throw Error();
      const wa = (stay || cab) ? indianWhatsApp_(partner.whatsapp_number) : number_(partner.whatsapp_number);
      if (((stay || cab) && !wa) || (p.destination && p.destination !== wa))
        throw Error();
      const sheet = ss.getSheetByName("Leads");
      checkHeaders_(sheet);
      const request = p.request_id || Utilities.getUuid();
      if (p.request_id && !/^[a-z0-9-]{20,64}$/i.test(request)) throw Error();
      const next = nextId_(sheet, "GDV", "LAST_ID", request),
        id = "#" + next.id;
      const response = () => json_({ ok: true, leadId: next.id, lead_id: id });
      if (next.retry) return response();
      const places = Array.isArray(p.selected_places)
        ? p.selected_places.join(" → ")
        : p.selected_places;
      const notes = [
        stay
          ? p.rooms + " rooms · " + p.guests + " guests"
          : cab
            ? p.pickup +
              " → " +
              p.route +
              " · " +
              p.vehicle +
              " · " +
              p.days +
              " days · " +
              p.guests +
              " guests"
            : "",
        p.notes,
      ]
        .filter(Boolean)
        .join(" · ");
      const n = sheet.getLastRow() + 1,
        token = Utilities.getUuid();
      const row = [
        id,
        new Date(),
        safe_(p.customer_name),
        String(p.customer_phone),
        safe_(p.location_hub),
        /^trip/i.test(p.category) ? "Trip" : cat,
        safe_(p.partner_name),
        p.check_in_date,
        stay ? p.check_out_date : "",
        /^(true|yes|1)$/i.test(p.flexible_dates),
        safe_(places),
        "NEW",
        "PENDING",
        safe_(notes),
        time,
        email_(partner.owner_email) ? partner.owner_email : "",
        "",
        "",
        commission_(n),
        "PENDING",
      ];
      sheet.appendRow(row);
      sheet.getRange(n, 1).setNote(JSON.stringify({ request, token }));
      SpreadsheetApp.flush();
      PropertiesService.getScriptProperties().setProperty(
        "LAST_ID",
        String(next.seq),
      );
      try {
        notify_(row, wa, token);
      } catch (err) {
        console.error("Check alerts for " + id);
      }
      return response();
    });
  } catch (err) {
    return json_({
      error: "Check the submission details and website setup before retrying.",
    });
  }
}

const FOOD = [
  {
    id: "F13",
    location_hub: "Dwarapudi / Bikkavolu",
    restaurant_name: "Aahaa Restaurant",
    address: "Canal Road, beside Satyagowri Theatre, Anaparthi",
    guide_rating: "4.0",
    rating: "4.0",
    timings: "11 AM–10:30 PM",
    phone: "8985298666",
    nearby_town: "Anaparthi",
    status: "LISTED",
    sub_category: "Restaurant",
    maps_url:
      "https://www.google.com/maps/search/?api=1&query=Aahaa%20Restaurant%2C%20Canal%20Road%2C%20beside%20Satyagowri%20Theatre%2C%20Anaparthi%2C%20Andhra%20Pradesh",
  },
  {
    id: "F14",
    location_hub: "Dwarapudi / Bikkavolu",
    restaurant_name: "Mayuri Family Restaurant",
    address: "Canal Road, near Hero Showroom, Anaparthi",
    guide_rating: "4.4",
    rating: "4.4",
    timings: "11 AM–11 PM",
    phone: "9347486965",
    nearby_town: "Anaparthi",
    status: "LISTED",
    sub_category: "Restaurant",
    maps_url:
      "https://www.google.com/maps/search/?api=1&query=Mayuri%20Family%20Restaurant%2C%20Canal%20Road%2C%20near%20Hero%20Showroom%2C%20Anaparthi%2C%20Andhra%20Pradesh",
  },
  {
    id: "F15",
    location_hub: "Dwarapudi / Bikkavolu",
    restaurant_name: "Harsha Family Restaurant",
    address: "Railway Station Road, near Devi Chowk, Anaparthi",
    guide_rating: "3.6",
    rating: "3.6",
    timings: "9 AM–9 PM (Tue closed)",
    phone: "9494123888",
    nearby_town: "Anaparthi",
    status: "LISTED",
    sub_category: "Restaurant",
    maps_url:
      "https://www.google.com/maps/search/?api=1&query=Harsha%20Family%20Restaurant%2C%20Railway%20Station%20Road%2C%20near%20Devi%20Chowk%2C%20Anaparthi%2C%20Andhra%20Pradesh",
  },
  {
    id: "F16",
    location_hub: "Dwarapudi / Bikkavolu",
    restaurant_name: "Star Family Restaurant",
    address: "Alamuru–Kotipally Road, Mandapeta",
    guide_rating: "4.0",
    rating: "4.0",
    timings: "11 AM–10 PM",
    phone: "9143375555",
    nearby_town: "Mandapeta",
    status: "LISTED",
    sub_category: "Restaurant",
    maps_url:
      "https://www.google.com/maps/search/?api=1&query=Star%20Family%20Restaurant%2C%20Alamuru%E2%80%93Kotipally%20Road%2C%20Mandapeta%2C%20Andhra%20Pradesh",
  },
  {
    id: "F17",
    location_hub: "Dwarapudi / Bikkavolu",
    restaurant_name: "Crispy Foods",
    address: "Main Road, Mandapeta",
    guide_rating: "4.1",
    rating: "4.1",
    timings: "10:20 AM–10:30 PM",
    phone: "7032206399",
    nearby_town: "Mandapeta",
    status: "LISTED",
    sub_category: "Restaurant",
    maps_url:
      "https://www.google.com/maps/search/?api=1&query=Crispy%20Foods%2C%20Main%20Road%2C%20Mandapeta%2C%20Andhra%20Pradesh",
  },
  {
    id: "F18",
    location_hub: "Ravulapalem",
    restaurant_name: "Vindu Restaurant",
    address: "NH-16, Ravulapalem",
    guide_rating: "3.8",
    rating: "3.8",
    timings: "11 AM–11 PM",
    phone: "",
    nearby_town: "",
    status: "LISTED",
    sub_category: "Restaurant",
    maps_url:
      "https://www.google.com/maps/search/?api=1&query=Vindu%20Restaurant%2C%20NH-16%2C%20Ravulapalem%2C%20Andhra%20Pradesh",
  },
  {
    id: "F19",
    location_hub: "Ravulapalem",
    restaurant_name: "Sri Bhaskar Multicuisine Restaurant",
    address: "NH-16, opp. Hero Honda Showroom, Ravulapadu",
    guide_rating: "4.0",
    rating: "4.0",
    timings: "12 PM–11 PM",
    phone: "",
    nearby_town: "",
    status: "LISTED",
    sub_category: "Restaurant",
    maps_url:
      "https://www.google.com/maps/search/?api=1&query=Sri%20Bhaskar%20Multicuisine%20Restaurant%2C%20NH-16%2C%20opp.%20Hero%20Honda%20Showroom%2C%20Ravulapadu%2C%20Andhra%20Pradesh",
  },
  {
    id: "F20",
    location_hub: "Ravulapalem",
    restaurant_name: "Juluru's PJ Resto Cafe",
    address: "Beside Pragati Nursing Home, Ravulapadu",
    guide_rating: "4.2",
    rating: "4.2",
    timings: "11 AM–11 PM",
    phone: "9888916667",
    nearby_town: "",
    status: "LISTED",
    sub_category: "Restaurant",
    maps_url:
      "https://www.google.com/maps/search/?api=1&query=Juluru's%20PJ%20Resto%20Cafe%2C%20Beside%20Pragati%20Nursing%20Home%2C%20Ravulapadu%2C%20Andhra%20Pradesh",
  },
  {
    id: "F21",
    location_hub: "Ravulapalem",
    restaurant_name: "RK Family Restaurant & Dhaba",
    address: "NH-16, opp. RTC Garage, Sundar Nagar, Ravulapalem",
    guide_rating: "4.8",
    rating: "4.8",
    timings: "11 AM–11 PM",
    phone: "8919537442",
    nearby_town: "",
    status: "LISTED",
    sub_category: "Restaurant",
    maps_url:
      "https://www.google.com/maps/search/?api=1&query=RK%20Family%20Restaurant%20%26%20Dhaba%2C%20NH-16%2C%20opp.%20RTC%20Garage%2C%20Sundar%20Nagar%2C%20Ravulapalem%2C%20Andhra%20Pradesh",
  },
  {
    id: "F22",
    location_hub: "Ravulapalem",
    restaurant_name: "Victory Garden Restaurant",
    address: "NH-16, Ravulapalem",
    guide_rating: "3.7",
    rating: "3.7",
    timings: "11:30 AM–4 PM, 5:30–11 PM",
    phone: "8855255660",
    nearby_town: "",
    status: "LISTED",
    sub_category: "Restaurant",
    maps_url:
      "https://www.google.com/maps/search/?api=1&query=Victory%20Garden%20Restaurant%2C%20NH-16%2C%20Ravulapalem%2C%20Andhra%20Pradesh",
  },
  {
    id: "F23",
    location_hub: "Amalapuram / Konaseema",
    restaurant_name: "GK Grand Restaurant & Hotel",
    address: "Somanna Lane, Edarapalle, Amalapuram",
    guide_rating: "4.7",
    rating: "4.7",
    timings: "11 AM–11 PM",
    phone: "9949556999",
    nearby_town: "",
    status: "LISTED",
    sub_category: "Restaurant",
    maps_url:
      "https://www.google.com/maps/search/?api=1&query=GK%20Grand%20Restaurant%20%26%20Hotel%2C%20Somanna%20Lane%2C%20Edarapalle%2C%20Amalapuram%2C%20Andhra%20Pradesh",
  },
  {
    id: "F24",
    location_hub: "Amalapuram / Konaseema",
    restaurant_name: "ABCD Food Court (Rooftop Multicuisine)",
    address:
      "6th Floor, above Monday Hotels Heights, High School Rd, Amalapuram",
    guide_rating: "4.6",
    rating: "4.6",
    timings: "11:30 AM–10:30 PM",
    phone: "9154815191",
    nearby_town: "",
    status: "LISTED",
    sub_category: "Restaurant",
    maps_url:
      "https://www.google.com/maps/search/?api=1&query=ABCD%20Food%20Court%20(Rooftop%20Multicuisine)%2C%206th%20Floor%2C%20above%20Monday%20Hotels%20Heights%2C%20High%20School%20Rd%2C%20Amalapuram%2C%20Andhra%20Pradesh",
  },
  {
    id: "F25",
    location_hub: "Amalapuram / Konaseema",
    restaurant_name: "Hotel Vishnu Sri",
    address: "Vegetable Market Road, Amalapuram",
    guide_rating: "3.7",
    rating: "3.7",
    timings: "11 AM–4 PM, 5–11 PM",
    phone: "",
    nearby_town: "",
    status: "LISTED",
    sub_category: "Restaurant",
    maps_url:
      "https://www.google.com/maps/search/?api=1&query=Hotel%20Vishnu%20Sri%2C%20Vegetable%20Market%20Road%2C%20Amalapuram%2C%20Andhra%20Pradesh",
  },
  {
    id: "F26",
    location_hub: "Amalapuram / Konaseema",
    restaurant_name: "Siva Durga's Family Restaurant",
    address: "Mahipala Street, Amalapuram",
    guide_rating: "3.8",
    rating: "3.8",
    timings: "10:30 AM–10:30 PM",
    phone: "8856231567",
    nearby_town: "",
    status: "LISTED",
    sub_category: "Restaurant",
    maps_url:
      "https://www.google.com/maps/search/?api=1&query=Siva%20Durga's%20Family%20Restaurant%2C%20Mahipala%20Street%2C%20Amalapuram%2C%20Andhra%20Pradesh",
  },
  {
    id: "F27",
    location_hub: "Bhimavaram / Palakollu",
    restaurant_name: "Vaibhav Multicuisine Restaurant",
    address: "SRVL Towers, PP Road, LR Peta, Palakollu",
    guide_rating: "4.0",
    rating: "4.0",
    timings: "9 AM–11 PM",
    phone: "7993593579",
    nearby_town: "",
    status: "LISTED",
    sub_category: "Restaurant",
    maps_url:
      "https://www.google.com/maps/search/?api=1&query=Vaibhav%20Multicuisine%20Restaurant%2C%20SRVL%20Towers%2C%20PP%20Road%2C%20LR%20Peta%2C%20Palakollu%2C%20Andhra%20Pradesh",
  },
  {
    id: "F28",
    location_hub: "Bhimavaram / Palakollu",
    restaurant_name: "Almas Hyderabadi Biryani & Kebabs",
    address: "SH-19, Raayalam, Bhimavaram",
    guide_rating: "4.0",
    rating: "4.0",
    timings: "12:30 PM–11 PM",
    phone: "8886662703",
    nearby_town: "",
    status: "LISTED",
    sub_category: "Restaurant",
    maps_url:
      "https://www.google.com/maps/search/?api=1&query=Almas%20Hyderabadi%20Biryani%20%26%20Kebabs%2C%20SH-19%2C%20Raayalam%2C%20Bhimavaram%2C%20Andhra%20Pradesh",
  },
];
const EXTRA =
  "nearby_town secondary_image_url image_url guide_price guide_rating guide_reviews checked_on details_url menu_url reserve_url friends discount".split(
    " ",
  );
const ADDITIONS = [
  {
    id: "C01",
    location_hub: "Kakinada / Samalkota",
    place_name_en: "Kakinada Gottam Kaja",
    place_name_te: "కాకినాడ గొట్టం కాజా",
    category: "Culture",
    timings: "Check local hours before visiting",
    famous_for: "Try the hollow, syrup-filled pastry at a local sweet shop.",
    nearby_spots: "",
    maps_url:
      "https://www.google.com/maps/search/?api=1&query=Kakinada%20Kotiah%20Kaja%20Andhra%20Pradesh",
    source_url: "https://en.wikipedia.org/wiki/Kakinada_Kaja",
    status: "LISTED",
    image_url: "/C01.webp",
  },
  {
    id: "C02",
    location_hub: "Dwarapudi / Bikkavolu",
    place_name_en: "Tapeswaram Madatha Kaja",
    place_name_te: "తాపేశ్వరం మడత కాజా",
    category: "Culture",
    timings: "Check local hours before visiting",
    famous_for:
      "Break through the crisp folds of this layered sweet to reach the syrup inside.",
    nearby_spots: "",
    maps_url:
      "https://www.google.com/maps/search/?api=1&query=Tapeswaram%20Madatha%20Kaja%20Tapeswaram%20Andhra%20Pradesh",
    source_url:
      "https://bhimavarampickels.com/shop/sweets/bellam-gavvalu-copy/",
    status: "LISTED",
    image_url: "/C02.webp",
  },
  {
    id: "C03",
    location_hub: "Rajahmundry",
    place_name_en: "Rajahmundry Rose Milk",
    place_name_te: "రాజమండ్రి రోజ్ మిల్క్",
    category: "Culture",
    timings: "Check local hours before visiting",
    famous_for:
      "Stop at the Main Road counter for a chilled glass of rose milk.",
    nearby_spots: "",
    maps_url:
      "https://www.google.com/maps/search/?api=1&query=Rajahmundry%20Rose%20Milk%20Main%20Road%20Andhra%20Pradesh",
    source_url: "https://www.rosemilk1950.com/",
    status: "LISTED",
    friends: "YES",
  },
  {
    id: "C04",
    location_hub: "Kakinada / Samalkota",
    place_name_en: "Uppada Jamdani Weaving",
    place_name_te: "ఉప్పాడ జామ్దానీ చీరలు",
    category: "Culture",
    timings: "Check local hours before visiting",
    famous_for:
      "Visit a handloom shop to see silk sarees woven with intricate floral patterns. Ask before visiting a loom.",
    nearby_spots: "",
    maps_url:
      "https://www.google.com/maps/search/?api=1&query=Uppada%20handloom%20sarees%20Uppada%20Andhra%20Pradesh",
    source_url:
      "https://kakinada.ap.gov.in/about-district/one-district-one-product/",
    status: "LISTED",
  },
  {
    id: "E01",
    location_hub: "Kakinada / Samalkota",
    place_name_en: "Kakinada Beach",
    place_name_te: "కాకినాడ బీచ్",
    category: "Nature",
    timings: "Check local hours before visiting",
    famous_for: "Meet friends for a shoreline walk and sea views before dusk.",
    nearby_spots: "",
    maps_url:
      "https://www.google.com/maps/search/?api=1&query=Kakinada%20beach%20Andhra%20Pradesh",
    source_url: "https://kakinada.ap.gov.in/tourism/",
    status: "LISTED",
    image_url: "/E01.webp",
    friends: "YES",
  },
  {
    id: "E02",
    location_hub: "Amalapuram / Konaseema",
    place_name_en: "Gollavilli Prabhala Teertham",
    place_name_te: "గొల్లవిల్లి ప్రభల తీర్థం",
    category: "Festival",
    timings: "Kanuma tradition · 2027 schedule unconfirmed",
    famous_for:
      "A traditional village celebration listed by the Konaseema district. Check the procession route with local organizers.",
    nearby_spots: "",
    maps_url:
      "https://www.google.com/maps/search/?api=1&query=Gollavilli%20Uppalaguptam%20Andhra%20Pradesh",
    source_url: "https://konaseema.ap.gov.in/festivals/",
    status: "LISTED",
  },
  {
    id: "E03",
    location_hub: "Amalapuram / Konaseema",
    place_name_en: "Machavaram Prabhala Teertham",
    place_name_te: "మాచవరం ప్రభల తీర్థం",
    category: "Festival",
    timings: "Kanuma tradition · 2027 schedule unconfirmed",
    famous_for:
      "A traditional village celebration listed by the Konaseema district. Check the procession route with local organizers.",
    nearby_spots: "",
    maps_url:
      "https://www.google.com/maps/search/?api=1&query=Machavaram%20Ambajipeta%20Andhra%20Pradesh",
    source_url: "https://konaseema.ap.gov.in/festivals/",
    status: "LISTED",
  },
  {
    id: "E04",
    location_hub: "Amalapuram / Konaseema",
    place_name_en: "Thondavaram Prabhala Teertham",
    place_name_te: "తొండవరం ప్రభల తీర్థం",
    category: "Festival",
    timings: "Kanuma tradition · 2027 schedule unconfirmed",
    famous_for:
      "A traditional village celebration listed by the Konaseema district. Check the procession route with local organizers.",
    nearby_spots: "",
    maps_url:
      "https://www.google.com/maps/search/?api=1&query=Thondavaram%20Ambajipeta%20Andhra%20Pradesh",
    source_url: "https://konaseema.ap.gov.in/festivals/",
    status: "LISTED",
  },
  {
    id: "E05",
    location_hub: "Bhimavaram / Palakollu",
    place_name_en: "Sankranti Jammers Concert",
    place_name_te: "సంక్రాంతి జామర్స్ కచేరీ",
    category: "Festival",
    timings: "Jan 15, 2027 · 9 AM–5 PM",
    famous_for:
      "Golden Peacock Convention Center, Bhimavaram. Check entry and schedule with the organizer.",
    nearby_spots: "",
    maps_url:
      "https://www.google.com/maps/search/?api=1&query=Golden%20Peacock%20Convention%20Center%20Bhimavaram%20Andhra%20Pradesh",
    source_url: "https://vihaya.app/events/sankranti-jammers-concert",
    status: "LISTED",
    friends: "YES",
  },
  {
    id: "E06",
    location_hub: "Ravulapalem",
    place_name_en: "Konaseema Boat Festival · Lolla Locks",
    place_name_te: "కోనసీమ పడవల పండుగ",
    category: "Festival",
    timings: "Jan 11–13, 2027 · Planned",
    famous_for:
      "A reported pre-Sankranti program of boat races and cultural events. Confirm locally before departure.",
    nearby_spots: "",
    maps_url:
      "https://www.google.com/maps/search/?api=1&query=Lolla%20Locks%20Atreyapuram%20Andhra%20Pradesh",
    source_url: "https://www.telugupeople.com/news/news.asp?newsID=109806",
    status: "LISTED",
    friends: "YES",
  },
];
const STARTER = {
  P01: {
    title: "Dwarapudi Ayyappa Temple & Jnana Yogi Statue",
    image_url: "/P01.webp",
  },
  P02: { title: "Kadiam Nurseries (Kadiapulanka)", image_url: "/P02.webp" },
  P03: {
    title: "Bikkavolu Monolithic Vinayaka & Golingeswara Temples",
    image_url: "/P03.webp",
  },
  P04: {
    title: "Ryali Jaganmohini Kesava Swamy Temple",
    image_url: "/P04.webp",
  },
  P05: { title: "Atreyapuram Putharekulu Village", image_url: "/sweet.webp" },
  P06: {
    title: "Vadapalli Sri Venkateswara Swamy Temple",
    image_url: "/images/vadapalli-venkateswara.png",
  },
  P07: {
    title: "Mandapalli Mandeswara (Sani) Swamy Temple",
    details_url:
      "https://eastgodavari.ap.gov.in/temples/sri-mandeswara-swami-temple-mandapalli/",
    image_url: "/images/mandapalli-mandeswara.png",
  },
  P08: {
    title: "Ainavilli Sri Siddhi Vinayaka Temple",
    details_url: "https://eastgodavari.ap.gov.in/gallery/ainavilli/",
    image_url: "/images/ainavilli-vinayaka.png",
  },
  P09: {
    title: "Jagganna Thota Prabhala Teertham",
    image_url: "/P09.webp",
    friends: "YES",
  },
  P10: {
    title: "Appanapalli Sri Bala Balaji Temple",
    details_url:
      "https://eastgodavari.ap.gov.in/temples/sri-bala-balaji-devasthanam-appanapalli/",
    image_url: "/images/appanapalli-balaji.png",
  },
  P11: {
    title: "Dindi Backwaters & Antarvedi Sangam",
    image_url: "/P11.webp",
    friends: "YES",
  },
  P12: {
    title: "Samalkota Kumararama Bhimeswara Temple",
    image_url: "/P12.webp",
  },
  P13: {
    title: "Draksharamam Bhimeswara & Manikyamba Temple",
    image_url: "/images/draksharamam-bhimeswara.png",
  },
  P14: {
    title: "Pithapuram Kukkuteswara & Puruhutika Devi",
    image_url: "/images/puruhutika-devi.png",
    secondary_image_url: "/images/kukkuteswara-banner.png",
  },
  P15: {
    title: "Annavaram Satyanarayana Swamy Temple",
    image_url: "/images/annavaram-satyanarayana.png",
  },
  P16: {
    title: "Coringa Wildlife Sanctuary & Uppada Beach",
    image_url: "/P16.webp",
    friends: "YES",
  },
  P17: {
    title: "Godavari Arch Bridge, Pushkar Ghat & Cotton Museum",
    image_url: "/P17.webp",
    friends: "YES",
  },
  P18: {
    title: "Maredumilli Forests & Papikondalu",
    image_url: "/P18.webp",
    friends: "YES",
  },
  P19: {
    title: "Bhimavaram Somarama & Mavullamma Temple",
    image_url: "/P19.webp",
  },
  P20: {
    title: "Palakollu Ksheerarama Lingeswara Temple",
    image_url: "/P20.webp",
  },
  P21: {
    title: "Dwaraka Tirumala (Chinna Tirupati) & Maddi Anjaneya",
    image_url: "/P21.webp",
  },
  C01: { title: "Kakinada Gottam Kaja", image_url: "/C01.webp" },
  C02: { title: "Tapeswaram Madatha Kaja", image_url: "/C02.webp" },
  C03: {
    title: "Rajahmundry Rose Milk",
    friends: "YES",
    image_url: "/images/rose-milk-generated.webp",
  },
  C04: {
    title: "Uppada Jamdani Weaving",
    image_url: "/images/uppada-weaving.png",
  },
  E01: { title: "Kakinada Beach", image_url: "/E01.webp", friends: "YES" },
  E02: {
    title: "Gollavilli Prabhala Teertham",
    image_url: "/images/gollavilli-prabhala.png",
  },
  E03: {
    title: "Machavaram Prabhala Teertham",
    image_url: "/images/machavaram-prabhala.png",
  },
  E04: {
    title: "Thondavaram Prabhala Teertham",
    image_url: "/images/thondavaram-prabhala.png",
  },
  E05: {
    title: "Sankranti Jammers Concert",
    friends: "YES",
    image_url: "/images/concert-generated.webp",
  },
  E06: {
    title: "Konaseema Boat Festival · Lolla Locks",
    friends: "YES",
    image_url: "/images/konaseema-boat-festival.png",
  },
  S01: {
    title: "Hotel MKR Grand",
    guide_price: "2,563",
    guide_rating: "4.7",
    guide_reviews: "105",
    checked_on: "2026-12-24",
    details_url:
      "https://www.makemytrip.com/hotels/hotel_mkr_grand-details-kottapeta.html",
  },
  S02: {
    title: "Hotel RK Residency",
    details_url:
      "https://www.makemytrip.com/hotels/hotels-in-ravulapalem-kottapeta.html",
    guide_price: "1,528",
    guide_rating: "3.6",
    guide_reviews: "17",
    checked_on: "2026-12-24",
  },
  S03: {
    title: "SVS Grands - Rooms in Vadapalli",
    details_url:
      "https://www.makemytrip.com/hotels/svs_grands-details-kottapeta.html",
    guide_price: "2,250",
    guide_rating: "3.2",
    guide_reviews: "5",
    checked_on: "2026-12-24",
  },
  S04: {
    title: "Monday Hotels Amalapuram Heights",
    guide_price: "2,627",
    guide_rating: "4.1",
    guide_reviews: "124",
    checked_on: "2026-12-24",
    details_url:
      "https://www.makemytrip.com/hotels/monday_hotels_amalapuram_heights-details-amalapuram.html",
  },
  S05: {
    title: "Swayamprabha Homestay & Service Apartments",
    guide_rating: "4.7",
    guide_reviews: "28",
    checked_on: "2026-12-24",
    details_url:
      "https://www.makemytrip.com/hotels/swayam_prabha_service_apartments-details-amalapuram.html",
  },
  S06: {
    title: "Hotel Satkar",
    guide_price: "1,822",
    guide_rating: "3.8",
    guide_reviews: "28",
    checked_on: "2026-12-24",
    details_url:
      "https://www.makemytrip.com/hotels/ganapati_sai_sri_hotel_satkar-details-amalapuram.html",
  },
  S07: {
    title: "Hotel Somisetty Landmark Konaseema",
    guide_price: "1,796",
    guide_rating: "3.7",
    guide_reviews: "75",
    checked_on: "2026-12-24",
    details_url:
      "https://www.makemytrip.com/hotels/hotel_somisetty_landmark-details-razole.html",
  },
  S08: { title: "Haritha Coconut Country Resorts (Dindi)" },
  S09: {
    title: "Sterling Palavelli by the Godavari (Dindi)",
    guide_price: "5,468",
    guide_rating: "4.1",
    guide_reviews: "366",
    checked_on: "2026-12-24",
    details_url:
      "https://www.makemytrip.com/hotels/sterling_palavelli_godavari-details-razole.html",
  },
  S10: {
    title: "Manjeera Sarovar Premiere",
    guide_price: "3,676",
    guide_rating: "4.1",
    guide_reviews: "2462",
    checked_on: "2026-12-24",
    details_url:
      "https://www.makemytrip.com/hotels/manjeera_sarovar_premiere-details-rajahmundry.html",
  },
  S11: {
    title: "Hotel Shelton Rajamahendri",
    guide_price: "6,098",
    guide_rating: "4.2",
    guide_reviews: "4322",
    checked_on: "2026-12-24",
    details_url:
      "https://www.makemytrip.com/hotels/hotel_shelton-details-rajahmundry.html",
  },
  S12: { title: "La Hospin Hotel" },
  S13: {
    title: "Grand Kakinada by GRT Hotels",
    guide_price: "8,250",
    guide_rating: "4.5",
    guide_reviews: "1436",
    checked_on: "2026-12-24",
    details_url:
      "https://www.makemytrip.com/hotels/grand_kakinada_by_grt_hotels-details-kakinada.html",
  },
  S14: {
    title: "Royal Park Hotel",
    guide_price: "3,494",
    guide_rating: "3.9",
    guide_reviews: "1586",
    checked_on: "2026-12-24",
    details_url:
      "https://www.makemytrip.com/hotels/hotel_royal_park_kakinada-details-kakinada.html",
  },
  S15: {
    title: "Rest and Rise Inn",
    guide_price: "2,069",
    checked_on: "2026-12-24",
    details_url:
      "https://www.makemytrip.com/hotels/rest_and_rise_inn-details-bhimavaram.html",
  },
  S16: {
    title: "Hotel Sri Pranams Royal Grand",
    guide_price: "2,008",
    guide_rating: "4.0",
    guide_reviews: "244",
    checked_on: "2026-12-24",
    details_url:
      "https://www.makemytrip.com/hotels/hotel_sri_pranams_royal_grand-details-bhimavaram.html",
  },
  S17: {
    title: "Hotel Ananda Inn",
    guide_price: "1,873",
    guide_rating: "3.9",
    guide_reviews: "157",
    checked_on: "2026-12-24",
    details_url:
      "https://www.makemytrip.com/hotels/hotel_ananda_inn-details-bhimavaram.html",
  },
  S18: { title: "Hotlines Falcons Nest Hotel" },
  A05: { title: "VS Bike Rentals" },
  A01: {
    title: "RK Luxury Travels",
    details_url: "https://www.rkluxurytravels.com/",
  },
  A06: {
    title: "M G Prakash Travels",
    guide_rating: "4.4",
    guide_reviews: "62",
    checked_on: "2026-12-24",
    details_url: "https://inmap24.com/taxi-service/andhra-pradesh/711277",
  },
  A02: { title: "Amalapuram Ganesh Cab Services" },
  A07: { title: "Vinayaka Travels (Palakollu / Bhimavaram)" },
  A08: { title: "Deva Cabs (Eluru / Dwaraka Tirumala Belt)" },
  A03: { title: "Vihari Travels (Tanuku / Ravulapalem Belt)" },
  A04: {
    title: "Godavari Car Travels",
    details_url: "https://rajahmundrycabs.in/",
  },
  F12: {
    title: "Hotel Satkar Restaurant",
    guide_price: "800",
    checked_on: "2026-12-24",
    details_url:
      "https://indiarestros.com/r/hotel-satkar-best-restaurant-and-hotel-amalapuram-locality-rybg2206zt",
    menu_url:
      "https://indiarestros.com/r/hotel-satkar-best-restaurant-and-hotel-amalapuram-locality-rybg2206zt",
  },
  F09: {
    title: "MV Royal Spice",
    details_url:
      "https://www.district.in/dining/bhimavaram/m-v-royal-spice-bhimavaram-locality",
  },
  F11: {
    title: "Grillland",
    details_url:
      "https://magicpin.in/Bhimavaram/Bhimavaram/Restaurant/Grillland/store/2029283",
    guide_price: "800",
    guide_rating: "4.2",
    guide_reviews: "214",
    checked_on: "2026-12-24",
  },
  F10: {
    title: "Biryanis and More",
    details_url:
      "https://www.district.in/dining/bhimavaram/biryanis-and-more-bhimavaram-locality",
    menu_url: "https://www.biryanis.com/locations/bhimavaram",
    guide_price: "1000",
    guide_rating: "4.6",
    guide_reviews: "43",
    checked_on: "2026-12-24",
  },
  F04: { title: "Garden Cafe (Grand Kakinada by GRT)" },
  F02: {
    title: "Reeves Restaurant",
    guide_price: "500",
    checked_on: "2026-12-24",
    details_url: "https://indiarestros.com/r/reeves-kakinada-1px71pw3bw",
  },
  F01: { title: "Subbayya Gari Hotel" },
  F03: {
    title: "Jaya Restaurant",
    guide_price: "500",
    checked_on: "2026-12-24",
    details_url:
      "https://indiarestros.com/r/jaya-restaurant-kakinada-jv3pfarfnv",
  },
  F07: {
    title: "Salt - Progressive Kitchen",
    details_url:
      "https://www.swiggy.com/restaurants/rajahmundry/tilak-road/salt-1039709/dineout",
    reserve_url:
      "https://www.swiggy.com/restaurants/rajahmundry/tilak-road/salt-1039709/dineout",
  },
  F05: {
    title: "Udupi Akshaya Veg Restaurant",
    guide_price: "200",
    guide_rating: "4.5",
    guide_reviews: "121",
    checked_on: "2026-12-24",
    details_url:
      "https://www.district.in/dining/rajahmundry/udupi-akshaya-veg-restaurant-rajahmundry-locality",
    menu_url:
      "https://www.district.in/dining/rajahmundry/udupi-akshaya-veg-restaurant-rajahmundry-locality",
  },
  F08: {
    title: "Mughal Biryani Palace",
    guide_price: "800",
    checked_on: "2026-12-24",
    details_url:
      "https://indiarestros.com/r/mughal-biryani-palace-rajamahendravaram-09czcxaz84",
    menu_url:
      "https://indiarestros.com/r/mughal-biryani-palace-rajamahendravaram-09czcxaz84",
  },
  F06: {
    title: "Srikanya Comfort",
    guide_price: "800",
    guide_rating: "4",
    guide_reviews: "9K",
    checked_on: "2026-12-24",
    details_url:
      "https://www.swiggy.com/restaurants/rajahmundry/pushkar-ghat/srikanya-comfort-223397/dineout",
    menu_url:
      "https://www.swiggy.com/restaurants/rajahmundry/pushkar-ghat/srikanya-comfort-223397/dineout",
    reserve_url:
      "https://www.swiggy.com/restaurants/rajahmundry/pushkar-ghat/srikanya-comfort-223397/dineout",
  },
};
function seedGuide_(ss) {
  const props = PropertiesService.getScriptProperties(),
    flag = "direct-v3-" + ss.getId();
  if (props.getProperty(flag)) return;
  for (const name of Object.keys(FIELDS)) {
    const sheet = ss.getSheetByName(name);
    const rows = sheet.getDataRange().getDisplayValues();
    const header = rows[0].map((k) => k.trim());
    const base = FIELDS[name].split(" ");
    if (
      base.some(
        (k) =>
          !["image_url", "service_tier"].includes(k) && !header.includes(k),
      )
    )
      throw Error("Missing headers on " + name);
    const columns = EXTRA.filter((k) =>
      name === "Places"
        ? [
            "image_url",
            "secondary_image_url",
            "details_url",
            "friends",
          ].includes(k)
        : !["friends"].includes(k),
    );
    if (["Stays", "Agencies"].includes(name)) columns.push("owner_email");
    if (name === "Food_Highlights" && !columns.includes("partner_perk")) columns.push("partner_perk");
    const missing = columns.filter((k) => !header.includes(k));
    const width = header.length + missing.length;
    if (width > sheet.getMaxColumns())
      sheet.insertColumnsAfter(
        sheet.getMaxColumns(),
        width - sheet.getMaxColumns(),
      );
    if (missing.length)
      sheet
        .getRange(1, header.length + 1, 1, missing.length)
        .setValues([missing]);
    header.push(...missing);
    if (name === "Places" || name === "Food_Highlights")
      for (const a of name === "Places" ? ADDITIONS : FOOD) {
        if (
          rows.some(
            (r) =>
              r[header.indexOf("id")] === a.id ||
              r[header.indexOf(base[2])] === a[base[2]],
          )
        )
          continue;
        const record = header.map((k) => a[k] || "");
        sheet.appendRow(record);
        rows.push(record);
      }
    const formulas = sheet.getDataRange().getFormulas();
    rows.slice(1).forEach((row, i) => {
      const item = STARTER[row[header.indexOf("id")]];
      if (!item || item.title !== row[header.indexOf(base[2])]) return;
      for (const k of columns) {
        const j = header.indexOf(k);
        if (
          item[k] &&
          (!row[j] ||
            (k === "image_url" &&
              row[j] === "/" + row[header.indexOf("id")] + ".webp")) &&
          !formulas[i + 1][j]
        )
          sheet.getRange(i + 2, j + 1).setValue(item[k]);
      }
    });
  }
  SpreadsheetApp.flush();
  props.setProperty(flag, "1");
}

const GUIDE_ROWS = {
  Places: [
    {
      id: "P22",
      place_name_en: "Sri Ujjaini Mahakaleswara Swamy Temple (Rajahmundry)",
      place_name_te: "శ్రీ ఉజ్జయిని మహాకాళేశ్వర స్వామి ఆలయం",
      location_hub: "Rajahmundry",
      category: "Temple",
      famous_for: "Ask the temple about the morning bhasma ritual.",
      maps_url:
        "https://www.google.com/maps/search/?api=1&query=Sri%20Ujjaini%20Mahakaleswara%20Swamy%20Temple%20(Rajahmundry)",
      status: "LISTED",
      friends: "",
      image_url: "/images/mahakaleswara-rajahmundry.webp",
      source_url:
        "https://commons.wikimedia.org/wiki/File%3AShri_Mahakaleshwara_temple_in_Rajahmundry.jpg",
    },
    {
      id: "P23",
      place_name_en: "ISKCON Rajahmundry",
      place_name_te: "ఇస్కాన్ రాజమండ్రి",
      location_hub: "Rajahmundry",
      category: "Temple",
      famous_for: "Visit the blue temple on the Godavari riverfront.",
      maps_url:
        "https://www.google.com/maps/search/?api=1&query=ISKCON%20Rajahmundry",
      status: "LISTED",
      friends: "",
      image_url: "/images/iskcon-rajahmundry.webp",
      source_url:
        "https://www.beyondyatra.com/destinations/india/andhra-pradesh/rajahmundry/places-to-visit/iskcon-temple-rajahmundry",
    },
    {
      id: "P24",
      place_name_en: "Dowleswaram Barrage & Cotton Museum",
      place_name_te: "ధవళేశ్వరం బ్యారేజ్ & కాటన్ మ్యూజియం",
      location_hub: "Rajahmundry",
      category: "Landmark",
      famous_for: "Explore the history of irrigation in the Godavari delta.",
      maps_url:
        "https://www.google.com/maps/search/?api=1&query=Sir%20Arthur%20Cotton%20Museum%20Dowleswaram",
      status: "LISTED",
      friends: "",
      image_url: "/images/dowleswaram-barrage.webp",
      source_url:
        "https://www.newindianexpress.com/states/andhra-pradesh/2021/Sep/11/floods-take-toll-on-road-connectivity-in-2-andhra-districts-2356736.html",
    },
    {
      id: "P25",
      place_name_en: "Rampachodavaram & Maredumilli Waterfalls",
      place_name_te: "రంపచోడవరం & మారేడుమిల్లి జలపాతాలు",
      location_hub: "Rajahmundry",
      category: "Nature",
      famous_for:
        "Start at Rampa Falls. Check forest access before continuing to Maredumilli.",
      maps_url:
        "https://www.google.com/maps/search/?api=1&query=Rampa%20Waterfalls%20Rampachodavaram",
      status: "LISTED",
      friends: "YES",
      image_url: "/images/rampa-falls.webp",
      source_url: "https://www.tusktravel.com/blog/famous-waterfalls-in-andhra-pradesh/",
    },
    {
      id: "P26",
      place_name_en: "Sri Maridamma Ammavari Temple (Peddapuram)",
      place_name_te: "శ్రీ మరిడమ్మ అమ్మవారి ఆలయం పెద్దాపురం",
      location_hub: "Kakinada / Samalkota",
      category: "Temple",
      famous_for: "Visit the shrine known for its Ashadha festival.",
      maps_url:
        "https://www.google.com/maps/search/?api=1&query=Sri%20Maridamma%20Ammavari%20Temple%20(Peddapuram)",
      status: "LISTED",
      friends: "",
      image_url: "/images/maridamma-peddapuram.webp",
      source_url:
        "https://www.utsav.gov.in/view-event/maridamma-ammavari-ashadamasam-jathara-mahostavalu-peddapuram-kakinada-district-andhra-pradesh-pincode-533437-1",
    },
    {
      id: "P27",
      place_name_en: "Uppada Beach",
      place_name_te: "ఉప్పాడ బీచ్",
      location_hub: "Kakinada / Samalkota",
      category: "Nature",
      famous_for: "Enjoy the Bay of Bengal coast near the weaving village.",
      maps_url:
        "https://www.google.com/maps/search/?api=1&query=Uppada%20Beach%20Kakinada",
      status: "LISTED",
      friends: "YES",
      image_url: "/images/uppada-beach.webp",
      source_url:
        "https://www.tusktravel.com/blog/most-beautiful-beaches-in-andhra-pradesh/",
    },
    {
      id: "P28",
      place_name_en: "Papikondalu",
      place_name_te: "పాపికొండలు",
      location_hub: "Rajahmundry",
      category: "Nature",
      famous_for:
        "Check sailing dates and the departure jetty with your boat operator.",
      maps_url:
        "https://www.google.com/maps/search/?api=1&query=Papikondalu%20Andhra%20Pradesh",
      status: "LISTED",
      friends: "YES",
      image_url: "/images/papikondalu.webp",
      source_url:
        "https://www.beyondyatra.com/destinations/india/andhra-pradesh/papikondalu-hills/places-to-visit/",
    },
    {
      id: "C05",
      place_name_en: "Sankranti Ariselu & Sunnundalu",
      place_name_te: "సంక్రాంతి అరిసెలు & సున్నుండలు",
      location_hub: "Bhimavaram / Palakollu",
      category: "Culture",
      famous_for: "Try jaggery rice cakes and roasted black gram laddus.",
      maps_url:
        "https://www.google.com/maps/search/?api=1&query=Traditional%20Andhra%20sweets%20Bhimavaram",
      status: "LISTED",
      friends: "",
      image_url: "/images/ariselu.webp",
      source_url:
        "https://andhraammapickles.com/products/ariselu-adhirasam-andhra-traditional-sweet",
    },
  ],
  Food_Highlights: [
    {
      id: "D01",
      restaurant_name: "Atreyapuram Putharekulu",
      location_hub: "Ravulapalem",
      sub_category: "Sweets & Drinks",
      famous_for:
        "Birthplace of famous paper-thin jaggery & dry-fruit Putharekulu sweets",
      maps_url:
        "https://www.google.com/maps/search/?api=1&query=Atreyapuram+Andhra+Pradesh",
      image_url: "/images/atreyapuram-sweet.webp",
      status: "LISTED",
    },
    {
      id: "D02",
      restaurant_name: "Kakinada Gottam Kaja",
      location_hub: "Kakinada / Samalkota",
      sub_category: "Sweets & Drinks",
      famous_for: "Try the hollow, syrup-filled pastry at a local sweet shop.",
      maps_url:
        "https://www.google.com/maps/search/?api=1&query=Kakinada%20Kotiah%20Kaja%20Andhra%20Pradesh",
      image_url: "/images/gottam-kaja.webp",
      status: "LISTED",
    },
    {
      id: "D03",
      restaurant_name: "Tapeswaram Madatha Kaja",
      location_hub: "Dwarapudi / Bikkavolu",
      sub_category: "Sweets & Drinks",
      famous_for:
        "Break through the crisp folds of this layered sweet to reach the syrup inside.",
      maps_url:
        "https://www.google.com/maps/search/?api=1&query=Tapeswaram%20Madatha%20Kaja%20Tapeswaram%20Andhra%20Pradesh",
      image_url: "/images/madatha-kaja.webp",
      status: "LISTED",
    },
    {
      id: "D04",
      restaurant_name: "Rajahmundry Rose Milk",
      location_hub: "Rajahmundry",
      sub_category: "Sweets & Drinks",
      famous_for:
        "Stop at the Main Road counter for a chilled glass of rose milk.",
      maps_url:
        "https://www.google.com/maps/search/?api=1&query=Rajahmundry%20Rose%20Milk%20Main%20Road%20Andhra%20Pradesh",
      image_url: "/images/rajahmundry-rose-milk.webp",
      status: "LISTED",
    },
    {
      id: "D05",
      restaurant_name: "Sankranti Ariselu & Sunnundalu",
      location_hub: "Bhimavaram / Palakollu",
      sub_category: "Sweets & Drinks",
      famous_for: "Try jaggery rice cakes and roasted black gram laddus.",
      maps_url:
        "https://www.google.com/maps/search/?api=1&query=Traditional%20Andhra%20sweets%20Bhimavaram",
      image_url: "/images/ariselu.webp",
      status: "LISTED",
    },
  ],
};
function updateGuideRows_(ss) {
  for (const name of Object.keys(GUIDE_ROWS)) {
    const sheet = ss.getSheetByName(name),
      [head, ...rows] = sheet.getDataRange().getDisplayValues(),
      keys = head.map((k) => k.trim());
    for (const item of GUIDE_ROWS[name]) {
      const titleKey = name === "Places" ? "place_name_en" : "restaurant_name";
      if (
        rows.some(
          (row) =>
            row[keys.indexOf("id")] === item.id ||
            row[keys.indexOf(titleKey)] === item[titleKey],
        )
      )
        continue;
      sheet.appendRow(keys.map((k) => item[k] || ""));
    }
  }
}
