import { specialties as defaultSpecialties } from "./specialties.js";
import React, {
  useState as state,
  useEffect,
  createContext,
  useContext,
  useRef,
} from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  NavLink,
  useNavigate,
  useLocation,
} from "react-router-dom";
import axios from "axios";
import {
  Activity,
  Menu,
  Accessibility,
  Search,
  MapPin,
  ChevronDown,
  ArrowRight,
  ShieldCheck,
  CalendarDays,
  Stethoscope,
  HeartPulse,
  Baby,
  Brain,
  Flower2,
  Venus,
  Bone,
  Smile,
  Eye,
  Ear,
  HeartHandshake,
  UserRound,
  Clock3,
  BadgeCheck,
  Sun,
  Moon,
  X,
  ChevronRight,
  ChevronLeft,
  Globe2,
  Hospital,
} from "lucide-react";
import "@fontsource-variable/manrope";
import "./style.css";
const ctx = createContext(),
  use = () => useContext(ctx),
  api = axios.create({ baseURL: "/api", headers: { "X-Care": "1" } });
const form = (e) => Object.fromEntries(new FormData(e.currentTarget));
const when = (t) =>
  new Date(t).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }) + " IST";
const day = (t) => new Date(+new Date(t) + 19800000).toISOString().slice(0, 10);
function App() {
  const [data, set] = state(),
    [msg, say] = state(""),
    [busy, wait] = state(false),
    [menu, toggle] = state(false),
    go = useNavigate(),
    loc = useLocation(),
    path = loc.pathname.slice(1),
    [page, id] = path.split("/");
  const timer = useRef();
  function toast(s) {
    say(s);
    clearTimeout(timer.current);
    if (data) timer.current = setTimeout(() => say(""), 5000);
  }
  async function refresh() {
    const { data: d } = await api.get("session").catch((error) => {
        if (
          (!data || data.offline) &&
          [502, 503, 504].includes(error.response?.status)
        )
          return { data: { offline: true } };
        throw error;
      }),
      user = d.user;
    if (d.offline)
      return set({
        offline: true,
        setup: true,
        site: {
          specialties: defaultSpecialties,
          about: "CareSetu",
          contact: "",
        },
        states: {},
        docs: [],
        visits: [],
        accounts: [],
      });
    if (!d?.site)
      throw Error("API unavailable. Check Netlify function routing.");
    const [docs, visits, accounts] = await Promise.all(
      [
        "doctors",
        user && user.status !== "Suspended" ? "visits" : "",
        user?.role === "admin" ? "accounts" : "",
      ].map((x) => (x ? api.get(x).then((r) => r.data) : [])),
    );
    set({ ...d, docs, visits, accounts });
  }
  async function run(fn) {
    wait(true);
    try {
      await fn();
    } catch (e) {
      toast(e.response?.data?.message || e.message || "Please retry");
    } finally {
      wait(false);
    }
  }
  function post(url, b, message, to) {
    return run(async () => {
      await api.post(url, b);
      await refresh();
      toast(message);
      if (to) go(to);
    });
  }
  useEffect(() => {
    run(refresh);
  }, []);
  useEffect(() => {
    toggle(false);
    window.scrollTo(0, 0);
  }, [loc]);
  if (!data)
    return (
      <div className="p-10">
        {msg || "Loading CareSetu…"}{" "}
        <button onClick={() => run(refresh)}>Retry</button>
      </div>
    );
  const { user: u } = data;
  const pages = {
    home: <Home />,
    doctors: id ? <Details id={id} /> : <Directory />,
    book: <Details id={id} />,
    register: <Account />,
    doctor: <Account doctor />,
    login: <Auth />,
    forgot: <Auth reset />,
    accessibility: <Settings />,
    about: <Info />,
    contact: <Info />,
    privacy: <Info />,
    terms: <Info />,
  };
  const privatePages = {
    dashboard: <Dashboard />,
    appointments: <Visits />,
    profile:
      u?.role === "admin" ? (
        <Dashboard />
      ) : (
        <Account edit doctor={u?.role === "doctor"} />
      ),
    verification: u?.role === "admin" ? <Review /> : null,
  };
  return (
    <ctx.Provider
      value={{ ...data, post, run, toast, refresh, go, page, id, loc, busy }}
    >
      <a className="skip" href="#main">
        Skip to main content
      </a>
      <header>
        <div className="wrap flex items-center justify-between">
          <Link className="logo" to="/">
            <span>
              <Activity size={29} strokeWidth={3} />
            </span>
            Care<b>Setu</b>
          </Link>
          <nav className={menu ? "open" : ""}>
            {Object.entries({
              "/": "Home",
              "/doctors": "All Doctors",
              "/about": "About Us",
              "/contact": "Contact Us",
              ...(!u && menu ? { "/doctor": "For Doctors" } : {}),
              ...(u
                ? {
                    "/dashboard": "Dashboard",
                    "/appointments": "My Appointments",
                    "/profile": "Profile",
                  }
                : {}),
            }).map(([k, v]) => (
              <NavLink key={k} to={k}>
                {v}
              </NavLink>
            ))}
          </nav>
          <div className="row">
            {u ? (
              <button
                className="outlineBtn"
                onClick={() => post("logout", {}, "Signed out", "/")}
              >
                Log out
              </button>
            ) : (
              <>
                <Link className="docLink" to="/doctor">
                  For Doctors
                </Link>
                <Link className="btn" to="/login">
                  <UserRound size={18} /> Login / Register
                </Link>
              </>
            )}
            <button
              className="hamb"
              aria-label="Menu"
              aria-expanded={menu}
              onClick={() => toggle(!menu)}
            >
              <Menu />
            </button>
          </div>
        </div>
      </header>
      {busy && <div className="progress" />}
      {msg && (
        <div className="toast" role="status">
          {msg}
        </div>
      )}
      <main tabIndex="-1" id="main" className="wrap" key={loc.key}>
        {data.offline ? (
          <div role="alert">
            Service unavailable. Login and bookings are temporarily offline.{" "}
            <button onClick={() => run(refresh)}>Retry</button>
          </div>
        ) : (
          data.setup && (
            <p role="status">
              Preview only — set MONGO_URI and JWT_SECRET in Netlify and
              redeploy to enable accounts and appointments.
            </p>
          )
        )}
        {data.setup &&
        ![
          "",
          "home",
          "about",
          "privacy",
          "terms",
          "contact",
          "accessibility",
          "doctors",
        ].includes(page) ? (
          <Link to="/">Return to homepage</Link>
        ) : (
          pages[page || "home"] ||
          (privatePages[page] ? (
            u ? (
              u.status === "Suspended" ? (
                <h2>Account suspended</h2>
              ) : (
                privatePages[page]
              )
            ) : (
              <Auth />
            )
          ) : (
            <h2>Page unavailable</h2>
          ))
        )}
      </main>
      <footer>
        <div className="wrap row">
          <strong>CareSetu India</strong>
          {Object.entries({
            doctor: "Doctor registration",
            privacy: "Privacy policy",
            terms: "Terms and conditions",
            accessibility: "Accessibility",
            contact: "Contact us",
          }).map(([k, v]) => (
            <Link key={k} to={"/" + k}>
              {v}
            </Link>
          ))}
        </div>
      </footer>
      <Settings floating />
    </ctx.Provider>
  );
}
function Settings({ floating }) {
  const dialog = useRef(),
    selection = useRef(""),
    [pref, set] = state(JSON.parse(localStorage.care || "{}"));
  useEffect(() => {
    document.documentElement.className =
      (pref.dark ? "dark " : "") + (pref.contrast ? "contrast" : "");
    document.documentElement.style.fontSize = (pref.size || 100) + "%";
    localStorage.care = JSON.stringify(pref);
  }, [pref]);
  const speech = window.speechSynthesis;
  function read(s) {
    speech.cancel();
    const utterance = new SpeechSynthesisUtterance(s);
    utterance.lang = "en-IN";
    speech.speak(utterance);
  }
  const body = (
    <>
      <h2>Accessibility</h2>
      <h3>Theme</h3>
      <div className="row">
        {["Light", "Dark", "High contrast"].map((x, i) => (
          <button
            key={x}
            aria-pressed={i === 2 ? !!pref.contrast : i === Number(!!pref.dark)}
            onClick={() =>
              set({
                ...pref,
                ...(i === 2 ? { contrast: !pref.contrast } : { dark: !!i }),
              })
            }
          >
            {i === 0 ? <Sun /> : i === 1 ? <Moon /> : null}
            {x}
          </button>
        ))}
      </div>
      <h3>Text size</h3>
      <div className="row">
        {[90, 100, 120].map((size, i) => (
          <button
            key={i}
            aria-pressed={(pref.size || 100) === size}
            onClick={() => set({ ...pref, size })}
          >
            {["A−", "A", "A+"][i]}
          </button>
        ))}
      </div>
      <h3>Screen reader</h3>
      {speech ? (
        <div className="row">
          <button
            onClick={() =>
              read(
                getSelection().toString() ||
                  selection.current ||
                  "Select text first",
              )
            }
          >
            Read selected text
          </button>
          <button onClick={() => read(document.body.innerText)}>
            Read entire page
          </button>
          <button
            onClick={() => (speech.paused ? speech.resume() : speech.pause())}
          >
            Pause / Resume
          </button>
          <button onClick={() => speech.cancel()}>Stop</button>
        </div>
      ) : (
        <p>Speech unavailable in this browser.</p>
      )}
    </>
  );
  return floating ? (
    <>
      <button
        className="access"
        aria-label="Accessibility settings"
        onPointerDown={() => (selection.current = getSelection().toString())}
        onClick={() => {
          set(JSON.parse(localStorage.care || "{}"));
          dialog.current.showModal();
        }}
      >
        <Accessibility size={29} />
      </button>
      <dialog ref={dialog}>
        <button
          className="float-right"
          aria-label="Close"
          onClick={() => dialog.current.close()}
        >
          <X />
        </button>
        {body}
      </dialog>
    </>
  ) : (
    <section className="panel">{body}</section>
  );
}
const icons = [
  Stethoscope,
  HeartPulse,
  Flower2,
  Venus,
  Baby,
  Brain,
  Bone,
  Smile,
  Eye,
  Activity,
  HeartHandshake,
  Ear,
];
function Home() {
  const { site, docs, go } = use(),
    [all, show] = state(false);
  return (
    <>
      <section className="hero">
        <div className="copy">
          <div className="eyebrow">
            <ShieldCheck size={18} /> Healthcare across India
          </div>
          <h1>
            Find the right doctor,
            <br />
            <em>book with ease.</em>
          </h1>
          <p>
            Search verified doctors and book online or in-clinic
            <br className="wide" /> appointments anywhere in India.
          </p>
        </div>
        <form
          className="searchbar"
          onSubmit={(e) => {
            e.preventDefault();
            go("/doctors?" + new URLSearchParams(form(e)));
          }}
        >
          <label>
            <MapPin />
            <input
              name="location"
              list="places"
              placeholder="City or PIN code"
              aria-label="City or PIN code"
            />
            <ChevronDown size={18} />
          </label>
          <datalist id="places">
            {[...new Set(docs.map((d) => d.city))].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </datalist>
          <label>
            <Search />
            <input
              name="q"
              aria-label="Doctor, specialty or hospital"
              placeholder="Doctor, specialty or hospital"
            />
          </label>
          <button>
            <Search size={20} />
            Search Doctors
          </button>
        </form>
      </section>
      <section>
        <div className="heading">
          <h2>Browse by specialty</h2>
          <button className="link" onClick={() => show(!all)}>
            {all ? "Show fewer" : "View all specialties"}{" "}
            <ArrowRight size={18} />
          </button>
        </div>
        <div className="specs">
          {site.specialties.slice(0, all ? undefined : 6).map((s, i) => {
            const Icon = icons[i] || Activity;
            return (
              <Link key={s} to={"/doctors?specialty=" + encodeURIComponent(s)}>
                <span className={"icon c" + (i % 6)}>
                  <Icon size={32} strokeWidth={1.9} />
                </span>
                {s}
              </Link>
            );
          })}
        </div>
      </section>
      <section>
        <div className="heading">
          <h2>Featured doctors</h2>
          <Link className="link" to="/doctors">
            View all doctors <ArrowRight size={18} />
          </Link>
        </div>
        <Cards list={docs.slice(0, 4)} />
      </section>
    </>
  );
}
function Cards({ list }) {
  return list.length ? (
    <div className="cards">
      {list.map((d) => (
        <Link className="card" key={d.id} to={"/doctors/" + d.id}>
          <img src={d.photo} alt={d.name} />
          <div>
            <small>
              {d.demo != null
                ? "Demo profile"
                : d.slots.length
                  ? "Available"
                  : "No open slots"}
            </small>
            <h3>
              {d.name}{" "}
              {d.demo == null && <BadgeCheck aria-label="Verified doctor" />}
            </h3>
            <p>
              {d.specialty} · {d.city}
            </p>
            <strong>₹{d.fee}</strong> · {d.experience} years
          </div>
        </Link>
      ))}
    </div>
  ) : (
    <p>No doctors found. Try another specialty or location.</p>
  );
}
function Directory() {
  const { loc, docs, site } = use(),
    [f, set] = state(Object.fromEntries(new URLSearchParams(loc.search)));
  const change = (e) =>
    set({
      ...f,
      [e.target.name]: e.target.value,
      ...(e.target.name === "state" ? { district: "" } : {}),
    });
  const match = (s, q) =>
    !q || s.toLowerCase().includes(q.trim().toLowerCase());
  return (
    <section>
      <h2>All doctors</h2>
      <div className="panel fields">
        {Object.entries({
          q: "Doctor, specialty or hospital",
          location: "City or PIN code",
          specialty: "Specialty",
          state: "State",
          district: "District",
          fee: "Maximum fee (₹)",
          date: "Available on",
          mode: "Consultation",
        }).map(([k, v]) => (
          <Field
            key={k}
            k={k}
            label={v}
            value={f[k] || ""}
            onChange={change}
            region={f.state}
            optional
          />
        ))}
        <button onClick={() => set({})}>Clear filters</button>
      </div>
      <Cards
        list={docs.filter(
          (d) =>
            match([d.name, d.specialty, d.clinic].join(" "), f.q) &&
            match(d.city + " " + d.pin, f.location) &&
            (!f.specialty || d.specialty === f.specialty) &&
            (!f.state || f.state === d.state) &&
            match(d.district, f.district) &&
            (!f.fee || d.fee <= +f.fee) &&
            (!f.date || d.slots.some((t) => day(t) === f.date)) &&
            (!f.mode || d.mode === "Both" || d.mode === f.mode),
        )}
      />
    </section>
  );
}
function Slots({ doc, visit }) {
  const { post, busy } = use(),
    [date, set] = state(""),
    [time, pick] = state(""),
    [mode, choose] = state(doc.mode === "Both" ? "In clinic" : doc.mode);
  return (
    <>
      <h3>{visit ? "Choose a new time" : "Available appointments"} · IST</h3>
      <div className="row">
        {[...new Set(doc.slots.map(day))].map((s) => (
          <button
            key={s}
            aria-pressed={date === s}
            onClick={() => {
              set(s);
              pick("");
            }}
          >
            {new Date(s).toLocaleDateString("en-IN", {
              weekday: "short",
              day: "numeric",
              month: "short",
            })}
          </button>
        ))}
        {!doc.slots.length && "No available times"}
      </div>
      <div className="row">
        {doc.slots
          .filter((t) => day(t) === date)
          .map((t) => (
            <button aria-pressed={time === t} key={t} onClick={() => pick(t)}>
              {new Date(t).toLocaleTimeString("en-IN", {
                timeStyle: "short",
                timeZone: "Asia/Kolkata",
              })}
            </button>
          ))}
      </div>
      {!visit && doc.mode === "Both" && (
        <Field
          k="mode"
          label="Consultation"
          value={mode}
          onChange={(e) => choose(e.target.value)}
          options={["In clinic", "Online"]}
        />
      )}
      <button
        disabled={!time || busy || !mode}
        onClick={() =>
          visit
            ? post(
                "visits/" + visit._id,
                { time, status: "Rescheduled" },
                "Rescheduled",
                "/appointments",
              )
            : post(
                "visits",
                { doctor: doc.id, time, mode },
                "Booking requested",
                "/appointments",
              )
        }
      >
        {visit ? "Save new time" : "Request appointment · ₹" + doc.fee}
      </button>
    </>
  );
}
function Details({ id }) {
  const { docs, user, page } = use(),
    d = docs.find((x) => x.id === id);
  return !d ? (
    <h2>Doctor unavailable</h2>
  ) : (
    <section className="panel">
      <div className="row">
        <img className="portrait" src={d.photo} alt={d.name} />
        <div>
          <small>
            {d.demo != null
              ? "Fictional demo · no medical services"
              : "✓ Verified Doctor"}
          </small>
          <h2>{d.name}</h2>
          <p>
            {d.specialty} · {d.qualification} · {d.experience} years
          </p>
          <p>
            {d.clinic}, {d.city}, {d.state} {d.pin}
          </p>
          <p>
            {d.council} · {d.registration}
          </p>
          <b>
            ₹{d.fee} · {d.mode}
          </b>
        </div>
      </div>
      {page === "book" && !user ? (
        <Auth />
      ) : user && user.role !== "patient" ? (
        <p>Sign in as a patient to book.</p>
      ) : page === "book" ? (
        <Slots doc={d} />
      ) : (
        <>
          <p>
            {d.slots.length
              ? "Next available · " + when(d.slots[0])
              : "No available slots"}
          </p>
          <Link className="btn" to={"/book/" + id}>
            Book appointment
          </Link>
        </>
      )}
    </section>
  );
}
const personal = {
  name: "Full name",
  email: "Email address",
  mobile: "Mobile number",
  gender: "Gender",
  dob: "Date of birth",
  state: "State or union territory",
  district: "District",
  city: "City",
  address: "Complete address",
  pin: "PIN code",
};
const professional = {
  registration: "Medical registration number",
  council: "Medical council",
  stateRegistration: "State council registration",
  qualification: "Qualification",
  college: "University or medical college",
  specialty: "Specialization",
  experience: "Years of experience",
  clinic: "Hospital or clinic",
  fee: "Consultation fee (₹)",
  mode: "Consultation availability",
};
const documents = {
  photo: "Profile photo",
  certificate: "Medical registration certificate",
  degree: "Degree certificate",
  identity: "Identity proof",
  support: "Supporting document",
};
function Field({ k, label, options, region, optional, ...props }) {
  const { states, site, docs } = use(),
    items =
      options ||
      {
        state: Object.keys(states),
        gender: ["Female", "Male", "Other", "Prefer not to say"],
        specialty: site.specialties,
        mode: ["Online", "In clinic", "Both"],
      }[k];
  const type =
    {
      email: "email",
      password: "password",
      confirm: "password",
      date: "date",
      dob: "date",
      fee: "number",
      experience: "number",
      time: "datetime-local",
    }[k] || (documents[k] ? "file" : "text");
  const common = { required: !optional, name: k, ...props };
  const list =
    k === "district"
      ? states[region] || []
      : k === "city"
        ? docs.filter((d) => d.state === region).map((d) => d.city)
        : null;
  return (
    <label>
      {label}
      {items ? (
        <select {...common}>
          <option value="">{optional ? "Any" : "Select"}</option>
          {items.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      ) : (
        <>
          <input
            type={type}
            {...common}
            minLength={type === "password" ? 10 : undefined}
            min={k === "experience" ? 0 : k === "fee" ? 1 : undefined}
            pattern={
              k === "mobile"
                ? "[6-9][0-9]{9}"
                : k === "pin"
                  ? "[1-9][0-9]{5}"
                  : undefined
            }
            list={list ? k : undefined}
            accept={
              type === "file"
                ? "image/png,image/jpeg" +
                  (k === "photo" ? "" : ",application/pdf")
                : undefined
            }
          />
          {list && (
            <datalist id={k}>
              {[...new Set(list)].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </datalist>
          )}
        </>
      )}
    </label>
  );
}
function Code({ purpose }) {
  const { post } = use();
  return (
    <div>
      <button
        type="button"
        onClick={(e) =>
          post(
            "code",
            { email: e.target.form.email.value, purpose },
            "Check your email or local demo console",
          )
        }
      >
        Send email code
      </button>
      <Field k="code" label="Verification code" />
    </div>
  );
}
function Auth({ reset }) {
  const { post, page, id, busy } = use();
  return (
    <form
      className="panel narrow"
      onSubmit={(e) => {
        e.preventDefault();
        post(
          reset ? "reset" : "login",
          form(e),
          reset ? "Password changed" : "Signed in",
          reset ? "/login" : page === "book" ? "/book/" + id : "/dashboard",
        );
      }}
    >
      <h2>{reset ? "Reset password" : "Welcome back"}</h2>
      <Field k="email" label="Email address" />
      {reset && <Code purpose="reset" />}
      <Field
        k="password"
        label={reset ? "New password (10+ characters)" : "Password"}
      />
      <button disabled={busy}>{reset ? "Reset password" : "Log in"}</button>
      <Link to="/forgot">Forgot password?</Link>
      <Link to="/register">Create patient account</Link>
      <Link to="/doctor">Register as a doctor</Link>
    </form>
  );
}
function Account({ doctor, edit }) {
  const { user, post, otp, busy } = use(),
    p = edit ? { ...user.profile, email: user.email } : {},
    [region, set] = state(p.state);
  const fields = (obj) => (
    <div className="fields">
      {Object.entries(obj).map(([k, v]) => (
        <Field
          key={k + (k === "district" ? region : "")}
          k={k}
          label={v}
          defaultValue={k === "district" && region !== p.state ? "" : p[k]}
          readOnly={edit && k === "email"}
          onChange={k === "state" ? (e) => set(e.target.value) : undefined}
          region={region}
        />
      ))}
    </div>
  );
  return (
    <form
      className="panel"
      onSubmit={(e) => {
        e.preventDefault();
        post(
          edit ? "profile" : "register",
          new FormData(e.currentTarget),
          edit ? "Profile saved" : "Registration successful",
          "/dashboard",
        );
      }}
    >
      <h2>
        {edit
          ? "My profile"
          : doctor
            ? "Doctor registration"
            : "Create patient account"}
      </h2>
      <input type="hidden" name="role" value={doctor ? "doctor" : "patient"} />
      {fields(personal)}
      {doctor && (
        <>
          <h3>Professional details</h3>
          {fields(professional)}
          <h3>Verification documents</h3>
          <p>
            JPEG, PNG or PDF up to 2.5 MB each. Photos must be images.{" "}
            {edit
              ? "Leave files blank to keep them. Changes beyond fees and consultation mode require another review."
              : "An administrator must review your credentials before listing."}
          </p>
          <div className="fields">
            {Object.entries(documents).map(([k, v]) => (
              <Field
                key={k}
                k={k}
                label={v}
                optional={edit || k === "support"}
              />
            ))}
          </div>
        </>
      )}
      {!edit && (
        <>
          {fields({
            password: "Password (10+ characters)",
            confirm: "Confirm password",
          })}
          {otp && <Code purpose="register" />}
          <label>
            <input type="checkbox" name="consent" value="yes" required /> I
            agree to the <Link to="/terms">terms</Link> and consent to data
            processing under the <Link to="/privacy">privacy policy</Link>.
          </label>
        </>
      )}
      <button disabled={busy}>
        {edit ? "Save profile" : "Create account"}
      </button>{" "}
      <Link to="/login">Log in</Link>
    </form>
  );
}
function Dashboard() {
  const { user: u, accounts, visits, post, site, refresh, run } = use(),
    docs = accounts.filter((a) => a.role === "doctor"),
    patients = accounts.filter((a) => a.role === "patient");
  return (
    <section>
      <div className="heading">
        <h2 className="capitalize">{u.role} dashboard</h2>
        <button onClick={() => run(refresh)}>Refresh</button>
      </div>
      {u.role === "admin" ? (
        <>
          <div className="cards">
            {Object.entries({
              Patients: patients.length,
              Doctors: docs.length,
              ...Object.fromEntries(
                [
                  "Verified",
                  "Pending Verification",
                  "Under Review",
                  "Rejected",
                  "Suspended",
                ].map((s) => [s, docs.filter((d) => d.status === s).length]),
              ),
              Appointments: visits.length,
              Today: visits.filter((v) => day(v.time) === day(Date.now()))
                .length,
              Cancelled: visits.filter((v) => v.status === "Cancelled").length,
              "Payments received":
                "₹" + visits.reduce((a, v) => a + (v.payment ? v.fee : 0), 0),
            }).map(([k, v]) => (
              <div className="panel" key={k}>
                {k}
                <h2>{v}</h2>
              </div>
            ))}
          </div>
          <div className="row">
            <Link className="btn" to="/verification">
              Doctor verification
            </Link>
            <Link to="/appointments">Appointments and payment report</Link>
          </div>
          <details className="panel">
            <summary>Manage patients</summary>
            {patients.map((a) => (
              <div className="row" key={a._id}>
                {a.profile.name} · {a.email}
                <button
                  onClick={() =>
                    post(
                      "patient/" + a._id,
                      { disabled: !a.disabled },
                      "Patient updated",
                    )
                  }
                >
                  {a.disabled ? "Enable" : "Disable"}
                </button>
              </div>
            ))}
          </details>
          <form
            className="panel"
            onSubmit={(e) => {
              e.preventDefault();
              const b = form(e);
              post(
                "site",
                {
                  ...b,
                  specialties: [
                    ...new Set(b.specialties.split(",").map((s) => s.trim())),
                  ],
                },
                "Settings saved",
              );
            }}
          >
            <h3>Website content</h3>
            {["about", "contact", "specialties"].map((k) => (
              <label key={k}>
                {k}
                {k === "specialties" ? " (comma separated)" : ""}
                <textarea required name={k} defaultValue={site[k].toString()} />
              </label>
            ))}
            <button>Save settings</button>
          </form>
        </>
      ) : (
        <>
          <h3>
            {u.profile.name} · {u.status}
          </h3>
          <div className="row">
            <Link className="btn" to="/appointments">
              My appointments ({visits.length})
            </Link>
            <Link to="/profile">Update profile</Link>
            {u.role === "patient" && <Link to="/doctors">Find doctors</Link>}
          </div>
          {u.role === "doctor" && u.status === "Verified" && (
            <div className="panel">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  post(
                    "slots",
                    { time: form(e).time + ":00+05:30" },
                    "Slot added",
                  );
                }}
              >
                <Field k="time" label="Add availability (IST)" />
                <button>Add slot</button>
              </form>
              {u.slots
                .filter((t) => Date.parse(t) > Date.now())
                .map((time) => (
                  <div className="row" key={time}>
                    {when(time)}{" "}
                    <button
                      onClick={() =>
                        post("slots", { time, remove: true }, "Removed")
                      }
                    >
                      Remove
                    </button>
                  </div>
                ))}
            </div>
          )}
          <h3>Notifications</h3>
          {u.notes
            .slice()
            .reverse()
            .map((n, i) => (
              <p key={i}>{n}</p>
            ))}
        </>
      )}
    </section>
  );
}
function Review() {
  const { accounts, post } = use();
  return (
    <section>
      <h2>Doctor verification</h2>
      {accounts
        .filter((a) => a.role === "doctor")
        .map((a) => (
          <details className="panel" key={a._id}>
            <summary>
              {a.profile.name} · {a.status}
            </summary>
            {a.demo != null ? (
              "Fictional demo profile"
            ) : (
              <>
                <div className="fields">
                  {Object.entries({ ...personal, ...professional }).map(
                    ([k, v]) => (
                      <p key={k}>
                        {v}
                        <br />
                        <b>{k === "email" ? a.email : a.profile[k]}</b>
                      </p>
                    ),
                  )}
                </div>
                <div className="row">
                  {a.files.map((f) => (
                    <a
                      key={f._id}
                      target="_blank"
                      rel="noreferrer"
                      href={"/api/file/" + a._id + "/" + f._id}
                    >
                      {documents[f.kind]}
                    </a>
                  ))}
                </div>
                <a
                  href="https://nmc.org.in/information-desk/indian-medical-register"
                  target="_blank"
                  rel="noreferrer"
                >
                  Open NMC register ↗
                </a>
                <p>
                  Check the applicable official council register. Record the
                  source, match and date or specify additional documents needed.
                  Notes are shared with the doctor.
                </p>
                {a.reviews.map((r, i) => (
                  <p key={i}>
                    {when(r.date)} · {r.status} · {r.reference}
                  </p>
                ))}
                <form
                  key={a.__v}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const b = form(e);
                    post(
                      "review/" + a._id,
                      { ...b, version: a.__v, checked: !!b.checked },
                      "Decision recorded",
                    );
                  }}
                >
                  <Field k="reference" label="Council evidence or message" />
                  <label>
                    <input type="checkbox" name="checked" /> I matched the
                    identity, registration and credentials against official
                    records.
                  </label>
                  <Field
                    k="status"
                    label="Decision (use Under Review for document requests)"
                    options={[
                      "Under Review",
                      ...(a.status === "Under Review" ? ["Verified"] : []),
                      "Rejected",
                      "Suspended",
                    ]}
                  />
                  <button>Submit decision</button>
                </form>
              </>
            )}
          </details>
        ))}
    </section>
  );
}
function Visits() {
  const { visits, user, docs, post, run, pay, refresh } = use(),
    [edit, set] = state(),
    patient = user.role === "patient";
  function checkout(v) {
    run(async () => {
      const { data } = await api.post("order/" + v._id);
      if (!window.Razorpay)
        await new Promise((resolve, reject) => {
          const s = document.createElement("script");
          s.src = "https://checkout.razorpay.com/v1/checkout.js";
          s.onload = resolve;
          s.onerror = () => reject(Error("Checkout unavailable"));
          document.head.append(s);
        });
      new window.Razorpay({
        ...data,
        name: "CareSetu",
        handler: (b) => post("paid/" + v._id, b, "Payment confirmed"),
      }).open();
    });
  }
  return (
    <section>
      <div className="heading">
        <h2>Appointments</h2>
        <button onClick={() => run(refresh)}>Refresh</button>
      </div>
      {!visits.length && <p>No appointments yet.</p>}
      {visits.map((v) => {
        const doc = docs.find((d) => d.id === v.doctor),
          action = (s, label = s) => (
            <button onClick={() => post("visits/" + v._id, { status: s }, s)}>
              {label}
            </button>
          );
        return (
          <article key={v._id} className="panel">
            <small>{v.status}</small>
            <h3>
              {v.name} · {when(v.time)}
            </h3>
            <p>
              {v.clinic} · {v.mode} · ₹{v.fee} ·{" "}
              {v.payment || "Payment not recorded"}
            </p>
            {!patient && (
              <p>
                Patient · {v.person?.name} · {v.person?.mobile}
              </p>
            )}
            <div className="row">
              <a href={"/api/receipt/" + v._id}>Download receipt</a>
              {v.refundStatus && <strong>Refund · {v.refundStatus}</strong>}
              {user.role === "admin" &&
                v.payment &&
                v.status === "Cancelled" &&
                !v.refund && (
                  <button
                    onClick={() =>
                      confirm("Refund the full payment?") &&
                      post("refund/" + v._id, {}, "Refund requested")
                    }
                  >
                    Refund payment
                  </button>
                )}
              {v.active && v.status !== "Completed" && (
                <>
                  {!patient &&
                    (v.status === "Confirmed"
                      ? Date.parse(v.time) <= Date.now() &&
                        action("Completed", "Mark completed")
                      : action("Confirmed", "Accept"))}
                  {action("Cancelled", patient ? "Cancel" : "Reject / cancel")}
                  {doc && (
                    <button onClick={() => set(edit === v._id ? null : v._id)}>
                      Reschedule
                    </button>
                  )}
                  {patient && pay && !v.payment && v.status === "Confirmed" && (
                    <button onClick={() => checkout(v)}>
                      Pay via Razorpay
                    </button>
                  )}
                </>
              )}
            </div>
            {doc && edit === v._id && v.active && <Slots doc={doc} visit={v} />}
          </article>
        );
      })}
    </section>
  );
}
function Info() {
  const { page, site } = use();
  const [title, body] = {
    about: ["About CareSetu", site.about],
    contact: [
      "Contact us",
      "For booking help, feedback or privacy requests, email our support team.",
    ],
    terms: [
      "Terms and conditions",
      "Use accurate details and book only for yourself. This scheduling service does not provide emergency care. Appointments require doctor confirmation. Contact support about payment disputes and refunds. Demo listings are fictional.",
    ],
    privacy: [
      "Privacy policy",
      "We use identity, contact and location data to manage accounts and appointments. Doctors receive booked patient names and mobile numbers. Administrators review professional documents. Verified professional details and photos are public. Configured messaging and payment providers process delivery and transaction details. Contact support for access, correction, erasure, consent withdrawal or complaints.",
    ],
  }[page];
  return (
    <section className="panel">
      <h2>{title}</h2>
      <p>{body}</p>
      <a href={"mailto:" + site.contact}>{site.contact}</a>
    </section>
  );
}
createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
