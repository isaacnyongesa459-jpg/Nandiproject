import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check, CircleHelp, Moon, ShieldCheck, Sun } from 'lucide-react';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:10000').replace(/\/$/, '');
const steps = [
  { eyebrow: '01 / Basics', title: 'Start with the essentials', description: 'A few details help us understand who is sharing this perspective.' },
  { eyebrow: '02 / Place', title: 'Tell us where you are', description: 'Location context helps us read preferences with more nuance.' },
  { eyebrow: '03 / Favourites', title: 'Make it personal', description: 'The little things say a lot. Share only what feels right.' },
  { eyebrow: '04 / Review', title: 'Check your answers', description: 'Review everything, add any final details, then submit one complete response.' }
];
const initial = { firstName: '', lastName: '', nickname: '', age: '', gender: '', country: '', callingCode: '', region: '', city: '', postalCode: '', language: '', timezone: '', colour: '', animal: '', food: '', music: '', sport: '', hobbies: '', season: '', education: '', occupation: '', interests: '', technology: '', socialActivities: '', comments: '' };
const pages = [
  [{ name: 'firstName', label: 'First name', required: true }, { name: 'lastName', label: 'Last name', required: true }, { name: 'nickname', label: 'Nickname', hint: 'Optional' }, { name: 'age', label: 'Age or age range', hint: 'Optional' }, { name: 'gender', label: 'Gender', hint: 'Optional' }, { name: 'country', label: 'Country of residence', required: true }],
  [{ name: 'country', label: 'Country', required: true }, { name: 'callingCode', label: 'Country calling code', hint: 'Optional' }, { name: 'region', label: 'Region / state / province', hint: 'Optional' }, { name: 'city', label: 'City', hint: 'Optional' }, { name: 'postalCode', label: 'ZIP / postal code', hint: 'Optional' }, { name: 'language', label: 'Preferred language', hint: 'Optional' }, { name: 'timezone', label: 'Time zone', hint: 'Optional' }],
  [{ name: 'colour', label: 'Favourite colour' }, { name: 'city', label: 'Favourite city' }, { name: 'country', label: 'Favourite country' }, { name: 'animal', label: 'Favourite animal or pet' }, { name: 'food', label: 'Favourite food' }, { name: 'music', label: 'Favourite music genre' }, { name: 'sport', label: 'Favourite sport' }, { name: 'hobbies', label: 'Favourite hobbies' }, { name: 'season', label: 'Favourite season' }],
  [{ name: 'education', label: 'Educational level' }, { name: 'occupation', label: 'Occupation or profession' }, { name: 'interests', label: 'Personal interests' }, { name: 'technology', label: 'Favourite technology' }, { name: 'socialActivities', label: 'Preferred social activities' }, { name: 'comments', label: 'Additional comments', area: true }]
];
const reviewGroups = [{ title: 'Basics', fields: pages[0] }, { title: 'Place', fields: pages[1] }, { title: 'Favourites', fields: pages[2] }, { title: 'More', fields: pages[3] }];

function App() {
  const [page, setPage] = useState(0);
  const [form, setForm] = useState(initial);
  const [submissionId, setSubmissionId] = useState('');
  const [consent, setConsent] = useState(false);
  const [dark, setDark] = useState(false);
  const [status, setStatus] = useState({ type: '', message: '' });
  const current = steps[page];
  const currentFields = pages[page];
  const requiredMissing = useMemo(() => currentFields.some((field) => field.required && !form[field.name].trim()), [currentFields, form]);
  function update(name, value) { setForm((previous) => ({ ...previous, [name]: value })); }
  function clearStatus() { setStatus({ type: '', message: '' }); }
  async function savePage(pageNumber, data) {
    const response = await fetch(`${API_BASE}/api/submissions/${pageNumber}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ submissionId: submissionId || undefined, data }) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'Unable to save this page.');
    setSubmissionId(result.submissionId);
    return result;
  }
  async function next() {
    clearStatus();
    if (page === 0 && !consent) return setStatus({ type: 'error', message: 'Please confirm your consent before continuing.' });
    if (requiredMissing) return setStatus({ type: 'error', message: 'Please complete the required fields before continuing.' });
    setStatus({ type: 'loading', message: page === 3 ? 'Submitting your complete response…' : 'Saving securely…' });
    try {
      const data = Object.fromEntries(currentFields.map(({ name }) => [name, form[name]]));
      const result = await savePage(page + 1, data);
      if (page === 3) { setPage(4); setStatus({ type: 'success', message: result.message || 'Your complete response was submitted.' }); }
      else { setPage((value) => value + 1); clearStatus(); }
    } catch (error) { setStatus({ type: 'error', message: error.message }); }
  }
  if (page > 3) return <main className="shell"><section className="complete-card"><div className="success-icon"><Check size={30} /></div><p className="eyebrow">Thank you</p><h1>Your perspective is in.</h1><p className="muted">Your responses were sent together as one complete submission.</p><div className="reference"><span>Anonymous reference</span><strong>{submissionId}</strong></div><button className="button secondary" onClick={() => { setForm(initial); setSubmissionId(''); setConsent(false); setPage(0); clearStatus(); }}>Start a new response <ArrowRight size={17} /></button></section></main>;
  return <main className={dark ? 'shell dark' : 'shell'}><div className="topbar"><div className="brand"><span className="brand-mark">N</span><span>Nandi Project</span></div><button className="theme-toggle" onClick={() => setDark((value) => !value)} aria-label="Toggle colour theme">{dark ? <Sun size={18} /> : <Moon size={18} />}</button></div><section className="layout"><aside className="intro"><div><p className="eyebrow">A considered conversation</p><h1>Your story,<br /><em>your way.</em></h1><p className="intro-copy">A short, voluntary collection of the details, places and preferences that make you uniquely you.</p></div><div className="trust"><ShieldCheck size={19} /><span>Your choices stay yours. Optional fields can always be skipped.</span></div></aside><section className="form-panel"><div className="progress"><div className="progress-label"><span>Step {page + 1} of 4</span><span>{Math.round(((page + 1) / 4) * 100)}%</span></div><div className="progress-track"><motion.div className="progress-value" animate={{ width: `${((page + 1) / 4) * 100}%` }} /></div></div><AnimatePresence mode="wait"><motion.div key={page} initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -18 }} transition={{ duration: .22 }}><p className="eyebrow">{current.eyebrow}</p><h2>{current.title}</h2><p className="step-description">{current.description}</p>{page < 3 ? <div className="fields">{currentFields.map((field) => <Field key={field.name} field={field} value={form[field.name]} onChange={update} />)}</div> : <><div className="fields">{currentFields.map((field) => <Field key={field.name} field={field} value={form[field.name]} onChange={update} />)}</div><div className="review"><div className="review-heading"><h3>Review your complete response</h3><span>Check before submitting</span></div>{reviewGroups.map((group) => <div className="review-group" key={group.title}><h4>{group.title}</h4>{group.fields.map((field) => <div className="review-row" key={field.name}><span>{field.label}</span><strong>{form[field.name].trim() || 'Not provided'}</strong></div>)}</div>)}</div></>}{page === 0 && <label className="consent"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} /><span>I understand that my responses will be sent to the project’s Telegram notification channel for the stated purpose.</span></label>}{status.message && <div className={`status ${status.type}`} role="status">{status.message}</div>}<div className="actions">{page > 0 ? <button className="button secondary" onClick={() => { clearStatus(); setPage((value) => value - 1); }}><ArrowLeft size={17} /> Back</button> : <span />}{<button className="button primary" onClick={next} disabled={status.type === 'loading'}>{page === 3 ? 'Submit all answers' : 'Continue'} <ArrowRight size={17} /></button>}</div><div className="privacy-note"><CircleHelp size={16} /><span>Never share passwords, payment details or other sensitive information here.</span></div></motion.div></AnimatePresence></section></section></main>;
}
function Field({ field, value, onChange }) { return <label className={field.area ? 'field full' : 'field'}><span>{field.label} {field.required ? <b>*</b> : <small>{field.hint || 'Optional'}</small>}</span>{field.area ? <textarea value={value} onChange={(event) => onChange(field.name, event.target.value)} rows="4" placeholder="Write anything you would like us to know…" /> : <input value={value} onChange={(event) => onChange(field.name, event.target.value)} placeholder="Type your answer" />}</label>; }
export default App;
