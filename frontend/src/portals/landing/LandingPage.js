import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { INDIAN_STATES_AND_UTS } from '../../constants/profileOptions';
import { env } from '../../config/env';
import './LandingPage.css';

export default function LandingPage() {
  const [income, setIncome] = useState(250000);
  const [incomeInput, setIncomeInput] = useState('2,50,000');
  const [presetKey, setPresetKey] = useState('250000');
  const [state, setState] = useState('Karnataka');
  const [marks, setMarks] = useState(80);
  const [course, setCourse] = useState('undergraduate');

  // Rule evaluations
  const incomePass = income <= 800000;
  const marksPass = marks >= 75;
  const statePass = state === 'Karnataka';
  const coursePass = course === 'undergraduate' || course === 'postgraduate';

  const passCount = [incomePass, marksPass, statePass, coursePass].filter(Boolean).length;
  const isEligible = passCount === 4;

  const incomeText = income > 0 ? `₹${income.toLocaleString('en-IN')}` : '₹0';

  const handlePresetChange = (e) => {
    const val = e.target.value;
    setPresetKey(val);
    if (val !== 'custom') {
      const num = Number(val);
      setIncome(num);
      setIncomeInput(num.toLocaleString('en-IN'));
    }
  };

  const handleIncomeInputChange = (e) => {
    const raw = e.target.value;
    const digitsOnly = raw.replace(/\D/g, '');
    if (!digitsOnly) {
      setIncome(0);
      setIncomeInput('');
      setPresetKey('custom');
      return;
    }
    const num = parseInt(digitsOnly, 10);
    setIncome(num);
    setIncomeInput(num.toLocaleString('en-IN'));

    if (num <= 300000) {
      setPresetKey('250000');
    } else if (num <= 600000) {
      setPresetKey('550000');
    } else if (num <= 800000) {
      setPresetKey('750000');
    } else {
      setPresetKey('950000');
    }
  };

  return (
    <div className="landing-body">
      {/* SVG Sprite */}
      <svg style={{ display: 'none' }} aria-hidden="true">
        <symbol id="sn-logo" viewBox="0 0 560 128">
          <rect width="128" height="128" rx="28" fill="#1F4FD8" />
          <path d="M38 62v20c0 9 12 15 26 15s26-6 26-15V62L64 76z" fill="#fff" fillOpacity=".82" />
          <path d="M64 24 114 49 64 74 14 49z" fill="#fff" />
          <path d="M51 49l10 9 17-17" fill="none" stroke="#1F4FD8" strokeWidth="7" strokeLinecap="round" />
          <path d="M110 51v30" stroke="#F2B53D" strokeWidth="5" strokeLinecap="round" />
          <circle cx="110" cy="87" r="7" fill="#F2B53D" />
          <g fontFamily="'Bricolage Grotesque',sans-serif" fontSize="44" fontWeight="800">
            <text x="150" y="70" fill="currentColor">Scholarship</text>
            <text x="150" y="112" fill="#1F4FD8">
              Navigator <tspan fill="#F2B53D">AI</tspan>
            </text>
          </g>
        </symbol>
      </svg>

      {/* Header Navigation */}
      <header className="nav">
        <div className="c nav-i">
          <Link to="/" className="logo" aria-label="Home">
            <svg width="210" height="48" aria-hidden="true" style={{ display: 'block', height: '46px', width: 'auto' }}>
              <use href="#sn-logo" />
            </svg>
          </Link>
          <div className="nav-r">
            <nav className="nav-l" aria-label="Main menu">
              <a href="#how-it-works">How it works</a>
              <a href="#official-rules">Official rules</a>
              <a href="#who-its-for">Who it's for</a>
            </nav>
            <Link to="/get-started" className="btn btn-p btn-n">
              Try free
            </Link>
          </div>  
        </div>
      </header>

      <main>
        {/* Hero Section */}
        <section className="hero" id="hero">
          <div className="c hero-g">
            <div>
              <h1>Know which scholarships you qualify for, and why.</h1>
              <p>
                Find matching scholarships based on verified rules, not guesswork.
                Upload documents once and see clause-by-clause eligibility explanations.
              </p>
              <div className="acts">
                <Link to="/auth" className="btn btn-p">
                  Find my scholarships
                </Link>
                <a href="#how-it-works" className="btn btn-s">
                  See the 12 steps
                </a>
              </div>
            </div>

            {/* Interactive Checker Card */}
            <div className="card" id="checker" aria-label="Eligibility checker">
              <span className="tag">Sample data</span>
              <h2>Post-Matric Merit Grant</h2>
              <p className="sub">Test how live rule checks evaluate student eligibility against official clauses.</p>

              <form className="fg" onSubmit={(e) => e.preventDefault()}>
                <div className="f">
                  <label htmlFor="income-preset">Family income (presets)</label>
                  <select id="income-preset" value={presetKey} onChange={handlePresetChange}>
                    <option value={250000}>Up to ₹3,00,000</option>
                    <option value={550000}>₹3,00,001 to ₹6,00,000</option>
                    <option value={750000}>₹6,00,001 to ₹8,00,000</option>
                    <option value={950000}>Above ₹8,00,000</option>
                    <option value="custom">Custom amount...</option>
                  </select>
                </div>

                <div className="f">
                  <label htmlFor="income-input">Enter family income (₹)</label>
                  <div className="income-input-container">
                    <span className="income-prefix" aria-hidden="true">₹</span>
                    <input
                      type="text"
                      id="income-input"
                      placeholder="e.g. 2,50,000"
                      value={incomeInput}
                      onChange={handleIncomeInputChange}
                    />
                  </div>
                </div>

                <div className="f">
                  <label htmlFor="state">Home state</label>
                  <select id="state" value={state} onChange={(e) => setState(e.target.value)}>
                    {INDIAN_STATES_AND_UTS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                    <option value="Other">Other state</option>
                  </select>
                </div>

                <div className="f">
                  <label htmlFor="course">Course level</label>
                  <select id="course" value={course} onChange={(e) => setCourse(e.target.value)}>
                    <option value="undergraduate">Undergraduate</option>
                    <option value="postgraduate">Postgraduate</option>
                    <option value="higher-secondary">Higher secondary</option>
                    <option value="diploma">Diploma</option>
                  </select>
                </div>

                <div className="f fw">
                  <label htmlFor="marks">
                    <span>Marks percentage</span>
                    <span style={{ color: 'var(--b)' }}>{marks}%</span>
                  </label>
                  <div className="sw">
                    <input
                      type="range"
                      id="marks"
                      min="40"
                      max="100"
                      value={marks}
                      step="1"
                      onChange={(e) => setMarks(Number(e.target.value))}
                    />
                  </div>
                </div>
              </form>

              {/* Rules List */}
              <div className="rules" aria-label="Rules">
                <div className={`r-row ${incomePass ? 'pass' : 'fail'}`}>
                  <span className="r-ico" aria-hidden="true">{incomePass ? '✓' : '✗'}</span>
                  <div className="r-inf">
                    <span className="r-c">Income limit: family income up to ₹8,00,000</span>
                    <span className="r-v">Your value: <strong>{incomeText}</strong></span>
                    <span className="r-s">Source: Clause 2(a)</span>
                  </div>
                </div>

                <div className={`r-row ${marksPass ? 'pass' : 'fail'}`}>
                  <span className="r-ico" aria-hidden="true">{marksPass ? '✓' : '✗'}</span>
                  <div className="r-inf">
                    <span className="r-c">Minimum marks: 75% aggregate marks</span>
                    <span className="r-v">Your value: <strong>{marks}%</strong></span>
                    <span className="r-s">Source: Clause 4(b)</span>
                  </div>
                </div>

                <div className={`r-row ${statePass ? 'pass' : 'fail'}`}>
                  <span className="r-ico" aria-hidden="true">{statePass ? '✓' : '✗'}</span>
                  <div className="r-inf">
                    <span className="r-c">Domicile requirement: Karnataka</span>
                    <span className="r-v">Your value: <strong>{state}</strong></span>
                    <span className="r-s">Source: Clause 1(c)</span>
                  </div>
                </div>

                <div className={`r-row ${coursePass ? 'pass' : 'fail'}`}>
                  <span className="r-ico" aria-hidden="true">{coursePass ? '✓' : '✗'}</span>
                  <div className="r-inf">
                    <span className="r-c">Eligible courses: Undergraduate or Postgraduate</span>
                    <span className="r-v">Your value: <strong>{course.charAt(0).toUpperCase() + course.slice(1)}</strong></span>
                    <span className="r-s">Source: Clause 3(a)</span>
                  </div>
                </div>
              </div>

              {/* Verdict */}
              <div className={`verdict ${isEligible ? 'eligible' : 'ineligible'}`}>
                {isEligible
                  ? 'Eligible: all 4 conditions met'
                  : `Not eligible: ${4 - passCount} of 4 conditions not met`}
              </div>
            </div>
          </div>
        </section>

        {/* How It Works Section */}
        <section className="sec" id="how-it-works">
          <div className="c">
            <h2 className="sec-t">How Scholarship Navigator AI Works</h2>
            <p className="sec-p">
              We take the friction out of finding, evaluating, and applying for government, merit,
              and institutional scholarships.
            </p>

            <ol className="steps">
              <li>
                <strong>1. Create your master student profile</strong>
                Input your course, current marks, state, and category once. It takes less than 3 minutes.
              </li>
              <li>
                <strong>2. Upload verification documents once</strong>
                Upload marksheets and income certificates. AI extracts the fields for your instant confirmation.
              </li>
              <li>
                <strong>3. Real-time deterministic matching</strong>
                Every scholarship requirement is checked rule-by-rule against official published notification clauses.
              </li>
              <li>
                <strong>4. Track applications to disbursement</strong>
                Know exact deadlines, submit required documents, and track review status right through to award.
              </li>
            </ol>
          </div>
        </section>

        {/* Official Rules Section */}
        <section className="sec" id="official-rules">
          <div className="c">
            <div className="dark-b">
              <h2>Powered by Official Published Rules, Never Guesses</h2>
              <p>
                Unlike generic search engines or opaque AI bots, Scholarship Navigator AI relies on
                our deterministic rule engine. We link every single condition to the exact clause in the
                government gazette or provider guideline, so you can apply with complete confidence.
              </p>
            </div>
          </div>
        </section>

        {/* Who It's For Section */}
        <section className="sec" id="who-its-for">
          <div className="c">
            <h2 className="sec-t">Who It's For</h2>
            <p className="sec-p">Built for every participant in the scholarship ecosystem.</p>

            <div className="grps">
              <div className="grp">
                <h3>Students & Parents</h3>
                <p>Never miss a scholarship you qualify for. Understand the exact reasons for eligibility with transparent clause citations.</p>
              </div>
              <div className="grp">
                <h3>Colleges & Institutions</h3>
                <p>Guide and support your students, track applications, and ensure eligible pupils don't drop out due to lack of financial aid.</p>
              </div>
              <div className="grp">
                <h3>Scholarship Providers</h3>
                <p>Define structured eligibility rules, automate applicant screening, verify documents, and disburse grants transparently.</p>
              </div>
            </div>
          </div>
        </section>

        {/* Call To Action */}
        <section className="cta">
          <div className="c cta-i">
            <h2>Ready to find scholarships you qualify for?</h2>
            <p>Join students and colleges using transparent, rules-based scholarship matching.</p>
            <div className="acts" style={{ justifyContent: 'center' }}>
              <Link to="/get-started" className="btn btn-p btn-n">
                Try free
              </Link>
              <Link to="/auth" className="btn btn-s">
                Find my scholarships
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="ft">
        <div className="c">
          <div className="ft-grid">
            <div className="ft-col">
              <svg width="210" height="48" aria-hidden="true" style={{ display: 'block', height: '42px', width: 'auto', marginBottom: '1rem' }}>
                <use href="#sn-logo" />
              </svg>
              <p>Verified scholarship matching platform powered by official published rules.</p>
            </div>
            <div className="ft-col">
              <h4>Contact details</h4>
              <p>Email: <a href={`mailto:${env.supportEmail}`}>{env.supportEmail}</a></p>
            </div>
            <div className="ft-col">
              <h4>Useful links</h4>
              <ul className="ft-links">
                <li><a href="#how-it-works">How it works</a></li>
                <li><a href="#official-rules">Official rules</a></li>
                <li><a href="#who-its-for">Who it's for</a></li>
                <li><a href="#checker">Eligibility checker</a></li>
              </ul>
            </div>
            <div className="ft-col">
              <h4>Stay informed</h4>
              <p>Subscribe to our newsletter to get the latest scholarship news and updates.</p>
              <form className="ft-form" onSubmit={(e) => { e.preventDefault(); alert('Subscribed successfully!'); }}>
                <input type="email" placeholder="Your email address" required aria-label="Your email address" />
                <button type="submit" className="btn btn-p ft-sub-btn">Subscribe</button>
              </form>
            </div>
          </div>
          <div className="ft-b">
            <p>&copy; 2026 Scholarship Navigator AI. All rights reserved.</p>
            <p><a href="#">Privacy policy</a> &bull; <a href="#">Terms and conditions</a></p>
            <p className="disc">
              Scholarship Navigator AI provides guidance based on official published scholarship rules.
              Awarding decisions remain the sole jurisdiction of respective scholarship providers.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
