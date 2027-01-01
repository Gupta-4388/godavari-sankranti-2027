import test from "node:test";
import assert from "node:assert/strict";
import sample from "../src/preview.json" with { type: "json" };
import {
  sorted,
  trustScore,
  normalize,
  nearby,
  route,
  phone,
  cleanUrl,
  whatsapp,
  keys,
} from "../src/model.js";
const [places] = normalize(sample);
test("Every listing has local, distinct media including alternate views", async () => {
  const { readFileSync } = await import("node:fs");
  const { createHash } = await import("node:crypto");
  const rows = normalize(sample);
  const hashes = new Set();
  for (const [i, group] of rows.entries()) {
    assert.equal(group.length, sample[keys[i]].length);
    for (const row of group) {
      if (row.sweet) {
        assert.ok(row.image);
        continue;
      }
      assert.ok(row.image.startsWith("/"), row.title);
      for (const path of [
        row.image,
        row.exterior_image_url,
        row.secondary_image_url,
      ].filter(Boolean)) {
        const file = readFileSync("public" + path);
        const hash = createHash("sha256").update(file).digest("hex");
        assert.ok(!hashes.has(hash), path);
        hashes.add(hash);
      }
    }
  }
});
test("Business photo defaults respect Sheet replacements and changed identities", () => {
  for (const i of [2, 3]) {
    const tab = keys[i];
    for (const row of sample[tab]) {
      const get = (changes) =>
        normalize({ ...sample, [tab]: [{ ...row, ...changes }] })[i][0];
      const local = get({ image_url: "" });
      if (row.sub_category === "Sweets & Drinks") {
        assert.equal(local.image, row.image_url);
        continue;
      }
      assert.equal(local.image, row.image_url);
      if (i === 3) assert.ok(local.photoSubject);
      const override = get({ image_url: "https://example.org/partner.jpg" });
      assert.equal(override.image, "https://example.org/partner.jpg");
      assert.equal(override.generatedPhoto, false);
      assert.equal(override.photoSubject, "");
      assert.equal(
        get({ image_url: "", location_hub: "Different town" }).image,
        "",
      );
    }
  }
});
test("Stays prefer rooms, reject unsafe links and collapse duplicate views", () => {
  const stay = (photos) =>
    normalize({
      ...sample,
      Stays: [
        {
          id: "custom",
          hotel_name: "Test",
          location_hub: "Test",
          status: "LISTED",
          ...photos,
        },
      ],
    })[1][0];
  const pair = {
    room_image_url: "/room.jpg",
    exterior_image_url: "/front.jpg",
  };
  assert.equal(stay(pair).image, "/room.jpg");
  assert.equal(
    stay({ ...pair, room_image_url: "javascript:bad" }).image,
    "/front.jpg",
  );
  assert.equal(stay({ image_url: "/old.jpg" }).room_image_url, "/old.jpg");
  assert.equal(
    stay({ ...pair, exterior_image_url: "/room.jpg" }).exterior_image_url,
    "",
  );
});
test("All six hubs, bilingual places and date conflict guard", () => {
  assert.equal(places.length, 40);
  assert.equal(new Set(places.map((r) => r.hub)).size, 6);
  assert.ok(places.every((r) => r.place_name_te));
  assert.ok(places.find((r) => r.id === "P09").review);
});
test("Published Food IDs and decorated names retain local images and badges", () => {
  const names = [
    "Atreyapuram Putharekulu (GI Tagged)", "Kakinada Gottam Kaja",
    "Tapeswaram Madatha Kaja", "Rajahmundry Rose Milk (Original)",
    "Godavari Sankranti Ariselu & Sunnundalu",
  ];
  const food = sample.Food_Highlights.map((r) => {
    const row = { ...r, image_url: "" };
    if (r.id.startsWith("D")) {
      const n = Number(r.id.slice(1));
      row.id = "F" + (28 + n);
      row.restaurant_name = names[n - 1];
      if (n === 5) row.location_hub = "Amalapuram / Konaseema";
    } else if (r.nearby_town) row.restaurant_name += " (Nearby · " + r.nearby_town + ")";
    else if (r.id === "F27") row.restaurant_name += " (Palakollu)";
    return row;
  });
  const rows = normalize({ ...sample, Food_Highlights: food })[3];
  assert.equal(rows.find((r) => r.id === "F32").title, "Rajahmundry Rose Milk");
  for (const r of rows) {
    assert.ok(r.image, r.id);
    if (/^F1[3-7]$/.test(r.id)) assert.ok(r.generatedPhoto, r.id);
  }
});
test("Invalid numbers and unsafe web links stay out of the UI", () => {
  for (const invalid of [
    "Verify on call",
    "",
    null,
    "-1234567891",
    "9187654321ext",
    "09123456789",
    "123456789",
    "1111111111",
    "9112345678901",
  ])
    assert.equal(phone(invalid), "");
  assert.equal(phone("9123456789"), "919123456789");
  assert.equal(phone("14155552671"), "14155552671");
  assert.equal(phone("919123456789"), "919123456789");
  assert.equal(cleanUrl("javascript:alert(1)"), "");
  assert.equal(cleanUrl("//tracking.example", true), "");
  assert.equal(cleanUrl("/local/photo.webp", true), "/local/photo.webp");
  assert.equal(
    new URL(whatsapp("", "ఏలూరు #GDV-123")).searchParams.get("text"),
    "ఏలూరు #GDV-123",
  );
});
test("All listed stays appear with partners first", () => {
  const entries = [
    "LISTED",
    "HIDDEN",
    "invalid",
    "LISTED",
    "PARTNER",
    "LISTED",
    "LISTED",
  ].map((status, i) => ({ ...sample.Stays[0], status, id: String(i) }));
  const [, stays] = normalize({ ...sample, Stays: entries });
  assert.deepEqual(
    stays.map((r) => r.id),
    ["4", "0", "3", "5", "6"],
  );
  assert.throws(() => normalize({}), /Invalid directory/);
});
test("Only nearby stops are selected, Maps has no key or fixed origin", () => {
  const ryali = places.find((p) => p.id === "P04");
  const options = nearby(ryali, places);
  assert.ok(options.some((p) => p.title.includes("Atreyapuram")));
  assert.ok(options.every((p) => p.km <= 25));
  const params = new URL(route([ryali, ...options])).searchParams;
  assert.equal(params.has("origin"), false);
  assert.equal(params.has("key"), false);
  assert.ok(params.get("waypoints").includes("Ryali"));
  const custom = ["16.7,81.8", "16.72,81.8", "17.5,81.8"].map((point, id) => ({
    uid: id,
    title: "Test",
    map: "https://www.google.com/maps/dir/?api=1&destination=" + point,
  }));
  assert.deepEqual(
    nearby(custom[0], custom).map((r) => r.uid),
    [1],
  );
});
test("No partner contact data in the unconfigured preview", () => {
  for (const key of keys)
    assert.ok(
      sample[key].every(
        (r) =>
          r.status === "LISTED" &&
          !r.whatsapp_number &&
          (!r.phone || key === "Food_Highlights"),
      ),
    );
});

test("Every stay has two unique files and exact-match Sheet defaults", async () => {
  const { readFileSync } = await import("node:fs");
  const { createHash } = await import("node:crypto");
  const hashes = new Set();
  const blank = sample.Stays.map((r) => ({
    ...r,
    room_image_url: "",
    exterior_image_url: "",
  }));
  const stays = normalize({ ...sample, Stays: blank })[1];
  assert.equal(stays.length, sample.Stays.length);
  for (const r of stays) {
    const src = sample.Stays.find((s) => s.id === r.id);
    for (const key of ["room_image_url", "exterior_image_url"]) {
      assert.ok(r[key].startsWith("/images/stays/"));
      assert.equal(r[key], src[key]);
      hashes.add(
        createHash("sha256")
          .update(readFileSync("public" + r[key]))
          .digest("hex"),
      );
    }
  }
  assert.equal(hashes.size, 2 * stays.length);
  const other = { ...blank[0], hotel_name: "Different property" };
  assert.equal(normalize({ ...sample, Stays: [other] })[1][0].image, "");
});

test("Place images exist and legacy Commons files have credits", async () => {
  const fs = await import("node:fs");
  const credits = JSON.parse(fs.readFileSync("src/credits.json", "utf8"));
  const photos = places.filter((r) => r.image);
  assert.equal(new Set(photos.map((r) => r.image)).size, photos.length);
  for (const r of photos) {
    if (r.image.startsWith("/images/")) {
      assert.ok(fs.existsSync("public" + r.image));
      continue;
    }
    assert.ok(credits[r.id].author);
    assert.ok(fs.statSync("public" + r.image).size < 80000);
  }
});
test("Sheet ratings are available without promoting unverified discounts", () => {
  const r = {
    ...sample.Stays[0],
    rating: "4.9",
    indicative_price_inr: "999",
    guide_price: "",
    guide_rating: "",
    status: "PARTNER",
    discount: "₹150 off",
    partner_perk: "Verify on call",
  };
  const row = normalize({ ...sample, Stays: [r] })[1][0];
  assert.equal(row.rating, "4.9");
  assert.equal(row.partner_perk, "Verify on call");
});

test("Recommendation uses reviews and partner contact, budget puts unknowns last", () => {
  const a = {
    rating: "4",
    reviews_count: "90",
    partner: true,
    partner_perk: "Tea",
    whatsapp_number: "9123456789",
  };
  assert.equal(trustScore(a), 8.2);
  const b = { ...a, rating: "5", reviews_count: "0", guide_price: "1,000" };
  const c = { ...a, partner: false, guide_price: "200" };
  assert.deepEqual(sorted([b, c, a], 0), [a, b, c]);
  assert.deepEqual(sorted([c, a, b], 2), [b, a, c]);
  assert.deepEqual(sorted([a, c, b], 1), [b, a, c]);
});

test("Blank Sheet cells restore every local image by directory and ID", async () => {
  const { statSync, readFileSync, readdirSync } = await import("node:fs");
  const blank = structuredClone(sample);
  for (const key of keys) {
    for (const row of blank[key]) {
      for (const field of ["image_url", "secondary_image_url", "room_image_url", "exterior_image_url"])
        row[field] = " ";
    }
  }
  const expected = new Map(normalize(sample).flat().map(r => [r.uid, r]));
  const rows = normalize(blank).flat();
  assert.equal(rows.length, expected.size);
  const temples = new Set();
  let count = 0;
  for (const row of rows) {
    assert.ok(row.image, row.uid);
    if (row.i === 1) assert.ok(row.exterior_image_url, row.uid);
    for (const key of ["image", "secondary_image_url", "room_image_url", "exterior_image_url"]) {
      const path = row[key];
      assert.equal(path || "", expected.get(row.uid)[key] || "", row.uid + " " + key);
      if (!path || key === "room_image_url") continue;
      assert.ok(path.startsWith("/") && statSync("public" + path).size > 0, path);
      count++;
      if (row.i === 0 && /temple|bhimeswara|kukkuteswara|iskcon/i.test(row.cat + " " + row.title)) {
        assert.ok(!temples.has(path), path);
        temples.add(path);
      }
    }
  }
  for (const file of readdirSync("src").filter(f => /\.(jsx?|json|css)$/.test(f))) {
    const source = readFileSync("src/" + file, "utf8");
    assert.doesNotMatch(source, /coming\s+soon/i);
  }
  console.log(rows.length, "listings,", count, "image slots,", temples.size, "unique temple views");
});

test("Indian WhatsApp numbers and offers also work on listed businesses", () => {
  for (const [number, expected] of [
    ["91234-56789", "919123456789"],
    ["+91 91234-56789", "919123456789"],
    ["19123456789", ""],
    ["449123456789", ""],
  ]) {
    for (const i of [1, 2, 3]) {
      const key = keys[i];
      const entry = { ...sample[key][0], whatsapp_number: number, status: "LISTED", partner_perk: "10% Off with #GDV" };
      const [row] = normalize({ ...sample, [key]: [entry] })[i];
      assert.equal(row.wa, i === 3 ? "" : expected);
      assert.equal(row.partner_perk, entry.partner_perk);
    }
  }
});
