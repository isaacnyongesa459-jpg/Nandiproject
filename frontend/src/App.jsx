import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PAGES } from './fields.js';

const API_BASE = (
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.DEV ? 'http://localhost:10000' : 'https://nandi-project-api.onrender.com')
).replace(/\/$/, '');

const STORAGE = {
  answers: 'nandi_answers',
  respondentId: 'nandi_respondent_id',
  consent: 'nandi_consent',
  unlocked: 'nandi_unlocked_page',
  theme: 'nandi_theme',
};

function readSession(key, fallback) {
  try {
    const value = sessionStorage.getItem(key);
    return value === null ? fallback : JSON.parse(value);
  } catch {
    return fallback;
  }
}

function pageFromPath(pathname) {
  const match = pathname.match(/^\/page-([1-4])\/?$/);
  return match ? Number(match[1]) : 1;
}

export default function App() {
  const [page, setPage] = useState(() => pageFromPath(window.location.pathname));
  const [answers, setAnswers] = useState(() => readSession(STORAGE.answers, {}));
  const [respondentId, setRespondentId] = useState(() => readSession(STORAGE.respondentId, ''));
  const [consent, setConsent] = useState(() => readSession(STORAGE.consent, false));
  const [unlocked, setUnlocked] = useState(() => readSession(STORAGE.unlocked, 1));
  const [dark, setDark] = useState(() => localStorage.getItem(STORAGE.theme) === 'dark');
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState(null); // { type: 'success'|'error'|'warning', message }
  const [fieldErrors, setFieldErrors] = useState({});
  const [lastEvent, setLastEvent] = useState(null); // { eventId, submissionCount, telegramDelivered }
  const toastTimer = useRef(null);

  const current = PAGES[page - 1];

  const showToast = useCallback((type, message) => {
    setToast({ type, message });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 6000);
  }, []);

  // Wake the sleeping free-tier backend as soon as the form opens, so it
  // is ready by the time the user taps Next (prevents "Failed to fetch").
  useEffect(() => {
    fetch(`${API_BASE}/health`, { signal: AbortSignal.timeout(60000) }).catch(() => {});
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    localStorage.setItem(STORAGE.theme, dark ? 'dark' : 'light');
  }, [dark]);

  useEffect(() => sessionStorage.setItem(STORAGE.answers, JSON.stringify(answers)), [answers]);
  useEffect(() => sessionStorage.setItem(STORAGE.respondentId, JSON.stringify(respondentId)), [respondentId]);
  useEffect(() => sessionStorage.setItem(STORAGE.consent, JSON.stringify(consent)), [consent]);
  useEffect(() => sessionStorage.setItem(STORAGE.unlocked, JSON.stringify(unlocked)), [unlocked]);

  const navigate = useCallback((nextPage, { replace = false } = {}) => {
    const path = `/page-${nextPage}`;
    if (window.location.pathname !== path) {
      window.history[replace ? 'replaceState' : 'pushState']({}, '', path);
    }
    setPage(nextPage);
    setFieldErrors({});
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Route guard: deep links cannot skip ahead of submitted pages.
  useEffect(() => {
    const allowed = respondentId ? Math.max(unlocked, 1) : 1;
    if (page > allowed) {
      showToast('warning', 'Please complete the earlier page first — each page is sent as you finish it.');
      navigate(allowed, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, respondentId, unlocked]);

  useEffect(() => {
    const onPopState = () => setPage(pageFromPath(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    if (!/^\/page-[1-4]\/?$/.test(window.location.pathname)) {
      window.history.replaceState({}, '', `/page-${pageFromPath(window.location.pathname)}`);
    }
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const missingRequired = useMemo(
    () => current.fields.filter((field) => field.required && !String(answers[field.name] || '').trim()),
    [current, answers],
  );

  function updateAnswer(name, value) {
    setAnswers((previous) => ({ ...previous, [name]: value }));
    setFieldErrors((previous) => ({ ...previous, [name]: undefined }));
  }

  async function submitPage(pageNumber) {
    const pageConfig = PAGES[pageNumber - 1];
    const data = Object.fromEntries(
      pageConfig.fields.map((field) => [field.name, String(answers[field.name] || '').trim()]),
    );
    const url =
      pageNumber === 1 && !respondentId
        ? `${API_BASE}/api/respondents/page/1`
        : `${API_BASE}/api/respondents/${encodeURIComponent(respondentId)}/page/${pageNumber}`;
    const body = pageNumber === 1 && !respondentId ? { data, consent } : { data };
    // One idempotency key per intentional submit. The automatic retry below
    // reuses it, so a network hiccup cannot create a duplicate notification.
    const idempotencyKey = crypto.randomUUID();

    // The backend runs on a free tier that sleeps/restarts: the first
    // request can fail with "Failed to fetch" or 502 while it wakes.
    // Retry network/gateway failures with backoff (same idempotency key,
    // so no duplicate Telegram notifications) for up to ~90 seconds.
    const delays = [0, 3000, 6000, 12000, 20000, 30000];
    let lastError;
    for (let attempt = 0; attempt < delays.length; attempt += 1) {
      if (delays[attempt]) await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'Idempotency-Key': idempotencyKey },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(45000),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          const error = new Error(
            result.error ||
              (response.status >= 502
                ? 'The server is waking up. Please wait a moment and tap Next again.'
                : 'Unable to submit this page. Please try again.'),
          );
          error.issues = result.issues || [];
          error.status = response.status;
          throw error;
        }
        return result;
      } catch (error) {
        lastError = error;
        const retryable = !error.status || error.status >= 502;
        if (!retryable || attempt === delays.length - 1) {
          if (!error.status) {
            throw new Error(
              'Could not reach the server. Please check your internet connection, wait a few seconds, and tap Next again — your answers are saved on this page.',
            );
          }
          throw error;
        }
      }
    }
    throw lastError;
  }

  async function handleNext() {
    if (page === 1 && !respondentId && !consent) {
      showToast('error', 'Please tick the consent box so we can send your answers to the project administrator.');
      return;
    }
    if (missingRequired.length) {
      setFieldErrors(Object.fromEntries(missingRequired.map((field) => [field.name, `${field.label} is required`])));
      showToast('error', 'Please complete the required fields before continuing.');
      return;
    }
    setSubmitting(true);
    try {
      const result = await submitPage(page);
      if (result.respondentId) setRespondentId(result.respondentId);
      if (!result.telegramDelivered) {
        showToast('warning', result.message);
      } else if (page < 4) {
        showToast('success', `Page ${page} sent. Thank you — please continue.`);
      }
      if (page < 4) {
        setUnlocked((value) => Math.max(value, page + 1));
        navigate(page + 1);
      } else {
        setLastEvent({
          eventId: result.eventId,
          submissionCount: result.submissionCount,
          telegramDelivered: result.telegramDelivered,
        });
        if (result.telegramDelivered) {
          showToast('success', 'Your complete response was submitted. Thank you!');
        }
      }
    } catch (error) {
      if (error.issues?.length) {
        setFieldErrors(Object.fromEntries(error.issues.map((issue) => [issue.field, issue.message])));
      }
      showToast('error', error.message || 'Something went wrong. Your answers are kept on this device — please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  function startNewResponse() {
    setAnswers({});
    setRespondentId('');
    setConsent(false);
    setUnlocked(1);
    setLastEvent(null);
    Object.values(STORAGE).forEach((key) => {
      if (key !== STORAGE.theme) sessionStorage.removeItem(key);
    });
    navigate(1);
    showToast('success', 'Started a fresh response.');
  }

  return (
    <main className="shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">N</span>
          <span>Nandi Project</span>
        </div>
        <button
          type="button"
          className="theme-toggle"
          onClick={() => setDark((value) => !value)}
          aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
        >
          {dark ? '☀' : '☾'}
        </button>
      </header>

      <div className="layout">
        <aside className="intro">
          <p className="eyebrow">A considered conversation</p>
          <h1>Your story,<br /><em>your way.</em></h1>
          <p className="intro-copy">
            A short, voluntary collection of the details, places and preferences that make you
            uniquely you. Each page is sent as soon as you finish it — no need to complete
            everything at once.
          </p>
          <ol className="step-list">
            {PAGES.map((step) => (
              <li key={step.number} className={step.number === page ? 'active' : step.number < page ? 'done' : ''}>
                <button
                  type="button"
                  disabled={step.number > Math.max(unlocked, page)}
                  onClick={() => navigate(step.number)}
                >
                  <span className="step-dot">{step.number < page ? '✓' : step.number}</span>
                  {step.eyebrow.split('/ ')[1]}
                </button>
              </li>
            ))}
          </ol>
          <p className="trust">🛡 Your choices stay yours. Optional fields can always be skipped.</p>
        </aside>

        <section className="form-panel" aria-label={`Page ${page} of 4`}>
          <div className="progress">
            <div className="progress-label">
              <span>Page {page} of 4</span>
              <span>{Math.round((page / 4) * 100)}%</span>
            </div>
            <div className="progress-track" role="progressbar" aria-valuenow={page} aria-valuemin="1" aria-valuemax="4">
              <div className="progress-value" style={{ width: `${(page / 4) * 100}%` }} />
            </div>
          </div>

          <div key={page} className="page-anim">
            <p className="eyebrow">{current.eyebrow}</p>
            <h2>{current.title}</h2>
            <p className="step-description">{current.description}</p>

            <form
              onSubmit={(event) => {
                event.preventDefault();
                handleNext();
              }}
            >
              <div className="fields">
                {current.fields.map((field) => (
                  <Field
                    key={field.name}
                    field={field}
                    value={answers[field.name] || ''}
                    error={fieldErrors[field.name]}
                    onChange={updateAnswer}
                  />
                ))}
              </div>

              {page === 4 && <Review answers={answers} />}

              {page === 1 && !respondentId && (
                <label className="consent">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(event) => setConsent(event.target.checked)}
                  />
                  <span>
                    <strong>Consent &amp; privacy:</strong> I understand that the information I
                    submit on each page is transmitted immediately to the project administrator
                    through Telegram, and is used only for this project's stated purpose. I will
                    not enter passwords, payment details, or other sensitive information.
                  </span>
                </label>
              )}

              {page === 4 && lastEvent && (
                <div className="complete-card" role="status">
                  <div className="success-icon" aria-hidden="true">✓</div>
                  <h3>Thank you — your perspective is in.</h3>
                  <dl className="reference">
                    <div><dt>Respondent ID</dt><dd>{respondentId}</dd></div>
                    <div><dt>Submission event</dt><dd>{lastEvent.eventId}</dd></div>
                    <div><dt>Page 4 submissions</dt><dd>{lastEvent.submissionCount}</dd></div>
                    <div>
                      <dt>Telegram</dt>
                      <dd>{lastEvent.telegramDelivered ? 'Delivered' : 'Saved — delivery pending'}</dd>
                    </div>
                  </dl>
                  <p className="muted">
                    You can edit your Page 4 answers and submit again — every submission is sent
                    as its own event and previous ones are kept.
                  </p>
                </div>
              )}

              <div className="actions">
                {page > 1 ? (
                  <button type="button" className="button secondary" disabled={submitting} onClick={() => navigate(page - 1)}>
                    ← Back
                  </button>
                ) : (
                  <span />
                )}
                <button type="submit" className="button primary" disabled={submitting}>
                  {submitting ? (
                    <><span className="spinner" aria-hidden="true" /> Sending…</>
                  ) : page === 4 ? (
                    lastEvent ? 'Submit Page 4 again' : 'Submit complete response'
                  ) : (
                    'Next →'
                  )}
                </button>
              </div>
            </form>

            {page === 4 && lastEvent && (
              <button type="button" className="button ghost" onClick={startNewResponse}>
                Start a new response
              </button>
            )}

            <p className="privacy-note">
              Each page is sent to the project administrator via Telegram when you press Next.
              Never share passwords or payment details here.
            </p>
          </div>
        </section>
      </div>

      {toast && (
        <div className={`toast ${toast.type}`} role="status" aria-live="polite">
          {toast.message}
          <button type="button" aria-label="Dismiss" onClick={() => setToast(null)}>×</button>
        </div>
      )}
    </main>
  );
}

function Field({ field, value, error, onChange }) {
  const id = `field-${field.name}`;
  return (
    <div className={field.area ? 'field full' : 'field'}>
      <label htmlFor={id}>
        {field.label} {field.required ? <b aria-hidden="true">*</b> : <small>Optional</small>}
      </label>
      {field.area ? (
        <textarea
          id={id}
          value={value}
          rows="4"
          maxLength={2000}
          placeholder="Write anything you would like us to know…"
          aria-invalid={Boolean(error)}
          onChange={(event) => onChange(field.name, event.target.value)}
        />
      ) : (
        <input
          id={id}
          value={value}
          maxLength={300}
          autoComplete={field.autocomplete || 'off'}
          placeholder={field.placeholder || 'Type your answer'}
          aria-invalid={Boolean(error)}
          onChange={(event) => onChange(field.name, event.target.value)}
        />
      )}
      {error && <span className="field-error">{error}</span>}
    </div>
  );
}

function Review({ answers }) {
  return (
    <div className="review">
      <div className="review-heading">
        <h3>Review your complete response</h3>
        <span>Check before submitting</span>
      </div>
      {PAGES.map((group) => (
        <div className="review-group" key={group.number}>
          <h4>{group.eyebrow.split('/ ')[1]}</h4>
          {group.fields.map((field) => (
            <div className="review-row" key={field.name}>
              <span>{field.label}</span>
              <strong>{String(answers[field.name] || '').trim() || 'Not provided'}</strong>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
