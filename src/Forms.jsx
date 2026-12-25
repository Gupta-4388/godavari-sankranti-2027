import { disclosure } from "./model";
import { useRef, useState } from "react";
import { DayPicker } from "react-day-picker";
import "react-day-picker/style.css";
import {
  ArrowRight,
  Check,
  CalendarDays,
  MessageCircle,
  Clock3,
} from "lucide-react";
import {
  asDate,
  iso,
  today,
  pretty,
  dateText,
  tabs,
  phone,
  whatsapp,
} from "./model";
import { submit, preview, track } from "./data";

export function Dates({ dates, save, stay, cab }) {
  const min = today();
  const [range, pick] = useState(
    dates.start >= min
      ? { from: asDate(dates.start), to: asDate(dates.end) }
      : undefined,
  );
  const [time, setTime] = useState(dates.time || "09:00");
  const [flex, setFlex] = useState(dates.flex ?? false);
  const start = range?.from && iso(range.from),
    end = range?.to && iso(range.to);
  return (
    <div className="stack">
      <h2>{cab ? "Plan your ride" : "Plan your dates"}</h2>
      <div className="flex items-center justify-between gap-2 rounded-xl bg-[#eff6f2] p-3">
        <div>
          <small>{cab ? "Pickup" : "Check-in"}</small>
          <b className="block">{pretty(start) || "Select date"}</b>
        </div>
        <ArrowRight size={16} />
        <div>
          <small>{cab ? "Return" : "Check-out"}</small>
          <b className="block">{pretty(end) || "Select date"}</b>
        </div>
      </div>
      <DayPicker
        mode="range"
        resetOnSelect
        defaultMonth={
          range?.from || asDate(min > "2027-01-14" ? min : "2027-01-14")
        }
        startMonth={asDate(min)}
        disabled={{ before: asDate(min) }}
        selected={range}
        onSelect={pick}
        min={stay ? 1 : 0}
        modifiers={{
          festival: { from: asDate("2027-01-14"), to: asDate("2027-01-17") },
        }}
        modifiersClassNames={{ festival: "festival" }}
      />
      <p className="muted text-center text-sm">
        Jan 14–17 · Sankranti 2027
        {!stay && " · Tap one date twice for a day trip."}
      </p>
      <label className="flex items-center gap-2 font-semibold">
        <Clock3 size={18} /> {cab ? "Pickup" : "Arrival"} time (IST)
        <input
          className="field ml-auto !w-auto"
          type="time"
          value={time}
          onChange={(e) => setTime(e.target.value)}
        />
      </label>
      <label className="line">
        <input
          type="checkbox"
          checked={flex}
          onChange={(e) => setFlex(e.target.checked)}
        />
        My dates are flexible
      </label>
      <button
        className="primary"
        disabled={!end || !time || (stay && start === end)}
        onClick={() => save({ start, end, time, flex })}
      >
        Save dates <Check size={18} />
      </button>
    </div>
  );
}
export function Quote({ row, dates, places, success, busy, setBusy }) {
  const stay = row.i === 1;
  const [start, setStart] = useState(dates.start >= today() ? dates.start : "");
  const [end, setEnd] = useState(dates.end > start && start ? dates.end : "");
  const [days, setDays] = useState(1);
  const [error, setError] = useState("");
  const attempt = useRef({});
  const nights =
    start && end ? (Date.parse(end) - Date.parse(start)) / 86400000 : 0;
  const [te, language] = useState(false),
    [military, format] = useState(false),
    [flex, flexible] = useState(false);
  const [time, timeSet] = useState(dates.time || (stay ? "12:00" : "09:00"));
  const [hour, minute] = time.split(":").map(Number),
    pad = (n) => String(n).padStart(2, "0");
  const clock = military
    ? time
    : (hour % 12 || 12) + ":" + pad(minute) + (hour >= 12 ? " PM" : " AM");
  const displayDate = (value, year = true) =>
    asDate(value).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: year ? "numeric" : undefined,
    });
  const when = start
    ? stay && end
      ? displayDate(start, start.slice(0, 4) !== end.slice(0, 4)) +
        " – " + displayDate(end)
      : displayDate(start)
    : "Choose a date";
  const label = "Send on WhatsApp";
  async function send(e) {
    e.preventDefault();
    if (busy) return;
    const f = Object.fromEntries(new FormData(e.currentTarget));
    const name = f.customer_name.trim();
    if (!name || !/^\d{10}$/.test(f.customer_phone) || !phone(f.customer_phone))
      return setError("Enter your first name and a valid 10-digit number.");
    if (stay && (nights < 1 || +f.guests < +f.rooms))
      return setError("Choose at least one night and one guest per room.");
    if (!stay && (!f.pickup.trim() || !f.route.trim()))
      return setError("Enter your pickup town and destination.");
    const payload = {
      ...f,
      type: "lead",
      owner_email: row.owner_email || "",
      flexible_dates: !!dates.flex,
      check_in_time: flex ? "Flexible" : time,
      arrival_time: flex ? "Flexible" : time,
      notes: stay
        ? f.rooms + " rooms"
        : f.pickup + " → " + f.route + " · " + f.guests + " guests",
      customer_name: name,
      category: tabs[row.i],
      partner_id: row.id,
      partner_name: row.title,
      location_hub: row.hub,
      destination: row.wa,
      check_in_date: start,
      check_out_date: stay ? end : "",
      selected_places: places.map((x) => x.title),
    };
    const body = JSON.stringify(payload);
    if (attempt.current.body !== body)
      attempt.current = { body, id: crypto.randomUUID() };
    const popup = preview ? null : window.open("about:blank", "_blank");
    if (popup) popup.opener = null;
    setBusy(true);
    setError("");
    try {
      const result = preview
        ? { leadId: "GDV-" + String(Date.now()).slice(-3) }
        : await submit({ ...payload, request_id: attempt.current.id });
      const id = "#" + String(result.leadId || result.lead_id || "").replace(/^#/, "");
      if (!/^#GDV-\d{3,}$/.test(id))
        throw Error("No lead ID received. Please retry.");
      const timing = flex ? (te ? "అనుకూల సమయం" : "Flexible") : clock;
      const route = stay ? "" : f.pickup + " → " + f.route;
      const telDate = (s) =>
        asDate(s).toLocaleDateString("te-IN", {
          day: "numeric",
          month: "long",
          year: "numeric",
        });
      const message = (
        te
          ? [
              "నమస్కారం " + row.title + ",",
              "గోదావరి సంక్రాంతి · " + (stay ? "గది కోసం విచారణ" : "వాహనం కోసం విచారణ"),
              "👤 పేరు: " + name,
              "📅 తేదీ: " +
                telDate(start) +
                (stay ? " – " + telDate(end) : "") +
                " · " +
                (flex || military
                  ? timing
                  : (hour < 5
                      ? "రాత్రి "
                      : hour < 12
                        ? "ఉదయం "
                        : hour < 16
                          ? "మధ్యాహ్నం "
                          : hour < 19
                            ? "సాయంత్రం "
                            : "రాత్రి ") +
                    (hour % 12 || 12) +
                    ":" +
                    pad(minute)),
              !stay && "📍 మార్గం: " + route,
              "👥 ప్రయాణికులు: " +
                f.guests +
                " · " +
                (stay
                  ? f.rooms + " గదులు"
                  : days +
                    " రోజులు · " +
                    {
                      Sedan: "సెడాన్",
                      "Innova / SUV": "ఇన్నోవా / ఎస్‌యూవీ",
                      "Bike / Scooty": "బైక్ / స్కూటీ",
                    }[f.vehicle]),
              stay ? "గది అద్దె, లభ్యత తెలియజేయండి." : "దయచేసి ప్రయాణ ఖర్చు తెలియజేయండి.",
              "(Code: " + id + ")",
            ]
          : [
              "Namaskaram " + row.title + ",",
              "New " +
                (stay ? "Room" : "Cab") +
                " Inquiry (Godavari Sankranti):",
              "👤 Name: " + name,
              "📅 Date: " +
                when +
                (stay ? " (" + timing + ")" : " | " + timing),
              !stay && "📍 Route: " + route,
              "👥 People: " + f.guests,
              stay
                ? "Please share room rate & availability."
                : "Please share trip price.",
              "(ID: " + id + ")",
            ]
      )
        .filter(Boolean)
        .join("\n");
      const link = whatsapp(row.wa, message);
      success({
        id,
        link,
        partner: row.title,
        perk: row.partner_perk,
        hub: row.hub,
        i: row.i,
        uid: row.uid,
        call: phone(row.phone) || row.wa,
      });
      if (popup && !popup.closed) popup.location.replace(link);
    } catch (err) {
      popup?.close();
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="stack" onSubmit={send}>
      <h2>{stay ? "Check direct rate" : "Check fare"}</h2>
      <strong>{row.title}</strong>
      {row.partner_perk && <p className="perk">{row.partner_perk}</p>}
      {!stay && (
        <label>
          Pickup Town/Hub
          <input
            className="field"
            name="pickup"
            defaultValue={row.hub.split(" / ")[0]}
            required
            maxLength={80}
          />
        </label>
      )}
      <label>
        {stay ? "Check-in Date" : "Date"}
        <input
          className="field"
          type="date"
          required
          min={today()}
          value={start}
          onChange={(e) => {
            setStart(e.target.value);
            if (!e.target.value || end <= e.target.value) setEnd("");
          }}
        />
      </label>
      {stay ? (
        <>
          <label>
            Check-out Date
            <input
              className="field"
              type="date"
              required
              min={
                start
                  ? new Date(Date.parse(start) + 86400000)
                      .toISOString()
                      .slice(0, 10)
                  : today()
              }
              disabled={!start}
              value={end}
              onChange={(e) => setEnd(e.target.value)}
            />
          </label>

          <fieldset className="grid grid-cols-2 gap-3">
            <legend>Rooms &amp; Guests</legend>
            {["rooms", "guests"].map((k) => (
              <label key={k} className="capitalize">
                {k}
                <input
                  className="field"
                  type="number"
                  name={k}
                  min="1"
                  max="100"
                  defaultValue={k === "rooms" ? 1 : 2}
                  required
                />
              </label>
            ))}
          </fieldset>
        </>
      ) : (
        <>
          <label>
            Route / destination
            <input
              className="field"
              name="route"
              maxLength="180"
              required
              defaultValue={places
                .map((p) => p.title)
                .join(" → ")
                .slice(0, 180)}
            />
          </label>
          <label>
            People
            <input
              className="field"
              name="guests"
              type="number"
              required
              min="1"
              max="100"
              defaultValue="2"
            />
          </label>{" "}
          <label>
            Number of Days
            <input
              className="field"
              name="days"
              type="number"
              min="1"
              max="365"
              value={days}
              onChange={(e) => setDays(e.target.value)}
              required
            />
          </label>
          <label>
            Vehicle Type
            <select
              className="field"
              name="vehicle"
              defaultValue={
                /bike|two.wheeler/i.test(
                  row.title + " " + row.vehicles_and_services,
                )
                  ? "Bike / Scooty"
                  : "Sedan"
              }
            >
              <option>Sedan</option>
              <option>Innova / SUV</option>
              <option>Bike / Scooty</option>
            </select>
          </label>
        </>
      )}
      <div className="selectedDates" aria-live="polite">
        Selected: {when}{" "}
        {start &&
          (stay
            ? end
              ? " · " + nights + (nights === 1 ? " Night" : " Nights")
              : " · Select checkout"
            : " · " + days + (+days === 1 ? " Day" : " Days"))}
      </div>
      <fieldset className="stack">
        <legend>{stay ? "Check-in" : "Pickup"} time · IST</legend>
        <Switch
          labels={["12-Hour (AM/PM)", "24-Hour"]}
          value={military}
          change={format}
        />
        {!flex && (
          <div className="clockRow">
            <select
              className="field"
              aria-label="Hour"
              value={military ? hour : hour % 12 || 12}
              onChange={(e) =>
                timeSet(
                  pad(
                    military
                      ? +e.target.value
                      : (+e.target.value % 12) + (hour >= 12 ? 12 : 0),
                  ) +
                    ":" +
                    pad(minute),
                )
              }
            >
              {Array.from({ length: military ? 24 : 12 }, (_, i) =>
                military ? i : i + 1,
              ).map((h) => (
                <option key={h} value={h}>
                  {pad(h)}
                </option>
              ))}
            </select>
            <select
              className="field"
              aria-label="Minute"
              value={minute}
              onChange={(e) => timeSet(pad(hour) + ":" + pad(e.target.value))}
            >
              {Array.from({ length: 60 }, (_, i) => (
                <option key={i} value={i}>
                  {pad(i)}
                </option>
              ))}
            </select>
            {!military && (
              <select
                className="field"
                aria-label="AM or PM"
                value={hour >= 12 ? "PM" : "AM"}
                onChange={() =>
                  timeSet(pad((hour + 12) % 24) + ":" + pad(minute))
                }
              >
                <option>AM</option>
                <option>PM</option>
              </select>
            )}
          </div>
        )}
        <label>
          <input
            type="checkbox"
            checked={flex}
            onChange={(e) => flexible(e.target.checked)}
          />{" "}
          Flexible on timing
        </label>
      </fieldset>
      <label>
        {stay ? "Traveler First Name" : "First Name"}
        <input
          className="field"
          name="customer_name"
          autoComplete="given-name"
          required
          maxLength="60"
        />
      </label>
      <label>
        {stay ? "10-digit Mobile/WhatsApp Number" : "10-digit Mobile Number"}
        <input
          className="field"
          type="tel"
          name="customer_phone"
          inputMode="numeric"
          pattern="[0-9]{10}"
          maxLength="10"
          required
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <small>
        {preview
          ? "Local preview only. No inquiry will be sent."
          : "Your inquiry is saved and emailed for follow-up."}
      </small>
      <small>{disclosure}</small>
      <Switch labels={["EN", "తెలుగు"]} value={te} change={language} />{" "}
      <button className="primary" disabled={busy}>
        {busy ? "Saving…" : label}
      </button>
    </form>
  );
}

function Switch({ labels, value, change }) {
  return (
    <div className="photoSwitch">
      {labels.map((label, i) => (
        <button
          key={label}
          type="button"
          aria-pressed={value === !!i}
          onClick={() => change(!!i)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
export function Feedback({ topic }) {
  const biz = topic === "List Your Business",
    [result, set] = useState(""),
    [busy, wait] = useState(false);
  const wa = phone(import.meta.env.VITE_GUIDE_WHATSAPP),
    email = import.meta.env.VITE_GUIDE_EMAIL;
  const fields = biz
    ? [
        ["owner_name", "Owner Name"],
        ["owner_phone", "10-digit Phone/WhatsApp", "tel"],
        ["owner_email", "Owner Email", "email"],
        ["business_name", "Business Name"],
        ["category", "Category"],
        ["address", "Location Hub & Address"],
        ["price", "Indicative Price Range"],
        ["highlights", "Key Highlights / #GDV Perk"],
        ["link", "Google Maps/Social Link", "url"],
      ]
    : [
        ["name", "Name"],
        ["contact", "Phone/Email"],
      ];
  async function send(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const p = Object.fromEntries(new FormData(form));
    if (!biz && !/^(?:\d{10}|[^@\s]+@[^@\s]+\.[^@\s]+)$/.test(p.contact.trim()))
      return set("Enter a 10-digit phone number or email.");
    wait(true);
    try {
      const res = await submit({
        ...p,
        type: biz ? "business_request" : "query",
      });
      if (!res.ok) throw Error("Please retry.");
      form.reset();
      set("Thank you. Your message has been received.");
    } catch (err) {
      set(err.message);
    } finally {
      wait(false);
    }
  }
  return (
    <form className="stack" onSubmit={send}>
      <h2>{biz ? topic : "Ask a Question / Report Info"}</h2>
      {!biz && (
        <label>
          Topic
          <select
            className="field"
            name="topic"
            defaultValue={
              topic === "Report Wrong Info"
                ? "Wrong Info / Remove Listing"
                : "Trip / Route Help"
            }
          >
            {[
              "Trip / Route Help",
              "Hotel / Cab Issue",
              "Suggest a Missing Place",
              "Wrong Info / Remove Listing",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      )}
      {fields.map(([k, l, type]) => (
        <label key={k}>
          {l}
          <input
            className="field"
            type={type || "text"}
            name={k}
            required
            maxLength={type === "tel" ? 10 : 260}
            pattern={type === "tel" ? "[0-9]{10}" : undefined}
          />
        </label>
      ))}
      {!biz && (
        <label>
          Message
          <textarea className="field" name="message" required maxLength="900" />
        </label>
      )}
      {biz && <small>{disclosure}</small>}
      <button className="primary" disabled={busy || preview}>
        {preview
          ? "Preview · Sending disabled"
          : busy
            ? "Sending…"
            : biz
              ? "Request listing"
              : "Send question"}
      </button>
      {result && <p role="status">{result}</p>}
      {!biz && (
        <div className="line gap-4">
          {wa && (
            <a className="more" href={whatsapp(wa, "Godavari Sankranti 2027")}>
              WhatsApp
            </a>
          )}
          {email && (
            <a className="more" href={"mailto:" + email}>
              Email
            </a>
          )}
        </div>
      )}
    </form>
  );
}
