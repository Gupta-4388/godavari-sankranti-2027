import { disclosure } from "./model";
import { useEffect, useRef, useState } from "react";
import { DayPicker } from "react-day-picker";
import "react-day-picker/style.css";
import { Check, CalendarDays, MessageCircle } from "lucide-react";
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

export function Dates({ dates, save, cab }) {
  const [start, setStart] = useState(
    dates.start >= today() && dates.start <= lastArrival ? dates.start : "",
  );
  const [dayTrip, setDayTrip] = useState(!!dates.dayTrip);
  const lastDeparture = start === lastArrival ? nextDay(start) : lastArrival;
  const [end, setEnd] = useState(
    start &&
      dates.end <= lastDeparture &&
      dates.end >= (dayTrip ? start : nextDay(start))
      ? dates.end
      : "",
  );
  const [arrival, setArrival] = useState(
    dates.arrival || {
      time: dates.time || "09:00",
      military: false,
      flex: false,
    },
  );
  const [departure, setDeparture] = useState(
    dates.departure || standardCheckout,
  );
  const [flex, setFlex] = useState(!!dates.flex);
  const [step, setStep] = useState(!start ? 1 : !end ? 2 : 0);
  const nights =
    start && end ? (Date.parse(end) - Date.parse(start)) / 86400000 : 0;
  const invalidTime =
    start &&
    start === end &&
    !arrival.flex &&
    !departure.flex &&
    departure.time <= arrival.time;
  const describe = (date, clock) =>
    date
      ? asDate(date).toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
        }) +
        ", " +
        showClock(clock)
      : "Select date";
  return (
    <div className="stack">
      <h2>{cab ? "Plan your ride" : "Plan your dates"}</h2>
      <label className="line">
        <input
          type="checkbox"
          checked={dayTrip}
          onChange={(e) => {
            setDayTrip(e.target.checked);
            if (start) {
              setEnd(e.target.checked ? start : "");
              setStep(2);
            }
          }}
        />{" "}
        Day trip
      </label>
      <StayStep
        planning
        step={1}
        min={today()}
        max={lastArrival}
        date={start}
        value={arrival}
        change={setArrival}
        active={step === 1}
        toggle={() => setStep(step === 1 ? 0 : 1)}
        onDate={(d) => {
          setStart(d);
          if (dayTrip) setEnd(d);
          else if (end <= d || (d !== lastArrival && end > lastArrival))
            setEnd("");
          setStep(2);
        }}
      />
      <StayStep
        planning
        key={start}
        step={2}
        disabled={!start}
        min={start ? (dayTrip ? start : nextDay(start)) : today()}
        max={lastDeparture}
        date={end}
        value={departure}
        change={setDeparture}
        active={!!start && step === 2}
        toggle={() => setStep(step === 2 ? 0 : 2)}
        onDate={(d) => {
          setDayTrip(d === start);
          setEnd(d);
          setStep(0);
        }}
      />

      <label className="line">
        <input
          type="checkbox"
          checked={flex}
          onChange={(e) => setFlex(e.target.checked)}
        />{" "}
        My dates are flexible
      </label>
      <div className="selectedDates" aria-live="polite">
        Check-in: {describe(start, arrival)} → Check-out:{" "}
        {describe(end, departure)}
        {end &&
          (nights
            ? " · " + nights + (nights === 1 ? " Night" : " Nights")
            : " · Day trip")}
        {invalidTime && (
          <p role="alert">Choose a later check-out time or select Flexible.</p>
        )}
      </div>
      <button
        className="primary"
        disabled={!start || !end || invalidTime || (!dayTrip && nights < 1)}
        onClick={() =>
          save({
            start,
            end,
            time: arrival.time,
            arrival,
            departure,
            flex,
            dayTrip: start === end,
          })
        }
      >
        Save dates <Check size={18} />
      </button>
    </div>
  );
}
const standardCheckout = { time: "11:00", military: false, flex: false };
const lastArrival = "2027-02-28";
const festival = { from: asDate("2027-01-14"), to: asDate("2027-01-17") };
const nextDay = (date) =>
  new Date(Date.parse(date) + 86400000).toISOString().slice(0, 10);
const pad = (n) => String(n).padStart(2, "0");
function showClock({ time, military, flex }, te = false) {
  if (flex) return te ? "అనుకూల సమయం" : "Flexible";
  if (military) return time;
  const [hour, minute] = time.split(":").map(Number);
  const text = (hour % 12 || 12) + ":" + pad(minute);
  if (!te) return text + (hour >= 12 ? " PM" : " AM");
  return (
    (hour < 5
      ? "రాత్రి "
      : hour < 12
        ? "ఉదయం "
        : hour < 16
          ? "మధ్యాహ్నం "
          : hour < 19
            ? "సాయంత్రం "
            : "రాత్రి ") + text
  );
}
function TimePicker({ label, value, change }) {
  const { time, military, flex } = value;
  const [hour, minute] = time.split(":").map(Number);
  const timeSet = (time) => change({ ...value, time });
  const flexible = (flex) => change({ ...value, flex });
  const format = (military) => change({ ...value, military });
  return (
    <fieldset className="stack">
      <legend>{label} time · IST</legend>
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
  );
}

function StayStep({
  planning = false,
  step,
  date,
  min,
  max,
  onDate,
  active,
  toggle,
  value,
  change,
  disabled,
}) {
  const label = step === 1 ? "Check-in" : "Check-out";
  return (
    <fieldset
      disabled={disabled}
      className={"stayStep stack" + (active ? " active" : "")}
    >
      <legend>
        {step} · {label}
      </legend>
      <button
        className="field stepDate"
        type="button"
        aria-expanded={active}
        onClick={toggle}
      >
        <CalendarDays size={17} />
        {date
          ? pretty(date)
          : disabled
            ? "Choose check-in first"
            : "Select " + label.toLowerCase() + " date *"}
      </button>
      {active && (
        <DayPicker
          mode="single"
          required
          selected={asDate(date)}
          startMonth={asDate(min)}
          endMonth={asDate(max)}
          defaultMonth={asDate(date || min)}
          disabled={[{ before: asDate(min) }, { after: asDate(max) }]}
          modifiers={{
            festival: planning
              ? { ...festival, from: asDate("2027-01-13") }
              : festival,
          }}
          modifiersClassNames={{ festival: "festival" }}
          onSelect={(d) => d && onDate(iso(d))}
        />
      )}
      {planning && step === 2 && !disabled && (
        <button
          type="button"
          className="secondary"
          onClick={() => change(standardCheckout)}
        >
          Standard 11:00 AM
        </button>
      )}
      {!disabled && <TimePicker label={label} value={value} change={change} />}
    </fieldset>
  );
}

export function Quote({ row, dates, places, success, busy, setBusy }) {
  const stay = row.i === 1;
  const [start, setStart] = useState(
    dates.start >= today() && (!stay || dates.start <= lastArrival)
      ? dates.start
      : "",
  );
  const lastDeparture = start === lastArrival ? nextDay(start) : lastArrival;
  const [end, setEnd] = useState(
    start && dates.end > start && dates.end <= lastDeparture ? dates.end : "",
  );
  const plannedRide = !stay && !!start && !!dates.departure;
  const [days, setDays] = useState(
    plannedRide
      ? 1 + (Date.parse(dates.end) - Date.parse(start)) / 86400000
      : 1,
  );
  const returnDate =
    plannedRide && days > 0 && days <= 365
      ? new Date(Date.parse(start) + (days - 1) * 86400000)
          .toISOString()
          .slice(0, 10)
      : "";
  const [error, setError] = useState("");
  const attempt = useRef({});
  const nights =
    start && end ? (Date.parse(end) - Date.parse(start)) / 86400000 : 0;
  const [te, language] = useState(false);
  const [arrival, setArrival] = useState(
    dates.arrival || {
      time: dates.time || (stay ? "12:00" : "09:00"),
      military: false,
      flex: false,
    },
  );
  const [departure, setDeparture] = useState(
    dates.departure || {
      time: "11:00",
      military: false,
      flex: false,
    },
  );
  const [step, setStep] = useState(!start ? 1 : !end ? 2 : 0);
  const { time, flex } = arrival;
  const displayDate = (value, year = true) =>
    asDate(value).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: year ? "numeric" : undefined,
    });
  const when = start
    ? stay && end
      ? displayDate(start, start.slice(0, 4) !== end.slice(0, 4)) +
        " – " +
        displayDate(end)
      : displayDate(start)
    : "Choose a date";
  const staySummary =
    "Check-in: " +
    (start
      ? displayDate(start, false) + ", " + showClock(arrival)
      : "Select date") +
    " → Check-out: " +
    (end
      ? displayDate(end, false) + ", " + showClock(departure)
      : "Select date") +
    (nights ? " · " + nights + (nights === 1 ? " Night" : " Nights") : "");
  const rideSummary = returnDate
    ? "Pickup: " +
      displayDate(start) +
      ", " +
      showClock(arrival) +
      " → Return: " +
      displayDate(returnDate) +
      ", " +
      showClock(departure)
    : "";
  const label = "Send on WhatsApp";
  async function send(e) {
    e.preventDefault();
    if (busy) return;
    const f = Object.fromEntries(new FormData(e.currentTarget));
    const name = f.customer_name.trim();
    if (!name || !/^\d{10}$/.test(f.customer_phone) || !phone(f.customer_phone))
      return setError("Enter your first name and a valid 10-digit number.");
    if (
      stay &&
      (!start ||
        start < today() ||
        start > lastArrival ||
        !end ||
        end > lastDeparture ||
        nights < 1 ||
        +f.guests < +f.rooms)
    )
      return setError("Choose at least one night and one guest per room.");
    if (!stay && (!f.pickup.trim() || !f.route.trim()))
      return setError("Enter your pickup town and destination.");
    if (
      returnDate === start &&
      start &&
      !arrival.flex &&
      !departure.flex &&
      departure.time <= arrival.time
    )
      return setError("Return time must be after pickup.");
    const payload = {
      ...f,
      type: "lead",
      owner_email: row.owner_email || "",
      flexible_dates: !!dates.flex,
      check_in_time: flex ? "Flexible" : time,
      ...((stay || plannedRide) && {
        check_out_time: departure.flex ? "Flexible" : departure.time,
      }),
      arrival_time: flex ? "Flexible" : time,
      notes: stay
        ? f.rooms + " rooms · " + staySummary
        : f.pickup +
          " → " +
          f.route +
          " · " +
          f.guests +
          " guests" +
          (rideSummary ? " · " + rideSummary : ""),
      customer_name: name,
      category: tabs[row.i],
      partner_id: row.id,
      partner_name: row.title,
      location_hub: row.hub,
      destination: row.wa,
      check_in_date: start,
      check_out_date: stay ? end : returnDate,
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
      const id =
        "#" + String(result.leadId || result.lead_id || "").replace(/^#/, "");
      if (!/^#GDV-\d{3,}$/.test(id))
        throw Error("No lead ID received. Please retry.");
      const timing = showClock(arrival, te);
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
              "📅 " +
                (stay ? "రాక: " : "తేదీ: ") +
                telDate(start) +
                " · " +
                timing +
                (stay || returnDate
                  ? " → బయలుదేరు సమయం: " +
                    telDate(stay ? end : returnDate) +
                    " · " +
                    showClock(departure, true)
                  : ""),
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
              stay
                ? "📅 " + staySummary
                : rideSummary
                  ? "📅 " + rideSummary
                  : "📅 Date: " + when + " | " + timing,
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
          Pickup Town/Hub *
          <input
            className="field"
            name="pickup"
            defaultValue={row.hub.split(" / ")[0]}
            required
            maxLength={80}
          />
        </label>
      )}
      {!stay && (
        <label>
          Date *
          <input
            className="field"
            type="date"
            required
            min={today()}
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
      )}
      {stay ? (
        <>
          <StayStep
            step={1}
            min={today()}
            max={lastArrival}
            date={start}
            value={arrival}
            change={setArrival}
            active={step === 1}
            toggle={() => setStep(step === 1 ? 0 : 1)}
            onDate={(d) => {
              setStart(d);
              if (end <= d || (d !== lastArrival && end > lastArrival))
                setEnd("");
              setStep(2);
            }}
          />
          <StayStep
            key={start}
            step={2}
            disabled={!start}
            min={start ? nextDay(start) : today()}
            max={lastDeparture}
            date={end}
            value={departure}
            change={setDeparture}
            active={!!start && step === 2}
            toggle={() => setStep(step === 2 ? 0 : 2)}
            onDate={(d) => {
              setEnd(d);
              setStep(0);
            }}
          />
          <div className="selectedDates" aria-live="polite">
            {staySummary}
          </div>
          <fieldset className="grid grid-cols-2 gap-3">
            <legend>Rooms &amp; Guests</legend>
            {["rooms", "guests"].map((k) => (
              <label key={k} className="capitalize">
                {k} *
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
            Route / destination *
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
            People *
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
            Number of Days *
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
      {!stay && (
        <div className="selectedDates" aria-live="polite">
          Selected: {rideSummary || when}
          {start && " · " + days + (+days === 1 ? " Day" : " Days")}
        </div>
      )}
      {!stay && (
        <TimePicker label="Pickup" value={arrival} change={setArrival} />
      )}
      {plannedRide && (
        <TimePicker label="Return" value={departure} change={setDeparture} />
      )}
      <label>
        {stay ? "Traveler First Name" : "First Name"} *
        <input
          className="field"
          name="customer_name"
          autoComplete="given-name"
          required
          maxLength="60"
        />
      </label>
      <label>
        {stay ? "10-digit Mobile/WhatsApp Number" : "10-digit Mobile Number"} *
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
          lang={label === "తెలుగు" ? "te" : undefined}
          className={label === "తెలుగు" ? "te" : undefined}
          aria-pressed={value === !!i}
          onClick={() => change(!!i)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
const creatorTopic = "Contact Website Creator / Custom Service";
export function Feedback({ topic, creatorRequest }) {
  const initial =
    topic === "Report Wrong Info"
      ? "Wrong Info / Remove Listing"
      : "Trip / Route Help";
  const [choice, choose] = useState(initial);
  const [category, selectCategory] = useState("");
  const topicRef = useRef(null);
  useEffect(() => {
    if (!creatorRequest) return;
    choose(creatorTopic);
    topicRef.current?.focus({ preventScroll: true });
    topicRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [creatorRequest]);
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
        ["contact", "Phone Number", "tel"],
        ["email", "Email (optional)", "email"],
      ];
  async function send(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const p = Object.fromEntries(new FormData(form));
    if (biz && category === "Other") {
      p.category = p.customCategory.trim();
      if (!p.category) return set("Specify your business category.");
      delete p.customCategory;
    }
    if (!biz) {
      if (!/^[0-9]{10}$/.test(p.contact))
        return set("Enter a 10-digit phone number.");
      if (choice === "Other" && !p.customTopic.trim())
        return set("Please specify your topic.");
      if (!p.message.trim()) return set("Enter a message.");
      p.message = [
        p.email && "Email: " + p.email,
        p.customTopic && "Topic: " + p.customTopic.trim(),
        p.service && "Service: " + p.service,
        p.message.trim(),
      ]
        .filter(Boolean)
        .join("\n");
      if (p.message.length > 900)
        return set(
          "Shorten your message by " +
            (p.message.length - 900) +
            " characters.",
        );
      delete p.email;
      delete p.customTopic;
      delete p.service;
    }
    wait(true);
    try {
      const res = await submit({
        ...p,
        type: biz ? "business_request" : "query",
      });
      if (!res.ok) throw Error("Please retry.");
      form.reset();
      choose(initial);
      selectCategory("");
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
          Topic *
          <select
            required
            className="field topicSelect"
            name="topic"
            ref={topicRef}
            value={choice}
            onChange={(e) => choose(e.target.value)}
          >
            {[
              "Trip / Route Help",
              "Hotel / Cab Issue",
              "Suggest a Missing Place",
              "Wrong Info / Remove Listing",
              "Other",
              creatorTopic,
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      )}
      {!biz && choice === "Other" && (
        <label>
          Please specify your topic *
          <input
            className="field"
            name="customTopic"
            required
            maxLength={120}
          />
        </label>
      )}
      {!biz && choice === creatorTopic && (
        <label>
          Service *
          <select
            className="field topicSelect"
            name="service"
            required
            defaultValue=""
          >
            <option disabled value="">
              Choose a service
            </option>
            {[
              "Build a Website",
              "Business Promotion / Ad",
              "Partnership / Listing",
              "Other",
            ].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
      )}
      {fields.map(([k, l, type]) =>
        k === "category" ? (
          <div key={k} className="stack">
            <label>
              Category *
              <select
                className="field topicSelect"
                name="category"
                value={category}
                required
                onChange={(e) => selectCategory(e.target.value)}
              >
                <option disabled value="">
                  Choose a category
                </option>
                {[
                  "Stay / Hotel",
                  "Cab / Bike Rental",
                  "Restaurant / Cafe",
                  "Sweets & Local Shop",
                  "Tour / Boat Operator",
                  "Other",
                ].map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            {category === "Other" && (
              <label>
                Specify your business category *
                <input
                  className="field"
                  name="customCategory"
                  required
                  maxLength={120}
                />
              </label>
            )}
          </div>
        ) : (
          <label key={k}>
            {l}
            {k !== "email" && " *"}
            <input
              placeholder={
                {
                  name: "Your name",
                  contact: "10-digit WhatsApp / mobile number",
                  email: "you@example.com (optional)",
                }[k]
              }
              className="field"
              type={type || "text"}
              name={k}
              required={k !== "email"}
              maxLength={type === "tel" ? 10 : 260}
              pattern={type === "tel" ? "[0-9]{10}" : undefined}
            />
          </label>
        ),
      )}
      {!biz && (
        <label>
          Message *
          <textarea
            className="field"
            name="message"
            placeholder="Tell us your travel dates, route, or correction..."
            required
            maxLength="900"
          />
        </label>
      )}
      {biz && <small>{disclosure}</small>}
      <button className="primary" disabled={busy || preview}>
        {preview
          ? biz
            ? "Preview · Sending disabled"
            : "Send question (preview only)"
          : busy
            ? "Sending…"
            : biz
              ? "Request listing"
              : "Send question"}
      </button>
      {!biz && <small>We usually reply within 24 hours.</small>}
      {result && <p role="status">{result}</p>}
      {!biz && (
        <div className="line gap-4">
          {wa && choice !== creatorTopic && (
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
