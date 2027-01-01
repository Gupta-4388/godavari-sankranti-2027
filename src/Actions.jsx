import { useState } from "react";
import {
  Bike,
  CarFront,
  BedDouble,
  MapPin,
  Utensils,
  ExternalLink,
  CalendarDays,
} from "lucide-react";
import { cleanUrl, phone, dateText } from "./model";
import credits from "./credits.json";

export const bike = (r) =>
  /bike|two.wheeler/i.test(r.title + " " + r.vehicles_and_services);
export function Visual({ r, onFailure, alt = r.title }) {
  const [failed, fail] = useState([]);
  const backup = failed.includes(r.image);
  const image = backup ? r.backupImage : r.image;
  const generated = backup ? r.backupGenerated : r.generatedPhoto;
  if (image && !failed.includes(image))
    return (
      <span className="smartMedia">
        <img aria-hidden="true" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="ambientPhoto" src={image} alt="" />
        <img
          className="photo"
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          alt={
            r.photoSubject
              ? (r.generatedPhoto ? "AI illustration of " : "") +
                r.photoSubject +
                " · " +
                r.title
              : alt
          }
          src={image}
          onError={() => (onFailure ? onFailure(image) : fail((urls) => [...urls, image]))}
        />
        {generated && (
          <span className="illustrationNote">AI illustration</span>
        )}
      </span>
    );
  const Icon = bike(r) ? Bike : [MapPin, BedDouble, CarFront, Utensils][r.i];
  const hue =
    Array.from(r.title).reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 1) %
    360;
  return (
    <span className="identity" style={{ "--hue": hue }}>
      <Icon size={36} />
      <small>
        Godavari Guide ·{" "}
        {["Local place", "Local stay", "Local rides", "Local food"][r.i]}
      </small>
      <strong>
        {r.title
          .split(" ")
          .filter((w) => !/^hotel$|^sri$/i.test(w))
          .slice(0, 2)
          .join(" ")}
      </strong>
      <small>
        {[
          "Explore this stop on the map",
          "Ask the property about rooms",
          "Ask the operator for vehicle photos",
          "Explore the menu and specialties",
        ][r.i]}
      </small>
    </span>
  );
}

export function StayPhotos({ r, open }) {
  const [building, selectBuilding] = useState(false);
  const [failed, setFailed] = useState([]);
  const available = (url) => (url && !failed.includes(url) ? url : "");
  const room = available(r.room_image_url ?? r.image);
  const exterior = available(r.exterior_image_url);
  const outside = !!exterior && (building || !room);
  const image = outside ? exterior : room;
  const labels = open
    ? ["Room", "Building"]
    : ["Inside Room", "Hotel Exterior"];
  const photo = (
    <Visual
      key={image}
      r={{ ...r, image }}
      alt={r.title + (outside ? " — hotel exterior" : " — inside room")}
      onFailure={(url) => setFailed((urls) => [...urls, url])}
    />
  );
  return (
    <>
      {open ? (
        <button
          className="absolute inset-0 w-full"
          aria-label={"View " + r.title}
          onClick={open}
        >
          {photo}
        </button>
      ) : (
        <div className="secondaryPhoto">{photo}</div>
      )}
      {room && exterior && room !== exterior && (
        <div
          className={open ? "photoSwitch pillSwitch" : "photoSwitch"}
          role="group"
          aria-label={r.title + " photos"}
        >
          {labels.map((label, i) => (
            <button
              key={label}
              type="button"
              aria-pressed={outside === !!i}
              onClick={() => selectBuilding(!!i)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

export function Actions({ r }) {
  const credit = r.image === "/" + r.id + ".webp" && credits[r.id];
  const [pass, set] = useState(false);
  return (
    <>
      {credit && (
        <small className="credit">
          <a href={credit.url} target="_blank" rel="noreferrer">
            {credit.title} · {credit.author}
          </a>{" "}
          ·{" "}
          <a href={credit.license} target="_blank" rel="noreferrer">
            Photo license
          </a>{" "}
          · Resized
        </small>
      )}
      {r.image?.endsWith("-generated.webp") && (
        <small>AI-generated illustration</small>
      )}
      {r.i === 3 && r.partner && (
        <>
          <button className="secondary" onClick={() => set(!pass)}>
            Show Festival Pass (#GDV)
          </button>
          {pass && (
            <div className="perk">
              <h2>#GDV</h2>
              <b>{r.title}</b>Godavari Guide · Festival Pass
              <p>{r.partner_perk}</p>
            </div>
          )}
        </>
      )}
    </>
  );
}
