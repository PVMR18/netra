import { useState } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Camera,
  Car,
  Check,
  CreditCard,
  FileCheck2,
  Fingerprint,
  Lock,
  ScanFace,
  ScanLine,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  Sparkles,
  Stamp,
  Upload,
  UserSquare2,
} from 'lucide-react';
import {
  useAutoAdvance,
  useCountUp,
  usePointerGlow,
  useScrollReveal,
} from '../hooks/useLandingEffects';

interface LandingProps {
  onLaunch: () => void;
}

const DOC_CHIPS = [
  { label: 'Passport', Icon: BookOpen },
  { label: 'National ID', Icon: CreditCard },
  { label: 'Driving License', Icon: Car },
  { label: 'Visa', Icon: Stamp },
  { label: 'Photograph', Icon: UserSquare2 },
];

const STEPS = [
  {
    id: 'upload',
    Icon: Upload,
    title: 'Upload documents',
    body: 'Drop in a passport, national ID, driving license, visa or photograph. Each one is read automatically — name, birthdate, document number, dates and MRZ.',
    points: ['Drag & drop or browse', 'PDF and image support', 'Edit any field the scan got wrong'],
  },
  {
    id: 'capture',
    Icon: Camera,
    title: 'Capture the traveler live',
    body: 'A live camera capture is compared with the portraits on the documents, with a liveness check to catch printed photos and screen replays.',
    points: ['Live camera scan', 'Face match against every document', 'Spoof & liveness indicators'],
  },
  {
    id: 'verify',
    Icon: ShieldCheck,
    title: 'Get a clear verdict',
    body: 'Documents are cross-checked against each other and against their own MRZ checksums, then summarised as Cleared, Review or Flagged — with reasons.',
    points: ['Name, DOB & number cross-check', 'Expiry and validity checks', 'Printable officer report'],
  },
];

const FEATURES = [
  {
    Icon: FileCheck2,
    tone: 'indigo',
    title: 'Multi-document cross-check',
    body: 'Names, birthdates and document numbers are compared across every document the traveler presents.',
  },
  {
    Icon: ScanLine,
    tone: 'cyan',
    title: 'MRZ checksum validation',
    body: 'Machine-readable zones are parsed and every check digit verified, so altered data is easy to spot.',
  },
  {
    Icon: ScanFace,
    tone: 'violet',
    title: 'Live face match',
    body: 'The person at the desk is matched against document portraits with a confidence score per document.',
  },
  {
    Icon: Fingerprint,
    tone: 'amber',
    title: 'Liveness & spoof signals',
    body: 'Surfaces indicators of printed photos, screens and other presentation attacks.',
  },
  {
    Icon: BadgeCheck,
    tone: 'emerald',
    title: 'Security feature review',
    body: 'Observed security features and tampering indicators are listed for each scanned document.',
  },
  {
    Icon: Sparkles,
    tone: 'rose',
    title: 'Officer-ready report',
    body: 'One verdict, plain-language reasons and a print-friendly layout for the checkpoint.',
  },
];

const VERDICTS = [
  {
    key: 'cleared',
    label: 'Cleared',
    Icon: ShieldCheck,
    text: 'Everything lines up. Names, dates and numbers agree, documents are valid and the face matches.',
  },
  {
    key: 'review',
    label: 'Review',
    Icon: ShieldQuestion,
    text: 'Something needs a human look — a minor mismatch, a poor scan or an expiring document.',
  },
  {
    key: 'flagged',
    label: 'Flagged',
    Icon: ShieldAlert,
    text: 'A serious inconsistency: mismatched identity data, failed checksums or a face that does not match.',
  },
];

const HERO_CHECKS = ['Name matches', 'Date of birth matches', 'MRZ checksums valid', 'Face match'];

function Stat({ target, label, suffix = '' }: { target: number; label: string; suffix?: string }) {
  const { ref, value } = useCountUp<HTMLDivElement>(target);
  return (
    <div className="lp-stat" ref={ref}>
      <span className="lp-stat-num">
        {value}
        {suffix}
      </span>
      <span className="lp-stat-label">{label}</span>
    </div>
  );
}

function HeroCard() {
  const ref = usePointerGlow<HTMLDivElement>(9);
  return (
    <div className="lp-hero-visual" ref={ref}>
      <div className="lp-card-tilt">
        <div className="lp-id-card" aria-hidden="true">
          <div className="lp-id-head">
            <span className="lp-id-flag" />
            <span className="lp-id-title">TRAVEL DOCUMENT · SAMPLE</span>
          </div>
          <div className="lp-id-body">
            <div className="lp-id-photo">
              <div className="lp-id-face" />
              <span className="lp-bracket tl" />
              <span className="lp-bracket tr" />
              <span className="lp-bracket bl" />
              <span className="lp-bracket br" />
            </div>
            <div className="lp-id-fields">
              <span className="lp-line w80" />
              <span className="lp-line w60" />
              <span className="lp-line w70" />
              <span className="lp-line w40" />
            </div>
          </div>
          <div className="lp-mrz mono">
            <span>P&lt;XXXSAMPLE&lt;&lt;TRAVELER&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;</span>
            <span>X0000000&lt;0XXX0000000M0000000&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;00</span>
          </div>
          <span className="lp-scan-beam" />
        </div>

        <ul className="lp-check-stack" aria-label="Example verification checks">
          {HERO_CHECKS.map((c, i) => (
            <li key={c} className="lp-check-pill" style={{ animationDelay: `${1.1 + i * 0.7}s` }}>
              <span className="lp-check-icon">
                <Check size={12} strokeWidth={3} />
              </span>
              {c}
            </li>
          ))}
        </ul>
      </div>
      <p className="lp-illustration-note">Illustration with sample data</p>
    </div>
  );
}

function HowItWorks() {
  const [paused, setPaused] = useState(false);
  const { index, cycle, select } = useAutoAdvance(STEPS.length, 6000, paused);
  const step = STEPS[index];

  return (
    <div
      className="lp-how"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="lp-how-tabs" role="tablist" aria-label="How NETRA works">
        {STEPS.map((s, i) => {
          const active = i === index;
          return (
            <button
              key={s.id}
              type="button"
              role="tab"
              id={`lp-tab-${s.id}`}
              aria-selected={active}
              aria-controls="lp-how-panel"
              tabIndex={active ? 0 : -1}
              className={`lp-how-tab ${active ? 'active' : ''}`}
              onClick={() => select(i)}
            >
              <span className="lp-how-num">{i + 1}</span>
              <span className="lp-how-tab-title">{s.title}</span>
              {active && (
                <span
                  key={cycle}
                  className={`lp-how-progress ${paused ? 'paused' : ''}`}
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>

      <div
        className="lp-how-panel"
        role="tabpanel"
        id="lp-how-panel"
        aria-labelledby={`lp-tab-${step.id}`}
        key={step.id}
      >
        <div className={`lp-how-icon tone-${step.id}`}>
          <step.Icon size={30} />
        </div>
        <h3>{step.title}</h3>
        <p>{step.body}</p>
        <ul>
          {step.points.map((p) => (
            <li key={p}>
              <Check size={15} strokeWidth={3} /> {p}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function FeatureCard({ f }: { f: (typeof FEATURES)[number] }) {
  const ref = usePointerGlow<HTMLDivElement>();
  return (
    <div className="lp-feature reveal" ref={ref}>
      <span className={`lp-feature-icon tone-${f.tone}`}>
        <f.Icon size={22} />
      </span>
      <h3>{f.title}</h3>
      <p>{f.body}</p>
    </div>
  );
}

export default function Landing({ onLaunch }: LandingProps) {
  const rootRef = useScrollReveal<HTMLDivElement>();
  const [verdict, setVerdict] = useState(VERDICTS[0].key);
  const activeVerdict = VERDICTS.find((v) => v.key === verdict) ?? VERDICTS[0];

  return (
    <div className="lp" ref={rootRef}>
      <header className="lp-nav">
        <div className="lp-nav-inner">
          <a className="lp-brand" href="#top" aria-label="NETRA home">
            <span className="lp-brand-mark">
              <Shield size={18} />
            </span>
            <span className="lp-brand-text">NETRA</span>
          </a>
          <nav className="lp-nav-links" aria-label="Sections">
            <a href="#how">How it works</a>
            <a href="#features">Features</a>
            <a href="#verdicts">Verdicts</a>
          </nav>
          <button type="button" className="lp-btn lp-btn-glow lp-btn-sm" onClick={onLaunch}>
            Launch console <ArrowRight size={15} />
          </button>
        </div>
      </header>

      <main id="top">
        {/* Hero */}
        <section className="lp-hero">
          <div className="lp-orb lp-orb-a" aria-hidden="true" />
          <div className="lp-orb lp-orb-b" aria-hidden="true" />
          <div className="lp-orb lp-orb-c" aria-hidden="true" />
          <div className="lp-grid-bg" aria-hidden="true" />

          <div className="lp-hero-inner">
            <div className="lp-hero-copy">
              <span className="lp-eyebrow">
                <span className="lp-live-dot" /> AI-assisted identity verification
              </span>
              <h1>
                Verify every traveler,
                <span className="lp-gradient-text"> document by document.</span>
              </h1>
              <p className="lp-lead">
                NETRA cross-checks passports, IDs, licenses and visas against each other and
                against a live face capture — then gives the checkpoint officer one clear verdict.
              </p>
              <div className="lp-cta-row">
                <button type="button" className="lp-btn lp-btn-glow lp-btn-lg" onClick={onLaunch}>
                  Start an inspection <ArrowRight size={18} />
                </button>
                <a className="lp-btn lp-btn-outline lp-btn-lg" href="#how">
                  See how it works
                </a>
              </div>
              <div className="lp-stats">
                <Stat target={5} label="document types" />
                <Stat target={3} label="identity cross-checks" />
                <Stat target={1} label="live face match" />
              </div>
            </div>

            <HeroCard />
          </div>
        </section>

        {/* Document ticker */}
        <section className="lp-ticker" aria-label="Supported documents">
          <div className="lp-ticker-track">
            {[...DOC_CHIPS, ...DOC_CHIPS, ...DOC_CHIPS].map(({ label, Icon }, i) => (
              <span className="lp-ticker-chip" key={`${label}-${i}`} aria-hidden={i >= DOC_CHIPS.length}>
                <Icon size={16} /> {label}
              </span>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section className="lp-section" id="how">
          <div className="lp-section-head reveal">
            <span className="lp-kicker">How it works</span>
            <h2>Three steps from desk to decision</h2>
            <p>Pick a step to explore it — or let it play.</p>
          </div>
          <div className="reveal">
            <HowItWorks />
          </div>
        </section>

        {/* Features */}
        <section className="lp-section lp-section-tint" id="features">
          <div className="lp-section-head reveal">
            <span className="lp-kicker">Features</span>
            <h2>Built for the checkpoint, not the demo</h2>
            <p>Every check an officer would do by hand, done consistently every time.</p>
          </div>
          <div className="lp-feature-grid">
            {FEATURES.map((f) => (
              <FeatureCard key={f.title} f={f} />
            ))}
          </div>
        </section>

        {/* Verdicts */}
        <section className="lp-section" id="verdicts">
          <div className="lp-section-head reveal">
            <span className="lp-kicker">Verdicts</span>
            <h2>One answer the officer can act on</h2>
            <p>Select an outcome to see what it means.</p>
          </div>
          <div className="lp-verdicts reveal">
            <div className="lp-verdict-tabs" role="tablist" aria-label="Verdict outcomes">
              {VERDICTS.map((v) => (
                <button
                  key={v.key}
                  type="button"
                  role="tab"
                  aria-selected={v.key === verdict}
                  className={`lp-verdict-tab v-${v.key} ${v.key === verdict ? 'active' : ''}`}
                  onClick={() => setVerdict(v.key)}
                  onMouseEnter={() => setVerdict(v.key)}
                >
                  <v.Icon size={18} /> {v.label}
                </button>
              ))}
            </div>
            <div className={`lp-verdict-card v-${activeVerdict.key}`} key={activeVerdict.key} role="tabpanel">
              <span className="lp-verdict-icon">
                <activeVerdict.Icon size={34} />
              </span>
              <div>
                <h3>{activeVerdict.label}</h3>
                <p>{activeVerdict.text}</p>
              </div>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="lp-cta reveal">
          <div className="lp-cta-inner">
            <h2>Ready to run your first inspection?</h2>
            <p>Open the console, add a couple of documents and see the cross-check in action.</p>
            <button type="button" className="lp-btn lp-btn-white lp-btn-lg" onClick={onLaunch}>
              Launch console <ArrowRight size={18} />
            </button>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <span className="lp-brand-text">NETRA</span>
        <span className="lp-footer-note">
          <Lock size={13} /> Decision support for checkpoint officers — final judgement stays with a human.
        </span>
      </footer>
    </div>
  );
}
