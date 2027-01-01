import { sorted, disclosure } from "./model";
import { Actions, Visual, StayPhotos, bike } from "./Actions";
import { StrictMode, Suspense, lazy, useState, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Banknote,
  BedDouble,
  Bookmark,
  Bike,
  CalendarDays,
  CarFront,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  Compass,
  Gift,
  Landmark,
  Leaf,
  MapPin,
  MapPinned,
  MessageCircle,
  Navigation,
  Plane,
  Route,
  Search,
  Share2,
  Star,
  Sun,
  TrainFront,
  Trash2,
  Utensils,
  Waves,
  X,
  Flower2,
  CircleAlert,
} from "lucide-react";
import {
  days,
  hubs,
  trains,
  tabs,
  nearby,
  featured,
  dateText,
  today,
  phone,
  whatsapp,
  route,
  cleanUrl,
} from "./model";
import { useStored, useDirectory, preview, track } from "./data";
import "@fontsource/noto-sans-telugu/telugu-400.css";
import "./style.css";
const forms = (name) =>
  lazy(() => import("./Forms").then((m) => ({ default: m[name] })));
const Dates = forms("Dates"),
  Quote = forms("Quote"),
  Feedback = forms("Feedback");
const icons = [Landmark, BedDouble, CarFront, Utensils];
const all = "All Godavari";
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
const tabNames = tabs.map(slug);
const initial = new URLSearchParams(window.location.search);
const startTab = Math.max(0, tabNames.indexOf(initial.get("tab")?.toLowerCase()));
const startHub = hubs.find((h) =>
  [h, ...h.split(" / ")].some((name) => slug(name) === initial.get("hub")?.toLowerCase())
);
const nameOf = (hub) => hub.split(" / ")[0];
const groups = [
  "All",
  "Temples",
  "Nature",
  "Festivals",
  "Culture",
  "Landmarks",
  "With friends",
];
const group = (r) =>
  /festival/i.test(r.cat)
    ? 3
    : /nature/i.test(r.cat)
      ? 2
      : /temple/i.test(r.cat)
        ? 1
        : /culture|food/i.test(r.cat)
          ? 4
          : 5;
const labels = ["Place", "Temple", "Nature", "Festival", "Culture", "Landmark"];
const match = (r, v) =>
  [
    r.title,
    r.hub,
    r.place_name_te,
    r.restaurant_name_te,
    r.cat,
    r.famous_for,
    r.vehicles_and_services,
  ]
    .join(" ")
    .toLowerCase()
    .includes(v.toLowerCase().trim());

function Modal({ close, children, busy }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      el.close();
      document.body.style.overflow = "";
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label="Godavari trip planner"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      onClick={(e) => {
        if (e.target === ref.current && !busy) close();
      }}
    >
      <div className="sheet">
        <div className="closeAnchor">
          <button
            className="icon close"
            aria-label="Close"
            disabled={busy}
            onClick={close}
          >
            <X size={20} />
          </button>
        </div>
        <Suspense fallback={<p className="p-8">Loading…</p>}>
          {children}
        </Suspense>
      </div>
    </dialog>
  );
}
function Brand() {
  return (
    <a className="brand" href="/" aria-label="Godavari Guide home">
      <img width="48" height="48" src="/images/godavari-logo.webp" alt="" />
      <span>
        Godavari <span>Guide</span>
      </span>
    </a>
  );
}
function Header({ hub, select, open, total, query, search, results, detail }) {
  const [menu, show] = useState("");
  const ref = useRef();
  useEffect(() => {
    const click = (e) => {
      if (!ref.current?.contains(e.target)) show("");
    };
    const escape = (e) => {
      if (e.key === "Escape") show("");
    };
    document.addEventListener("pointerdown", click);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", click);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  return (
    <header>
      <div className="wrap top" ref={ref}>
        <Brand />
        <div className="location relative">
          <button
            className="hubBtn"
            aria-expanded={menu === "hubs"}
            onClick={() => show(menu === "hubs" ? "" : "hubs")}
          >
            <MapPin size={21} className="accent" />
            <span className="truncate">{nameOf(hub)}</span>
            <ChevronDown size={17} />
          </button>
          {menu === "hubs" && (
            <div className="dropdown">
              <small>Choose a location</small>
              {[all, ...hubs].map((h) => (
                <button
                  key={h}
                  onClick={() => {
                    select(h);
                    show("");
                  }}
                >
                  <MapPin size={16} />
                  {h}
                  {hub === h && <Check className="ml-auto" size={17} />}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="searchbox relative">
          <Search size={20} />
          <input
            aria-label="Search all hubs"
            placeholder={
              window.matchMedia("(max-width: 539px)").matches
                ? "Search…"
                : "Search places, stays, cabs, food…"
            }
            value={query}
            onFocus={() => show("search")}
            onChange={(e) => {
              search(e.target.value);
              show("search");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                show("");
                e.currentTarget.blur();
              }
            }}
          />
          {query && (
            <button
              aria-label="Clear search"
              onClick={() => {
                search("");
                show("");
              }}
            >
              <X size={19} />
            </button>
          )}
          {menu === "search" && query.trim() && (
            <div className="dropdown">
              <small>Across all six hubs</small>
              {results.length ? (
                results.slice(0, 6).map((r) => (
                  <button
                    key={r.uid}
                    onClick={() => {
                      show("");
                      detail(r);
                    }}
                  >
                    <MapPin size={16} />
                    <span>
                      {r.title}
                      <small className="block">
                        {tabs[r.i]} · {r.hub}
                      </small>
                    </span>
                  </button>
                ))
              ) : (
                <div className="p-3">
                  <p role="status">No matching places or stays found</p>
                  <button
                    type="button"
                    onClick={() => {
                      search("");
                      show("");
                    }}
                  >
                    Clear search
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
        <button
          className="tripBtn"
          onClick={() => {
            show("");
            open("trip");
          }}
        >
          <Bookmark size={19} /> My Trip <span>{total}</span>
        </button>
      </div>
      <div className="wrap businessLink">
        <button onClick={() => open("List Your Business")}>
          List Your Business
        </button>
      </div>
    </header>
  );
}
function Banner({ open }) {
  return (
    <section className="hero">
      <img src="/hero.webp" fetchPriority="high" alt="" />
      <div className="heroContent">
        <button className="eyebrow" onClick={() => open("guide")}>
          <Sun size={19} />
          Godavari Sankranti 2027
          <ChevronRight size={16} />
        </button>
        <h1>Pick your Godavari spots. We sort the stays, rides, and routes.</h1>
        <p lang="te" className="guideTe te">
          గోదావరికి రావడం గొప్ప కాదు బాబు… గోదావరిని చూసి, రుచి చూసి వెళ్లడమే అసలు కిక్కు!
        </p>
        <div className="days">
          {days.map(([name], i) => (
            <button onClick={() => open("guide")} key={name}>
              <b>Jan {14 + i}</b>
              <span>{name}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
const Picture = Visual;
function Maps({ row }) {
  return (
    <a
      className="map"
      href={route([row])}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => track("maps", tabs[row.i])}
    >
      <Navigation size={16} /> {row.i === 3 ? "Directions" : "Google Maps"}
    </a>
  );
}
function Perk({ r }) {
  return (
    (r.partner || r.partner_perk) && (
      <div className="pick">
        {r.partner && <b>Top Pick</b>}
        {r.partner_perk && <span className="offer">🏷️ {r.partner_perk}</span>}
      </div>
    )
  );
}
function Info({ r }) {
  const cost =
    r.guide_price || (r.i === 1 ? r.indicative_price_inr : r.cost_for_two_inr);
  return (
    <>
      {(r.place_name_te || r.restaurant_name_te) && (
        <p className="te" lang="te">
          {r.place_name_te || r.restaurant_name_te}
        </p>
      )}
      {r.i !== 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {r.rating && (
            <span className="line font-bold">
              <Star size={16} fill="#f7aa24" color="#f7aa24" />
              {r.rating}
              {r.reviews_count && <small>({r.reviews_count})</small>}
            </span>
          )}
          {cost && (
            <b>
              ₹{cost.replace(/^₹/, "")}{" "}
              {r.i === 1
                ? "/ night"
                : r.i === 2
                  ? "indicative fare"
                  : "for two"}
            </b>
          )}
        </div>
      )}
      {(cost || r.rating) && (
        <small className="credit">
          Directory · {r.checked_on || "Check with provider"}
          {cost && r.i === 1
            ? " · Sample before tax"
            : cost
              ? " · Estimate"
              : ""}
        </small>
      )}
      {r.i !== 0 && !cost && (
        <small>
          {r.i === 1
            ? "Check rates for your dates"
            : r.i === 2
              ? "Fare on request"
              : "Check menu prices"}
        </small>
      )}
      {(r.timings || r.operating_hours) && (
        <div className="line timing">
          <Clock3 size={16} />
          {(r.timings || r.operating_hours)
            .replaceAll(" - ", "–")
            .replace(", ", " · ")}
        </div>
      )}
      {r.i !== 0 && (
        <p className="muted text-sm">
          {r.facilities ||
            r.vehicles_and_services ||
            r.famous_for ||
            (r.i === 3 &&
              r.photoSubject &&
              (r.generatedPhoto ? "Illustration · " : "Pictured · ") +
                r.photoSubject)}
        </p>
      )}
      {r.nearby_town && (
        <small className="town">Nearby · {r.nearby_town}</small>
      )}
      <Perk r={r} />
    </>
  );
}
function Card({ r, saved, toggle, detail, book, online }) {
  return (
    <article className="card">
      <div className="visual">
        {r.i === 1 ? (
          <StayPhotos key={r.uid} r={r} open={() => detail(r)} />
        ) : (
          <button
            className="absolute inset-0 w-full"
            aria-label={"View " + r.title}
            onClick={() => detail(r)}
          >
            <Picture key={r.image} r={r} />
          </button>
        )}

        <button
          className="icon save"
          aria-label={(saved ? "Remove " : "Save ") + r.title}
          aria-pressed={saved}
          onClick={() => toggle(r)}
        >
          <Bookmark size={20} fill={saved ? "currentColor" : "none"} />
        </button>
      </div>
      <div className="cardBody">
        <div className="line town">
          <MapPin size={15} />
          {r.hub}
        </div>
        <h3>
          <button onClick={() => detail(r)}>{r.title}</button>
        </h3>
        <Info r={r} />
        {r.i !== 0 && (
          <p className="muted text-sm">{r.address || r.base_address}</p>
        )}
        {r.i === 3 && !r.sweet && (
          <small>
            Dine-in · Call restaurant directly for local parcel/delivery
          </small>
        )}
        <div className="actions">
          <Maps row={r} />
          {r.i > 0 && phone(r.phone) && (
            <a className="more line" href={"tel:+" + phone(r.phone)}>
              Call
            </a>
          )}
          {r.i === 3 && !r.sweet && !phone(r.phone) && (
            <button
              disabled
              title="Phone number unavailable"
              className="muted"
              aria-label="Call unavailable"
            >
              Call
            </button>
          )}
          <button className="line more" onClick={() => detail(r)}>
            {r.i === 3 ? "Details / Must-Try" : "Details"}{" "}
            <ArrowRight size={16} />
          </button>
        </div>
        {r.wa && online && (
          <button className="primary" onClick={() => book(r)}>
            <MessageCircle size={18} />
            Check Rates / WhatsApp
          </button>
        )}
      </div>
    </article>
  );
}
function Essentials({ hub }) {
  const idx = hubs.indexOf(hub);
  return (
    <section className="tips">
      <h3 className="line">
        <Compass size={21} /> Traveler essentials
      </h3>
      <div>
        <p>
          <TrainFront />
          {trains[idx] || "Rail hubs · Rajahmundry, Samalkot & Bhimavaram"}
        </p>
        <p>
          <Plane />
          Rajahmundry Airport (RJA)
        </p>
        <p>
          <Banknote />
          Carry cash for village stops
        </p>
        <p>
          <Clock3 />
          Many temples close from 1–4 PM
        </p>
      </div>
    </section>
  );
}
function Detail({
  r,
  dates,
  ridePlan,
  places,
  items,
  add,
  book,
  online,
  toggle,
  plan,
}) {
  const options = nearby(r, places);
  const [unchecked, exclude] = useState([]);
  const selected = options.filter((x) => !unchecked.includes(x.uid));
  const saved = items.some((x) => x.uid === r.uid);
  const source =
    r.i === 0 &&
    !/makemytrip|swiggy|zomato/i.test(r.source_url) &&
    cleanUrl(r.source_url);
  const stops = [r, ...selected];
  return (
    <div className="stack">
      {r.i !== 1 && (
        <div className="modalImage">
          <Picture r={r} />
        </div>
      )}
      <span className="town line">
        <MapPin size={16} />
        {r.hub}
      </span>
      <h2>{r.title}</h2>
      <Info r={r} />
      <p>{r.i === 0 ? r.famous_for : r.address || r.base_address}</p>
      {r.i === 0 && cleanUrl(r.secondary_image_url, true) && (
        <div className="secondaryPhoto">
          <Visual
            r={{
              ...r,
              image: cleanUrl(r.secondary_image_url, true),
              title: "Kukkuteswara Swamy",
            }}
          />
        </div>
      )}
      {r.id === "P22" &&
        r.image === "/images/mahakaleswara-rajahmundry.webp" && (
          <small>
            Radhika41 ·{" "}
            <a href="https://creativecommons.org/licenses/by-sa/4.0/">
              CC BY-SA 4.0
            </a>{" "}
            · Resized
          </small>
        )}
      <Actions r={r} dates={dates} plan={ridePlan} />
      {r.review && (
        <p className="alertNote">
          Traditionally held on Kanuma, January 16 in 2027. Confirm the
          procession date and time locally before traveling.
        </p>
      )}
      {/temple/i.test(r.cat) && (
        <p className="alertNote">
          Afternoon break · Many temples close from 1–4 PM. Check the hours
          above and confirm festival timings locally.
        </p>
      )}
      <div className="flex gap-5 flex-wrap">
        <Maps row={r} />
        {r.i > 0 && phone(r.phone) && (
          <a className="more line" href={"tel:+" + phone(r.phone)}>
            Call
          </a>
        )}
        {source && (
          <a
            className="line text-sm underline"
            href={source}
            target="_blank"
            rel="noreferrer"
          >
            Source <ArrowUpRight size={14} />
          </a>
        )}
      </div>
      {r.i === 0 ? (
        <>
          <div>
            <h3>Nearby places to cover on the same day</h3>
            <p className="muted text-sm">
              Within 25 km · Approximate straight-line distances. Road trips may
              be longer.
            </p>
          </div>
          {options.length ? (
            options.map((x) => (
              <label className="option" key={x.uid}>
                <input
                  type="checkbox"
                  checked={!unchecked.includes(x.uid)}
                  onChange={(e) =>
                    exclude(
                      e.target.checked
                        ? unchecked.filter((v) => v !== x.uid)
                        : [...unchecked, x.uid],
                    )
                  }
                />
                <span>{x.title}</span>
                <small>~{Math.max(1, Math.round(x.km))} km</small>
              </label>
            ))
          ) : (
            <p className="muted">No other mapped stops within 25 km.</p>
          )}
          <a
            href={route(stops)}
            className="line more"
            target="_blank"
            rel="noreferrer"
          >
            <Route size={17} />
            Open route in Google Maps
          </a>
          <button className="secondary" onClick={() => add(stops)}>
            <Bookmark size={17} />
            Add {stops.length === 1 ? "place" : stops.length + " stops"} to My
            Trip
          </button>
          <button className="primary" onClick={() => plan(stops)}>
            Plan Dates / Book Stay or Cab
            <ArrowRight size={17} />
          </button>
        </>
      ) : (
        <>
          <button className="secondary" onClick={() => toggle(r)}>
            {saved ? "Remove from" : "Save to"} My Trip
          </button>
          {r.i === 1 && <StayPhotos key={r.uid} r={r} />}
          {r.wa && online && (
            <button className="primary" onClick={() => book(r)}>
              <MessageCircle size={18} />
              Check Rates / WhatsApp
            </button>
          )}
        </>
      )}
    </div>
  );
}
function Trip({
  items,
  places,
  dates,
  toggle,
  detail,
  plan,
  choose,
  close,
  pass,
}) {
  const link = whatsapp(
    "",
    [
      "My Godavari trip",
      dateText(dates),
      ...items.map((r) => r.title + " · " + r.hub),
      location.origin + "/",
    ]
      .filter(Boolean)
      .join("\n"),
  );
  return (
    <div className="stack">
      <h2>My Trip</h2>
      <button className="secondary" onClick={plan}>
        <CalendarDays size={18} />
        {dateText(dates) || "Plan dates"}
      </button>
      {pass && (
        <div className="perk">
          <b>
            {pass.id} · {pass.partner}
          </b>
          <p>Show this code to your partner. {pass.perk}</p>
        </div>
      )}
      {!items.length && (
        <p>
          Use the bookmark on a card to save it here. Open a place to add nearby
          stops together.
        </p>
      )}
      {items.map((r) => (
        <div key={r.uid} className="option">
          {r.virtual ? (
            <MapPin size={20} />
          ) : (
            <div className="thumb">
              <Picture r={r} />
            </div>
          )}
          {r.virtual ? (
            <a
              className="grow"
              href={route([r])}
              target="_blank"
              rel="noreferrer"
            >
              {r.title}
            </a>
          ) : (
            <button className="text-left grow" onClick={() => detail(r)}>
              {r.title}
              <small className="block">
                {tabs[r.i]} · {r.hub}
              </small>
            </button>
          )}
          <button
            className="icon"
            aria-label={"Remove " + r.title}
            onClick={() => toggle(r)}
          >
            <Trash2 size={18} />
          </button>
        </div>
      ))}
      {Array.from({ length: Math.ceil(places.length / 4) }, (_, i) => (
        <a
          key={i}
          className="line more"
          href={route(places.slice(i * 4, i * 4 + 4))}
          target="_blank"
          rel="noreferrer"
        >
          <Route size={18} />
          Open route in Google Maps{" "}
          {places.length > 4 ? "· Part " + (i + 1) : ""}
        </a>
      ))}
      <div className="grid grid-cols-2 gap-3">
        <button className="secondary" onClick={() => choose(1)}>
          <BedDouble size={18} />
          Find stays
        </button>
        <button className="secondary" onClick={() => choose(2)}>
          <CarFront size={18} />
          Find cabs
        </button>
      </div>
      {items.length || dates.start ? (
        <a
          href={link}
          className="primary"
          onClick={() => track("share_trip", "Trip")}
        >
          <Share2 size={18} />
          Share My Trip on WhatsApp
        </a>
      ) : (
        <button className="primary" onClick={close}>
          Keep exploring
        </button>
      )}
    </div>
  );
}
function Guide() {
  const { rows, state, retry } = useDirectory();
  const [hub, setHub] = useStored("hub", all);
  const [saved, setSaved, failed] = useStored("trip", []);
  const [dates, setDates, dateFailed] = useStored("dates", {});
  const [pass, setPass] = useStored("pass", null);
  const [tab, change] = useState(startTab);
  const [food, setFood] = useState(0),
    [sort, setSort] = useState(0);
  const [filter, filterBy] = useState(0);
  const [query, search] = useState("");
  const [panel, show] = useState(null);
  const [busy, setBusy] = useState(false);
  const [creatorRequest, contactCreator] = useState(0);
  const [ticket, setTicket] = useState(null);
  const [notice, notify] = useState("");
  const list = useRef();
  const data = rows || [[], [], [], []];
  const flat = data.flat();
  const current = flat.find((r) => r.uid === panel?.uid);
  const items = saved
    .map((x) => (x.virtual ? x : flat.find((r) => r.uid === x.uid)))
    .filter(Boolean);
  const places = items.filter((r) => r.i === 0);
  const searching = !!query.trim();
  const results = searching ? flat.filter((r) => match(r, query)) : [];
  const scope = searching
    ? results.filter((r) => r.i === tab)
    : data[tab].filter((r) => hub === all || hub === r.hub);
  const friends = (r) =>
    /^yes|true$/i.test(r.friends) || /dj night|live music/i.test(r.cat);
  const visible =
    tab === 3
      ? scope.filter((r) => !food || (food === 2) === r.sweet)
      : tab !== 0
        ? scope
        : filter === 6
          ? scope.filter(friends)
          : filter
            ? scope.filter((r) => group(r) === filter)
            : scope;
  const cards = sorted(visible, tab === 1 || tab === 3 ? sort : 0);
  const pills = (names, value, set, label) => (
    <div className="filters guidePills" role="group" aria-label={label}>
      {names.map((s, i) => (
        <button key={s} aria-pressed={value === i} onClick={() => set(i)}>
          {s}
        </button>
      ))}
    </div>
  );
  const online = state === "ready";
  const close = () => show(null);
  const open = (type, r, more = {}) => show({ type, uid: r?.uid, ...more });
  const detail = (r) => {
    track("view_listing", tabs[r.i]);
    open("detail", r);
  };
  const choose = (i, h = hub) => {
    setHub(h);
    change(i);
    search("");
    filterBy(0);
    setFood(0);
    setSort(0);
    close();
    track("category", tabs[i]);
    list.current?.scrollIntoView({ block: "start" });
  };
  const book = (r) => open("quote", r);
  const [pending, setPending] = useState(initial.get("item"));
  const item = panel?.type === "detail" ? current : null;
  useEffect(() => {
    if (["tab", "hub", "item"].some((k) => initial.has(k)))
      setHub(startHub || all);
  }, []);
  useEffect(() => {
    if (pending === null || state === "loading" || !rows) return;
    const match = rows[tab].find((r) => r.id === pending);
    setPending(null);
    if (match && !panel) {
      if (hub !== all && match.hub !== hub) setHub(all);
      detail(match);
    } else if (!match) {
      notify("Listing unavailable right now — showing " + tabs[tab] + ".");
    }
  }, [pending, rows, state, tab]);
  useEffect(() => {
    if (pending !== null) return;
    if (panel?.type === "detail" && !item) {
      close();
      notify("Listing unavailable right now — showing " + tabs[tab] + ".");
    }
    const url = new URL(window.location.href);
    const params = url.searchParams;
    params.set("tab", tabNames[item?.i ?? tab]);
    if (hub !== all && (!item || item.hub === hub)) params.set("hub", slug(hub));
    else params.delete("hub");
    if (item) params.set("item", item.id);
    else params.delete("item");
    if (url.href !== window.location.href) window.history.replaceState({}, "", url);
  }, [pending, tab, hub, item?.i, item?.id, item?.hub, panel?.type]);
  const store = (entries) =>
    setSaved((old) => [
      ...old,
      ...entries
        .filter((r) => !old.some((x) => x.uid === r.uid))
        .map((r) => (r.virtual ? r : { uid: r.uid })),
    ]);
  const toggle = (r) => {
    const exists = items.some((x) => x.uid === r.uid);
    if (exists) setSaved((old) => old.filter((x) => x.uid !== r.uid));
    else store([r]);
    if (!panel) notify(exists ? "Removed from My Trip" : "Saved to My Trip");
  };
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => notify(""), 2300);
      return () => clearTimeout(timer);
    }
  }, [notice]);
  useEffect(() => {
    if (rows && state === "ready" && saved.length !== items.length)
      setSaved((old) =>
        old.filter((s) => s.virtual || flat.some((r) => r.uid === s.uid)),
      );
  }, [rows, state, saved.length, items.length]);
  const planner = () => open("dates", null, { hub: places[0]?.hub || hub });
  return (
    <>
      <Header
        hub={hub}
        select={(h) => {
          setHub(h);
          search("");
          filterBy(0);
          setFood(0);
          setSort(0);
        }}
        open={open}
        total={items.length}
        query={query}
        search={(q) => {
          search(q);
          filterBy(0);
          setFood(0);
          setSort(0);
          const hit = flat.find((r) => match(r, q));
          if (q.trim() && hit && !data[tab].some((r) => match(r, q)))
            change(hit.i);
        }}
        results={results}
        detail={detail}
      />
      <main className="wrap">
        <Banner open={open} />
        <div className="navrow" ref={list}>
          <nav aria-label="Categories">
            {tabs.map((name, i) => {
              const Icon = icons[i];
              return (
                <button
                  key={name}
                  aria-pressed={tab === i}
                  onClick={() => {
                    change(i);
                    filterBy(0);
                    setFood(0);
                    setSort(0);
                    track("category", name);
                  }}
                >
                  <Icon size={21} />
                  {name}
                </button>
              );
            })}
          </nav>
          <button className="primary datesBtn" onClick={planner}>
            <CalendarDays size={18} />
            {dates.start ? "Edit dates" : "Plan dates"}
          </button>
        </div>
        {(failed || dateFailed) && (
          <p role="alert">
            Storage is unavailable. Your changes will only last until this page
            closes.
          </p>
        )}
        {state === "offline" && (
          <div className="alertNote my-5 line">
            <CircleAlert size={18} />
            {rows
              ? "Showing saved or bundled listings. Inquiries are paused."
              : "The live directory could not be loaded."}
            <button onClick={retry} className="font-bold underline">
              Retry
            </button>
          </div>
        )}
        <div className="listHeading">
          <h2>
            {searching
              ? "Search results"
              : hub === all
                ? [
                    "Places to explore",
                    "Places to stay",
                    "Cabs & rentals",
                    "Food highlights",
                  ][tab]
                : tabs[tab] + " in " + nameOf(hub)}
            {rows && <span>{cards.length}</span>}
          </h2>
          {tab === 0 && scope.length > 0 && (
            <div className="filters" aria-label="Filter places">
              {groups.map(
                (s, i) =>
                  (!i ||
                    (i === 6
                      ? scope.some(friends)
                      : scope.some((r) => group(r) === i))) && (
                    <button
                      key={i}
                      onClick={() => filterBy(i)}
                      aria-pressed={i === filter}
                    >
                      {s}
                    </button>
                  ),
              )}
            </div>
          )}
        </div>
        {tab === 3 &&
          pills(
            ["All", "Restaurants", "Sweets & Drinks"],
            food,
            setFood,
            "Food type",
          )}
        {(tab === 1 || tab === 3) &&
          pills(
            ["Recommended", "Top Rated", "Budget First"],
            sort,
            setSort,
            "Sort listings",
          )}
        {tab === 0 && filter === 6 && (
          <section className="together">
            <h3>Out with friends</h3>
            <p>
              Explore the river, share local treats or catch a festival
              performance. Check evening programs with the venue before setting
              out.
            </p>
            <a
              className="more"
              href="https://www.google.com/search?q=Sankranti+2027+DJ+night+Rajahmundry+Kakinada+Bhimavaram+events"
              target="_blank"
              rel="noreferrer"
            >
              Look for live music & DJ nights ↗
            </a>
          </section>
        )}
        {!rows && state === "loading" ? (
          <div className="gridCards" role="status">
            {[1, 2, 3].map((x) => (
              <div key={x} className="skeleton">
                Loading guide…
              </div>
            ))}
          </div>
        ) : cards.length ? (
          <div className="gridCards">
            {cards.map((r) => (
              <Card
                key={r.uid}
                r={r}
                saved={items.some((x) => x.uid === r.uid)}
                {...{ toggle, detail, book, online }}
              />
            ))}
          </div>
        ) : (
          rows && (
            <div className="empty stack">
              <MapPinned size={32} />
              <h3>
                {searching
                  ? "No matching places or stays found"
                  : "No " + tabs[tab].toLowerCase() + " listed here yet"}
              </h3>
              <button
                type="button"
                className="secondary"
                onClick={() => (searching ? search("") : choose(tab, all))}
              >
                {searching ? "Clear search" : "Browse all hubs"}
              </button>
            </div>
          )
        )}
        <Essentials hub={hub} />
        <section className="help">
          <h2>Planning your visit</h2>
          {[
            [
              "How do I book directly?",
              "Pick a stay or cab, fill in your dates, and send the pre-filled WhatsApp message directly to the owner.",
            ],
            [
              "Do I pay an advance here?",
              "No. We don't collect payments. Confirm pricing and booking terms directly with the business.",
            ],
            [
              "Can I rely on Uber or Ola in Konaseema?",
              "Rarely in villages. Book a local cab ahead of time, especially during Sankranti.",
            ],
            [
              "What if my hotel is busy?",
              "After 15 minutes, call reception or choose another nearby stay on the confirmation screen.",
            ],
            [
              "How do I plan a route from my hub?",
              "Choose a hub, save stops to My Trip, then open the route in Google Maps.",
            ],
          ].map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
          <Suspense fallback={null}>
            <Feedback
              topic="Ask a Question / Report Info"
              creatorRequest={creatorRequest}
            />
          </Suspense>
        </section>
      </main>
      <footer>
        <div className="wrap">
          <div className="footrow">
            <Brand />
            <button onClick={() => open("List Your Business")}>
              List Your Business
            </button>
            <button onClick={() => open("Report Wrong Info")}>
              Report Wrong Info
            </button>
          </div>
          <div className="creatorCredit">
            <span>
              Built by Gupta · Want a similar website, business promotion, or
              partnership?
            </span>
            <button
              className="secondary"
              onClick={() => contactCreator((n) => n + 1)}
            >
              Contact Website Creator
            </button>
          </div>
          <p className="disclaimer">{disclosure}</p>
          {preview && (
            <p className="mt-2 font-bold">
              Preview directory · No messages are sent.
            </p>
          )}
        </div>
      </footer>
      {notice && !panel && (
        <div role="status" className="toast">
          <Check size={18} />
          {notice}
        </div>
      )}
      {panel && (
        <Modal key={panel.type} busy={busy} close={close}>
          {panel.uid &&
          (!current ||
            (["quote", "dates"].includes(panel.type) &&
              (!current.wa || !online))) ? (
            <p className="p-5">
              This listing or inquiry is unavailable. Reconnect and check the
              latest directory.
            </p>
          ) : panel.type === "guide" ? (
            <div className="stack">
              <h2>Sankranti 2027</h2>
              {days.map(([day, desc], i) => (
                <div key={day}>
                  <h3>
                    Jan {14 + i} · {day}
                  </h3>
                  <p className="muted">{desc}</p>
                </div>
              ))}
              <button className="primary" onClick={planner}>
                Plan dates <ArrowRight size={17} />
              </button>
            </div>
          ) : panel.type === "trip" ? (
            <Trip
              {...{ items, places, dates, toggle, detail, close, pass }}
              plan={planner}
              choose={(i) => choose(i, places[0]?.hub || hub)}
            />
          ) : panel.type === "detail" ? (
            <Detail
              dates={dates}
              ridePlan={() => open("dates", null, { ride: current.uid })}
              r={current}
              places={data[0]}
              {...{ items, toggle, book, online }}
              add={(stops) => {
                store(stops);
                open("trip");
              }}
              plan={(stops) => {
                store(stops);
                open("dates", null, { hub: current.hub });
              }}
            />
          ) : panel.type === "dates" ? (
            <Dates
              dates={dates}
              cab={current?.i === 2 || !!panel.ride || (!current && tab === 2)}
              stay={current?.i === 1 || (!current && !panel.ride && tab === 1)}
              save={(d) => {
                setDates(d);
                if (panel.ride)
                  return show({ type: "detail", uid: panel.ride });
                current
                  ? open("quote", current)
                  : open("choose", null, { hub: panel.hub });
              }}
            />
          ) : panel.type === "choose" ? (
            <div className="stack">
              <h2>Dates saved</h2>
              <p>{dateText(dates)}</p>
              <b>{panel.hub}</b>
              <button className="primary" onClick={() => choose(1, panel.hub)}>
                <BedDouble size={20} />
                Find stays
              </button>
              <button className="primary" onClick={() => choose(2, panel.hub)}>
                <CarFront size={20} />
                Find cabs
              </button>
              <button className="secondary" onClick={() => open("trip")}>
                View My Trip
              </button>
            </div>
          ) : panel.type === "quote" ? (
            <Quote
              row={current}
              {...{ dates, places, busy, setBusy }}
              edit={() => open("dates", current)}
              success={(t) => {
                setPass({ id: t.id, partner: t.partner, perk: t.perk });
                setTicket(t);
                open("ticket");
              }}
            />
          ) : panel.type === "ticket" ? (
            <div className="stack">
              <h2>{ticket.id}</h2>
              <b>{ticket.partner}</b>
              <p>
                {preview
                  ? "Preview only · No lead sent."
                  : "Inquiry saved. Send the message in WhatsApp to request confirmation."}
              </p>
              {!preview && (
                <a
                  className="primary"
                  href={ticket.link}
                  target="_blank"
                  rel="noreferrer"
                >
                  Continue to WhatsApp
                </a>
              )}
              <p>No reply in 15 mins?</p>
              <button
                className="secondary"
                onClick={() => {
                  const next = data[ticket.i].find(
                    (x) => x.hub === ticket.hub && x.uid !== ticket.uid,
                  );
                  next ? detail(next) : choose(ticket.i, all);
                }}
              >
                {ticket.i === 1
                  ? "View another nearby stay"
                  : "View another agency"}
              </button>
              <a className="secondary" href={"tel:+" + ticket.call}>
                {ticket.i === 1 ? "Call Reception" : "Call Agency"}
              </a>
            </div>
          ) : (
            <Feedback topic={panel.type} />
          )}
        </Modal>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Guide />
  </StrictMode>,
);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  window.addEventListener("load", () =>
    navigator.serviceWorker.register("/sw.js").catch(() => {}),
  );
