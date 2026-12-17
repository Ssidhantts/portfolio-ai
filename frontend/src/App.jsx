import { Fragment, useEffect, useRef, useState } from "react";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";
const LINKEDIN = "https://linkedin.com/in/ssidhanttt";
const GITHUB = "https://github.com/Ssidhantts";
const DEFAULT_STARTERS = [
  "Tell me about Sidhant",
  "What projects has he built?",
  "What are his skills?",
  "What roles is he looking for?",
];

function bandFor(score) {
  if (score >= 70) return { color: "#0E7C86", dark: "#0A5C63" };
  if (score >= 50) return { color: "#C98A12", dark: "#8A5A00" };
  return { color: "#C2543F", dark: "#9C3A28" };
}

// Turns plain text into text with clickable links
function renderText(text) {
  return text
    .replace(/\*\*/g, "")
    .split(/(https?:\/\/\S+)/g)
    .map((part, i) => {
      if (!/^https?:\/\//.test(part)) return <Fragment key={i}>{part}</Fragment>;
      const [, url, trail] = part.match(/^(.*?)([.,;:!?)]*)$/);
      return (
        <Fragment key={i}>
          <a href={url} target="_blank" rel="noreferrer">
            {url.replace(/^https?:\/\//, "")}
          </a>
          {trail}
        </Fragment>
      );
    });
}

function Avatar({ className = "" }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className={`avatar avatar-fallback ${className}`} aria-hidden="true">
        SS
      </div>
    );
  }
  return (
    <img
      className={`avatar ${className}`}
      src="/photo.jpg"
      alt="Sidhant Singh"
      onError={() => setFailed(true)}
    />
  );
}

function Chips({ items, kind }) {
  if (!items || items.length === 0) return <span className="muted">None</span>;
  return items.map((item, i) => (
    <span key={`${item}-${i}`} className={`chip chip-${kind}`}>
      {item}
    </span>
  ));
}

function FitResult({ data }) {
  const score = Math.max(0, Math.min(100, Number(data.score) || 0));
  const { color, dark } = bandFor(score);
  return (
    <div className="fit-result">
      <div className="fit-top">
        <div className="ring" style={{ background: `conic-gradient(${color} ${score}%, #E3E8EF 0)` }}>
          <div className="ring-in">
            <span className="ring-num" style={{ color: dark }}>
              {Math.round(score)}
            </span>
            <span className="ring-sub">out of 100</span>
          </div>
        </div>
        <div>
          <div className="fit-label" style={{ color: dark }}>
            {data.label}
          </div>
          {data.role && <div className="muted">for {data.role}</div>}
          <div className="muted small">
            Experience requirement {data.experience_requirement_met ? "met" : "not met"}
          </div>
        </div>
      </div>

      <div className="group">Skills he has that the job asks for</div>
      <div>
        <Chips items={data.matching_skills} kind="ok" />
      </div>
      <div className="group">Skills the job asks for that are not in his profile</div>
      <div>
        <Chips items={data.missing_skills} kind="miss" />
      </div>

      <div className="two">
        <div className="note" style={{ borderColor: "#0E7C86" }}>
          <div className="note-title">Strengths</div>
          <ul>
            {(data.strengths || []).map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
        <div className="note" style={{ borderColor: "#C2543F" }}>
          <div className="note-title">Gaps</div>
          <ul>
            {(data.gaps || []).map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      </div>
      <p className="fineprint">
        This match uses only the profile Sidhant wrote. A skill that is not written there counts as missing.
      </p>
    </div>
  );
}

function FitPanel({ onClose }) {
  const [jd, setJd] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function check() {
    if (jd.trim().length < 80) {
      setError("Please paste the full job description.");
      return;
    }
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const res = await fetch(`${API}/fit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ job_description: jd }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        setError(data.error || "Something went wrong. Please try again.");
      } else {
        setResult(data);
      }
    } catch {
      setError("I could not reach the server. Please try again in a moment.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Match a job description"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-head">
          <h2>Match a job description</h2>
          <button className="close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <p className="lead">Paste a job description to see how Sidhant fits the role, including the gaps.</p>
        <textarea
          value={jd}
          onChange={(e) => setJd(e.target.value)}
          placeholder="Paste the full job description here"
          aria-label="Job description"
          autoFocus
        />
        {error && <p className="error">{error}</p>}
        <div className="sheet-actions">
          <button className="btn btn-primary" onClick={check} disabled={loading}>
            {loading ? "Checking..." : "Check the fit"}
          </button>
        </div>
        {result && <FitResult data={result} />}
      </section>
    </div>
  );
}

export default function App() {
  const [messages, setMessages] = useState([]);
  const [starters, setStarters] = useState(DEFAULT_STARTERS);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [fitOpen, setFitOpen] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    fetch(`${API}/starters`)
      .then((r) => r.json())
      .then((d) => {
        if (d.starters && d.starters.length) setStarters(d.starters);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, loading]);

  async function send(text) {
    const question = text.trim();
    if (!question || loading) return;

    const next = [...messages, { role: "user", content: question }];
    setMessages(next);
    setInput("");
    setLoading(true);

    try {
      const history = next
        .filter((m) => !m.isError)
        .map(({ role, content }) => ({ role, content }));
      const res = await fetch(`${API}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history }),
      });
      if (!res.ok) throw new Error("bad response");
      const data = await res.json();
      setMessages([
        ...next,
        {
          role: "assistant",
          content: data.answer,
          suggestions: data.suggestions,
          showPhoto: data.show_photo,
        },
      ]);
    } catch {
      setMessages([
        ...next,
        {
          role: "assistant",
          content: "I could not reach the server. Please try again in a moment.",
          suggestions: starters.slice(0, 3),
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="app">
      <header className="top">
        <div className="who">
          <Avatar className="avatar-small" />
          <div>
            <h1>Sidhant Singh</h1>
            <p>BCA student building LLM projects</p>
          </div>
        </div>
        <nav className="actions">
          <button className="btn btn-primary" onClick={() => setFitOpen(true)}>
            Match a job description
          </button>
          <a className="link" href={GITHUB} target="_blank" rel="noreferrer">
            GitHub
          </a>
          <a className="link" href={LINKEDIN} target="_blank" rel="noreferrer">
            LinkedIn
          </a>
        </nav>
      </header>

      <main className="chat">
        <div className="chat-inner" role="log" aria-live="polite">
          {messages.length === 0 && (
            <section className="welcome">
              <Avatar className="avatar-large" />
              <h2>Ask anything about Sidhant</h2>
              <p>
                I answer only from his profile, so you get facts, not guesses. Pick a question or type your own.
              </p>
              <div className="chips-row">
                {starters.map((s) => (
                  <button key={s} className="chip chip-ask" onClick={() => send(s)}>
                    {s}
                  </button>
                ))}
              </div>
            </section>
          )}

          {messages.map((m, i) => {
            const isLast = i === messages.length - 1;
            return (
              <div key={i} className={`row ${m.role}`}>
                <div className={`bubble ${m.role}`}>
                  {m.showPhoto && <Avatar className="avatar-large" />}
                  <p>{renderText(m.content)}</p>
                </div>
                {m.role === "assistant" && isLast && !loading && m.suggestions && m.suggestions.length > 0 && (
                  <div className="chips-row">
                    {m.suggestions.map((s) => (
                      <button key={s} className="chip chip-ask" onClick={() => send(s)}>
                        {s}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {loading && (
            <div className="row assistant">
              <div className="bubble assistant typing" aria-label="Typing">
                <span />
                <span />
                <span />
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </main>

      <footer className="composer">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={500}
            placeholder="Ask about his projects, skills or experience"
            aria-label="Your question"
          />
          <button className="btn btn-primary" type="submit" disabled={loading || !input.trim()}>
            Send
          </button>
        </form>
        <p className="hint">Answers come from Sidhant's written profile. For anything else, reach out on LinkedIn.</p>
      </footer>

      {fitOpen && <FitPanel onClose={() => setFitOpen(false)} />}
    </div>
  );
}