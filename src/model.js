import bundled from "./preview.json" with { type: "json" };
import stayPhotos from "./stayPhotos.json" with { type: "json" };
import businessPhotos from "./businessPhotos.json" with { type: "json" };

export const hubs = [
  "Dwarapudi / Bikkavolu",
  "Ravulapalem",
  "Amalapuram / Konaseema",
  "Kakinada / Samalkota",
  "Rajahmundry",
  "Bhimavaram / Palakollu",
];
export const trains = [
  "Dwarapudi",
  "Rajahmundry / Kadiyam",
  "Kotipalli / Narasapur",
  "Kakinada Town / Samalkot",
  "Rajahmundry",
  "Bhimavaram Town / Palakollu",
];
export const keys = ["Places", "Stays", "Agencies", "Food_Highlights"];
export const tabs = ["Places", "Stays", "Cabs", "Food"];
export const days = [
  [
    "Bhogi",
    "Gather for morning bonfires and see colorful muggu designs at village doorsteps.",
  ],
  [
    "Sankranti",
    "Look for harvest displays, decorated cattle and kites. Visit temples early, before the afternoon break.",
  ],
  [
    "Kanuma",
    "Villages honor cattle. Check the procession date and road access with local organizers before visiting Jagganna Thota.",
  ],
  [
    "Mukkanuma",
    "Make time for a family meal or a river outing. Confirm return transport before leaving town.",
  ],
];
export function indianWhatsApp(value) {
  const digits = String(value ?? "").replace(/[+\s-]/g, "");
  return /^(?:91)?[1-9]\d{9}$/.test(digits)
    ? digits.length === 10 ? "91" + digits : digits
    : "";
}
export function phone(value) {
  const n = String(value ?? "").trim();
  return /^[1-9]\d{9,11}$/.test(n) && !/^([0-9])\1+$/.test(n)
    ? n.length === 10
      ? "91" + n
      : n
    : "";
}
export function cleanUrl(s, local = false) {
  if (local && /^\/[\w./-]+$/.test(s) && !s.startsWith("//")) return s;
  try {
    const url = new URL(s);
    if (url.protocol === "https:" && !url.username && !url.password)
      return url.href;
  } catch {}
  return "";
}
// Scope IDs to their directory. Sweets also have a separate Food entry.
const originals = keys.map((key) =>
  new Map(bundled[key].map((row) => [row.id, row])),
);
const bundledPaths = new Set(bundled.Places.concat(bundled.Agencies, bundled.Food_Highlights)
  .flatMap((r) => [r.image_url, r.secondary_image_url]).filter(Boolean));

// Older directories use decorated titles and sometimes different Food IDs.
// Resolve media by identity without changing the ID used for trips or inquiries.
function foodName(name) {
  return name.toLowerCase().replace(/^godavari /, "")
    .replace(/\s*\((original|gi tagged|palakollu|nearby · (anaparthi|mandapeta))\)$/i, "")
    .trim();
}
const foods = new Map(bundled.Food_Highlights.map((r) => [foodName(r.restaurant_name), r]));
const oldAddresses = new Map([
  ["S04", /3-2-47/], ["S08", /Elamanchili/], ["S11", /87-1-19/],
  ["S15", /27-7-26/], ["A03", /Society Rd/], ["A04", /12-22-34/],
  ["A05", /36-6-8/], ["A08", /Sanivarapupeta/], ["F01", /Nukalamma/],
]);
function applyCorrections(r, i, original) {
  if (i === 3 && foodName(r.restaurant_name || "") === "rajahmundry rose milk")
    r.restaurant_name = "Rajahmundry Rose Milk";
  if (!original) return;
  if (i === 0 && r.id === "P02" && /^Kadiam Nurseries\b/i.test(r.place_name_en)) {
    r.place_name_en = original.place_name_en;
    r.famous_for = original.famous_for;
    r.source_url = original.source_url;
  }
  if (i === 1 && r.id === "S09" && /^Sterling (Palavelli|Pallavili)\b/i.test(r.hotel_name)) {
    for (const field of ["hotel_name", "location_hub", "address", "maps_url", "source_url"])
      r[field] = original[field];
  }
  if (i === 0 && ((r.id === "P17" && /Pushkar Ghat/i.test(r.place_name_en) && /Cotton/i.test(r.maps_url)) ||
       (r.id === "P11" && r.place_name_en === original.place_name_en && /Narasimha/i.test(r.maps_url)))) {
    if (r.id === "P17") {
      r.place_name_en = original.place_name_en;
      r.place_name_te = original.place_name_te;
      r.famous_for = original.famous_for;
    }
    r.maps_url = original.maps_url;
    r.source_url = original.source_url;
  }
  const name = [null, "hotel_name", "agency_name", "restaurant_name"][i];
  const address = i === 2 ? "base_address" : "address";
  if (name && r[name] === original[name] && oldAddresses.get(r.id)?.test(r[address]))
    r[address] = original[address];
}
export function normalize(raw) {
  return keys.map((key, i) => {
    if (!Array.isArray(raw?.[key])) throw Error("Invalid directory");

    let entries = raw[key];
    // Supply the split card only for catalogs still carrying the old combined stop.
    if (i === 0 && entries.some((r) => r.id === "P02" && /^Kadiam Nurseries/i.test(r.place_name_en) &&
        ["LISTED", "PARTNER"].includes(r.status)) &&
        !entries.some((r) => r.id === "P29" || /kadiy?apulanka.*flower/i.test(r.place_name_en)))
      entries = [...entries, originals[0].get("P29")];
    const rows = entries
      .map((obj) => {
        const r = Object.fromEntries(
          Object.entries(obj).map(([k, v]) => [k, String(v ?? "").trim()]),
        );
        const original = originals[i].get(r.id);
        applyCorrections(r, i, original);
        const title = [
          r.place_name_en,
          r.hotel_name,
          r.agency_name,
          r.restaurant_name,
        ][i];
        const cat =
          [r.category, r.tier, r.service_tier || "Local cab", r.sub_category][
            i
          ] || tabs[i];
        const review =
          i === 0 &&
          /jagganna thota|prabhala teertham/i.test(title) &&
          /jan(?:uary)?\s*15|15\s*jan|pending confirmation/i.test(r.timings);
        const sameHub = original?.location_hub === r.location_hub;
        const place = i === 0 && sameHub ? original : null;
        const food = i === 3 && foods.get(foodName(title || ""));
        // Regional sweets can be featured at different hubs. Venue photos cannot.
        const foodMatch = food && (food.sub_category === "Sweets & Drinks" ||
          food.location_hub === r.location_hub) ? food : null;
        // Discard another listing's bundled photo if a Sheet row was copied.
        const url = cleanUrl(r.image_url, true);
        const supplied = i !== 1 && bundledPaths.has(url) && original?.image_url !== url
          ? "" : url;
        const stalePlace = place && (
          r.id === "P13" ||
          /^\/(?:[PCE]\d+|sweet)\.webp$|^\/images\/(ainavilli-vinayaka|draksharamam-bhimeswara|annavaram-satyanarayana|rose-milk-generated|concert-generated)\./.test(supplied)
        );
        const legacy = (stalePlace ? "" : supplied) ||
          place?.image_url || foodMatch?.image_url || "";
        const local = i >= 2 && businessPhotos[foodMatch?.id || r.id];
        const photo =
          local &&
          local.name === (foodMatch?.restaurant_name || title) &&
          local.hub === r.location_hub &&
          local.tab === key
            ? local
            : null;
        const usingLocal = photo && (!legacy || legacy === photo.path);
        // Never assign a bundled pair to another property reusing a Sheet ID.
        const match = i === 1 && stayPhotos[r.id];
        const base =
          match && match.name === title && match.hub === r.location_hub
            ? "/images/stays/" + match.slug
            : "";
        const exterior =
          i === 1 &&
          (cleanUrl(r.exterior_image_url, true) ||
            (r.room_image_url && legacy !== r.room_image_url && legacy) ||
            (base && base + "-exterior.webp"));
        const room =
          i === 1 &&
          (cleanUrl(r.room_image_url, true) ||
            (legacy !== exterior && legacy) ||
            (base && base + "-room.webp"));
        return {
          ...r,
          ...(place && {
            image_url: legacy,
            secondary_image_url: cleanUrl(r.secondary_image_url, true) ||
              place.secondary_image_url || "",
          }),
          ...(i >= 2 && { image_url: legacy || photo?.path || "" }),
          ...(i === 1 && {
            room_image_url: room,
            exterior_image_url: exterior === room ? "" : exterior,
          }),
          rating: r.rating || r.guide_rating || "",
          reviews_count: r.reviews_count || r.guide_reviews || "",
          partner_perk: i > 0 ? r.partner_perk || "" : "",
          sweet: i === 3 && (foodMatch?.sub_category === "Sweets & Drinks" || /sweet|drink/i.test(cat)),
          title,
          i,
          cat,
          review,
          timings: review
            ? "Kanuma · Jan 16 · Procession unconfirmed"
            : r.timings,
          hub: r.location_hub,
          uid: key + ":" + r.id,
          partner: r.status === "PARTNER",
          wa: i === 1 || i === 2 ? indianWhatsApp(r.whatsapp_number) : "",
          image: room || legacy || exterior || photo?.path || "",
          photoSubject: usingLocal ? photo.subject : "",
          generatedPhoto: !!(usingLocal && photo.generated),
          backupImage: foodMatch?.image_url || photo?.path || place?.image_url || "",
          backupGenerated: !!photo?.generated,
          map: /makemytrip|swiggy|zomato/i.test(r.maps_url) ? "" : cleanUrl(r.maps_url),
        };
      })
      .filter(
        (r) => r.title && r.id && r.hub && (r.partner || r.status === "LISTED"),
      );
    return rows.sort(recommended);
  });
}
const numeric = (x) => Number(String(x ?? "").replaceAll(",", "")) || 0;
export function trustScore(r) {
  return (
    numeric(r.rating) * Math.log10(Math.max(0, numeric(r.reviews_count)) + 10) +
    (indianWhatsApp(r.whatsapp_number) && r.partner_perk ? 0.2 : 0)
  );
}
export function recommended(a, b) {
  return Number(b.partner) - Number(a.partner) || trustScore(b) - trustScore(a);
}
export function sorted(rows, mode) {
  const price = (r) =>
    numeric(r.guide_price || r.indicative_price_inr || r.cost_for_two_inr) ||
    Infinity;
  return [...rows].sort(
    (a, b) =>
      Number(b.partner) - Number(a.partner) ||
      (mode === 1
        ? numeric(b.rating) - numeric(a.rating)
        : mode === 2
          ? price(a) - price(b)
          : 0) ||
      recommended(a, b),
  );
}
export const disclosure =
  "Godavari Sankranti 2027 Guide is an independent local discovery and inquiry website. Bookings, pricing, and payments happen directly between you and the hotel or cab operator. A copy of your inquiry ID is logged to help follow up if a business doesn't respond.";
export function art(r) {
  if (r.i)
    return ["", "stay", "cab", /sweet/i.test(r.cat) ? "sweet" : "food"][r.i];
  const label = r.cat + " " + r.title;
  if (/festival|teertham/i.test(label)) return "festival";
  if (/sweet|food|putha/i.test(label)) return "sweet";
  if (/bridge|landmark/i.test(label)) return "bridge";
  if (/nature|river|backwater|beach|forest/i.test(label)) return "water";
  return /chalukya|stone|pancharama|bikkavolu|mandapalli|draksharamam/i.test(
    label,
  )
    ? "stone"
    : "temple";
}
export function featured(rows) {
  const choices = ["temple", "water", "festival", "stone", "sweet", "bridge"]
    .map((kind) => {
      const matches = rows.filter((r) => art(r) === kind);
      return kind === "temple"
        ? matches.find((r) => r.hub === hubs[1]) || matches[0]
        : kind === "water"
          ? matches.find((r) => /backwater/i.test(r.title)) || matches[0]
          : matches.find((r) => r.image) || matches[0];
    })
    .filter(Boolean);
  return [...new Set([...rows.filter((r) => r.partner), ...choices, ...rows])];
}
export function destination(r) {
  if (r.map) {
    const u = new URL(r.map);
    if (/(^|\.)google\.(com|co\.in)$/.test(u.hostname)) {
      const q =
        u.searchParams.get("destination") ||
        u.searchParams.get("query") ||
        u.searchParams.get("q");
      if (q) return q;
      const match = u.pathname.match(/\/place\/([^/]+)/);
      if (match)
        try {
          return decodeURIComponent(match[1]).replaceAll("+", " ");
        } catch {}
    }
  }
  return r.title + ", " + r.hub + ", Andhra Pradesh";
}
export function route(rows) {
  const params = new URLSearchParams({
    api: "1",
    destination: destination(rows.at(-1)),
  });
  if (rows.length > 1)
    params.set("waypoints", rows.slice(0, -1).map(destination).join("|"));
  return "https://www.google.com/maps/dir/?" + params;
}
// Approximate locality centers only, never used as directions or business pins.
const centers = {
  tapeswaram: [16.86, 81.95],
  lolla: [16.83, 81.76],
  gollavilli: [16.56, 82.12],
  dwarapudi: [16.93, 81.93],
  kadiam: [16.91, 81.82],
  bikkavolu: [16.96, 82.05],
  ryali: [16.77, 81.79],
  atreyapuram: [16.84, 81.79],
  vadapalli: [16.816, 81.812],
  mandapalli: [16.75, 81.89],
  ainavilli: [16.65, 81.98],
  jagganna: [16.64, 81.92],
  appanapalli: [16.55, 81.89],
  dindi: [16.46, 81.79],
  antarvedi: [16.33, 81.73],
  samalkota: [17.05, 82.18],
  draksharamam: [16.79, 82.06],
  pithapuram: [17.12, 82.25],
  annavaram: [17.28, 82.4],
  coringa: [16.82, 82.23],
  dowleswaram: [16.95, 81.77],
  maredumilli: [17.6, 81.71],
  bhimavaram: [16.54, 81.52],
  palakollu: [16.52, 81.73],
  "dwaraka tirumala": [16.95, 81.26],
  ravulapalem: [16.75, 81.84],
  rajahmundry: [17, 81.79],
  kakinada: [16.99, 82.25],
  amalapuram: [16.58, 82.01],
  uppada: [17.09, 82.33],
  kothapeta: [16.72, 81.89],
  ambajipeta: [16.6, 81.94],
  razole: [16.48, 81.84],
  kotipalli: [16.69, 82.05],
  anaparthi: [16.94, 81.95],
  mukteswaram: [16.67, 82.04],
  narasapuram: [16.43, 81.7],
  sakhinetipalli: [16.4, 81.71],
  yanam: [16.73, 82.21],
  eluru: [16.71, 81.1],
  rampachodavaram: [17.44, 81.78],
};
function point(r) {
  const q = destination(r);
  const match =
    r.map?.match(/!3d(-?[\d.]+)!4d(-?[\d.]+)/) ||
    q.match(/^(-?\d+\.?\d*)\s*,\s*(-?\d+\.?\d*)$/);
  if (match && Math.abs(+match[1]) <= 90 && Math.abs(+match[2]) <= 180)
    return [+match[1], +match[2]];
  const label = (r.title + " " + (r.map ? q : "")).toLowerCase();
  const name = Object.keys(centers)
    .filter((k) => label.includes(k))
    .sort((a, b) => label.indexOf(a) - label.indexOf(b))[0];
  return centers[name];
}
export function nearby(base, rows) {
  const p = point(base);
  if (!p) return [];
  const hints = (base.nearby_spots || "")
    .split(/[,;|\n]/)
    .map((x) => x.trim())
    .filter(Boolean);
  const options = rows
    .filter((r) => r.uid !== base.uid)
    .map((r) => ({
      ...r,
      hint: hints.some((h) =>
        r.title.toLowerCase().includes(h.split(" ")[0].toLowerCase()),
      ),
    }));
  // A nearby village can be a stop even without a separate directory listing.
  for (const title of hints) {
    const token = title.toLowerCase().split(" ")[0];
    if (rows.some((r) => r.title.toLowerCase().includes(token))) continue;
    if (Object.hasOwn(centers, title.toLowerCase()))
      options.push({
        title,
        hub: base.hub,
        i: 0,
        uid: "village:" + title,
        cat: "Village",
        hint: true,
        virtual: true,
      });
  }
  return options
    .flatMap((r) => {
      const q = point(r);
      if (!q) return [];
      const rad = Math.PI / 180;
      const a =
        Math.sin(((p[0] - q[0]) * rad) / 2) ** 2 +
        Math.cos(p[0] * rad) *
          Math.cos(q[0] * rad) *
          Math.sin(((p[1] - q[1]) * rad) / 2) ** 2;
      const km = 12742 * Math.asin(Math.sqrt(a));
      return km <= 25 && (!r.virtual || km > 0.1) ? [{ ...r, km }] : [];
    })
    .sort(
      (a, b) =>
        Number(b.hint) - Number(a.hint) ||
        Number(!!a.virtual) - Number(!!b.virtual) ||
        a.km - b.km,
    )
    .slice(0, 3);
}
export const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(
    new Date(),
  );
export const iso = (d) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
export const asDate = (s) => (s ? new Date(s + "T00:00:00") : undefined);
export const pretty = (s) =>
  asDate(s)?.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
export const dateText = (d) =>
  d.start
    ? pretty(d.start) +
      " – " +
      pretty(d.end) +
      ", " +
      d.time +
      " IST" +
      (d.flex ? " (flexible)" : "")
    : "";
export function whatsapp(number, message) {
  return "https://wa.me/" + number + "?text=" + encodeURIComponent(message);
}
