/* Stage 4 — offer preview, two-touch co-applicant nudge, co-applicant step (invite or "do it with me"),
   co-applicant KYC and the offer re-run. Policy (who is mandatory, who is offered) lives in data.jsx. */

const initialsOf = (n) => n.trim().split(/\s+/).filter(Boolean).map((w) => w[0]).filter((_, i, a) => i === 0 || i === a.length - 1).join('').toUpperCase();
const maskMob = (m) => '+91 ' + m.replace(/\s/g, '').replace(/^(\d{5})(\d{2})(\d{3})$/, '$1 ••$3');

/* Rule log for a co-applicant's checks: bureau hard rules always, income lane when financial */
function coappRuleLogs(c, log, fail) {
  if (!c.financial || !c.countIncome) {
    COAPP_NFB.forEach(([id, t]) => log(id, `${c.first}: ${t}`, fail && id === 'COAPP-NFB-06' ? 'FAIL' : 'PASS'));
    return;
  }
  log('COAPP-F-01', `${c.first}: bureau hit · CIBIL ${fail ? 'current overdue' : c.cibil}`, fail ? 'FAIL' : 'PASS');
  if (fail) return;
  log('COAPP-F-02', `${c.first}: hard rules 9/9 (NFB set)`, 'PASS');
  log('COAPP-F-03', `${c.first}: ${occOf(c.occ).lane} · net ${inr(c.net)} / month verified`, 'PASS');
  log('COAPP-F-04', `${c.first}: income counted in FOIR`, 'PASS');
}

/* Co-applicants on file, with live invite status. canAdd hides "Add another" (e.g. on the letter). */
function CoappList({ go, canAdd = true }) {
  const { data, set, log } = useJ();
  const cos = activeCoapps(data);
  if (!cos.length) return null;
  const advance = (c) => {
    const next = c.status === 'invited' ? 'progress' : 'done';
    const coapps = data.coapps.map((x) => (x.id === c.id ? { ...x, status: next } : x));
    log('COAPP-INVITE-' + c.id.toUpperCase(), `${c.first}: ${next === 'progress' ? 'opened the link · KYC in progress on own phone' : 'finished KYC on own phone'}`, next === 'done' ? 'PASS' : 'INFO');
    if (next === 'progress') { set({ coapps }); return; }
    coappRuleLogs(c, log, false);
    set({ coapps, rerunWith: c.first });
    go('rerun');
  };
  const steps = ['invited', 'progress', 'done'];
  return (
    <Fragment>
      <div className="o2-sec">Co-applicants on your file</div>
      {cos.map((c) => (
        <Fragment key={c.id}>
          <div className="person" style={{ alignItems: c.mode === 'invite' && c.status !== 'done' ? 'flex-start' : 'center' }}>
            <div className="av or">{c.initials}</div>
            <div className="pn"><b>{c.name}</b>
              <span>{c.rel} · {!c.financial ? 'non-financial' : c.countIncome ? 'income counts' : 'income not counted'} · {c.mode === 'invite' ? 'invite link' : 'done with you'}</span>
              {c.mode === 'invite' && c.status !== 'done' && c.status !== 'manual' && (
                <div className="status-steps">
                  {['Invited', 'In progress', 'Done'].map((l, i) => {
                    const k = steps.indexOf(c.status);
                    return <div key={l} className={i < k ? 'on' : i === k ? 'cur' : ''}><i />{l}</div>;
                  })}
                </div>
              )}
            </div>
            <span className={'tk-tag' + (c.status === 'done' ? '' : ' or')}>{c.status === 'done' ? 'Verified' : c.status === 'manual' ? 'In review' : c.status === 'progress' ? 'In progress' : 'Invited'}</span>
          </div>
          {c.mode === 'invite' && (c.status === 'invited' || c.status === 'progress') && (
            <div className="center" style={{ marginTop: -4, marginBottom: 10 }}>
              <DemoChip onClick={() => advance(c)}>{c.status === 'invited' ? `Simulate: ${c.first} opens the link` : `Simulate: ${c.first} finishes KYC`}</DemoChip>
            </div>
          )}
        </Fragment>
      ))}
      {canAdd && (cos.length < MAX_COAPPS
        ? <button className="link-btn" onClick={() => { set({ coappReason: null, coappMust: false }); go('coapp'); }}><Ic k="users" s={14} /> Add another co-applicant</button>
        : <div className="hint">Need more? Your RM can add them.</div>)}
    </Fragment>
  );
}

/* Offer preview: amount + tenure, mandatory check first, then the two-touch nudge */
function Offer({ go }) {
  const { sc, data, set, log } = useJ();
  const b = dealBase(sc), ask = data.ask || b.ask, p = personaOf(data);
  const cos = activeCoapps(data);
  const reason = mandatoryReason(data);
  const mustAdd = !!reason && cos.length === 0;
  const [ten, setTen] = useState(data.tenure || DEAL.tenureYrs);
  const o = offerFor(sc, coIncomeOf(data), ten);
  const [amt, setAmt] = useState(Math.min(ask, o.elig));
  const [sheet, setSheet] = useState(null); // { k: 'n1' | 'n2' | 'ltv' | 'age', from, yrs }
  const [earn, setEarn] = useState(data.coappEst || 35000);
  const [capHint, setCapHint] = useState(false);
  const nudge = data.nudge || {};

  useEffect(() => {
    if (mustAdd) { log('COAPP-MAND', reason, 'FLAG'); set({ coappReason: reason, coappMust: true }); go('coapp'); }
    else if (!data.offerShown) set({ offerShown: true });
  }, []);
  useEffect(() => { if (amt > o.elig) setAmt(o.elig); }, [o.elig]);
  if (mustAdd) return null;

  const min = 500000, max = Math.ceil(Math.max(ask, o.ltvLoan, o.elig + 250000) / 50000) * 50000;
  const emi = emiFor(amt, TERMS.cardRate, ten * 12);
  const Y = coappEstimate(o, earn), Z = Math.max(0, Y - o.elig);
  const emiY = emiFor(Y, TERMS.cardRate, ten * 12), emiE = emiFor(o.elig, TERMS.cardRate, ten * 12);
  const tenures = [...new Set([...TENURE_OPTIONS, ten])].sort((a, c) => a - c);
  const maxT = maxTenureAlone(data);

  const openNudge = (from) => {
    set({ nudge: { ...nudge, t1: true } });
    if (o.limit === 'LTV') {
      log('COAPP-NUDGE-1', `Shown on ${from === 'raise' ? 'raising the amount' : 'Continue'} · LTV-limited → no uplift promised`, 'INFO');
      setSheet({ k: 'ltv', from });
    } else {
      log('COAPP-NUDGE-1', `Shown on ${from === 'raise' ? 'raising the amount' : 'Continue'} · FOIR-limited at ${lakhS(o.elig)}`, 'INFO');
      setSheet({ k: 'n1', from });
    }
  };
  const onAmt = (v) => {
    if (v <= o.elig) { setAmt(v); setCapHint(false); return; }
    setAmt(o.elig);
    // touch 1 shows once, the first time they push past the offer (cash-salary personas always reach it via Continue too)
    if (!nudge.t1 && cos.length === 0) openNudge('raise');
    else setCapHint(true);
  };
  const goLock = () => { set({ ask: amt, tenure: ten }); log('OFFER', `Chosen ${lakhS(amt)} · ${ten} yrs · EMI ${inr(emi)}`, 'INFO'); go('lock'); };
  const goAdd = (why) => { set({ coappEst: earn, coappReason: why || null, coappMust: false }); go('coapp'); };
  const onContinue = () => { if (!nudge.t1 && cos.length === 0) openNudge('continue'); else goLock(); };
  const pickTen = (y) => {
    if (!tenureOk(data, y)) {
      log('COAPP-AGE', `Age ${ARJUN.age} + ${y} yrs = ${ARJUN.age + y} > ${p.ageLimit} at maturity`, 'FLAG');
      setSheet({ k: 'age', yrs: y }); return;
    }
    setTen(y);
  };

  return (
    <div className="app">
      <FlowHeader title="Your offer" sub="From verified data · not a sanction yet" stepNo={`Stage 4 / ${STAGE_COUNT}`} pct={44} onBack={() => go('fin')} />
      <div className="scroll"><div className="flow-body">
        <div className="elig-hero">
          <div className="lab2">You can borrow up to</div>
          <div className="big">{lakh(o.elig)}</div>
          <div className={'fit' + (ask <= o.elig ? '' : ' no')}>{ask <= o.elig ? <Check s={11} /> : <Ic k="info" s={13} />} {ask <= o.elig ? `Your ${lakh(ask)} request fits.` : `You asked for ${lakh(ask)}.`}</div>
          <div className="disc">{o.limit === 'FOIR'
            ? `Limited by your income: EMIs can take up to ${o.foirPct}% of ${cos.some((c) => c.status === 'done' && c.countIncome) ? 'your joint' : 'your'} take-home.`
            : `Limited by the property value: ${ltvCap(o.price) * 100}% of ${lakh(o.price)}.`} Valid {TERMS.offerValidDays} days once locked.</div>
        </div>

        <div className="slider-card">
          <div className="sh"><span>Loan amount</span><b>{inr(amt)}</b></div>
          <input className="range" type="range" min={min} max={max} step={10000} value={amt} onChange={(e) => onAmt(+e.target.value)} />
          <div className={'hint' + (capHint ? ' warn' : '')}>{capHint
            ? (o.limit === 'LTV' ? `The property value caps this at ${lakh(o.elig)}.` : `Your offer tops out at ${lakh(o.elig)}${cos.length < MAX_COAPPS ? '. Another earning co-applicant could raise it.' : '.'}`)
            : `Slide up to ${lakh(o.elig)}. Less is fine too.`}</div>
        </div>

        <div className="slider-card">
          <div className="sh"><span>Tenure</span><b>{ten} years</b></div>
          <div className="chips" style={{ marginTop: 10 }}>
            {tenures.map((y) => (
              <div key={y} className={'chip' + (ten === y ? ' on' : '')} onClick={() => pickTen(y)}>
                {y} yrs<small>{inr(emiFor(amt, TERMS.cardRate, y * 12))}/mo</small>
              </div>
            ))}
          </div>
          <div className="hint">{tenureOk(data, ten) && ten > maxT ? 'Kept by your younger earning co-applicant.' : `Up to ${maxT} years on your own (age ${p.ageLimit} at maturity).`}</div>
        </div>

        <div className="o2-terms" style={{ marginTop: 12 }}>
          <div className="o2-term"><div className="o2-tk">Rate</div><div className="o2-tv">{TERMS.cardRate}%</div><div className="o2-ts">floating</div></div>
          <div className="o2-term"><div className="o2-tk">EMI</div><div className="o2-tv">{inr(emi)}</div><div className="o2-ts">per month</div></div>
          <div className="o2-term"><div className="o2-tk">Valid</div><div className="o2-tv">{TERMS.offerValidDays} d</div><div className="o2-ts">once locked</div></div>
        </div>

        <CoappList go={go} />
        {cos.length === 0 && <div className="hint" style={{ marginTop: 12 }}>A family member who earns can join as co-applicant to raise your amount.</div>}
      </div></div>
      <HelpFab />
      <div className="cta-bar"><button className="btn" onClick={onContinue}>Continue to lock your offer <Ic k="arrow" s={16} c="#fff" /></button></div>

      {sheet && sheet.k === 'n1' && (
        <Sheet onClose={() => setSheet(null)}>
          <h3>Add an earning family member to reach about {lakh(Y)}</h3>
          <p className="lede">Your income caps this offer at {lakh(o.elig)}. A co-applicant&rsquo;s income is added to yours.</p>
          <div className="slider-card" style={{ marginTop: 0 }}>
            <div className="sh"><span>Roughly how much do they earn a month?</span><b>{inr(earn)}</b></div>
            <input className="range" type="range" min={10000} max={150000} step={1000} value={earn} onChange={(e) => setEarn(+e.target.value)} />
            <div className="hint">About <b>{lakh(Y)}</b>, subject to verification.{Y >= o.ltvLoan ? ' That is the most the property value allows.' : ''}</div>
          </div>
          <button className="btn teal" onClick={() => { log('COAPP-NUDGE-1', `Accepted · estimate ${inr(earn)}/mo → about ${lakhS(Y)}`, 'PASS'); goAdd(); }}>Yes, add</button>
          <button className="btn ghost" style={{ marginTop: 10 }} onClick={() => {
            log('COAPP-NUDGE-1', 'Declined', 'INFO');
            log('COAPP-NUDGE-2', `Shown · ${lakhS(Z)} and ${inr(emiY - emiE)}/mo EMI difference on the table`, 'INFO');
            set({ nudge: { ...nudge, t1: true, t2: true } }); setSheet({ k: 'n2', from: sheet.from });
          }}>No</button>
        </Sheet>
      )}
      {sheet && sheet.k === 'n2' && (
        <Sheet onClose={() => setSheet(null)}>
          <h3>You&rsquo;ll leave {lakh(Z)} on the table</h3>
          <p className="lede">With a co-applicant you could borrow about {lakh(Y)} instead of {lakh(o.elig)}. The EMI would be {inr(emiY)} a month, {inr(emiY - emiE)} more, from two incomes. Without one, the {lakh(Z)} comes from your own pocket.</p>
          <button className="btn teal" onClick={() => { log('COAPP-NUDGE-2', 'Accepted · adding a co-applicant', 'PASS'); goAdd(); }}>Add now</button>
          <button className="btn ghost" style={{ marginTop: 10 }} onClick={() => {
            log('COAPP-SKIP', `Skipped after two nudges · keeps ${lakhS(o.elig)}`, 'INFO');
            set({ nudge: { ...nudge, t1: true, t2: true, skipped: true } }); setSheet(null); goLock();
          }}>Skip</button>
        </Sheet>
      )}
      {sheet && sheet.k === 'ltv' && (
        <Sheet onClose={() => setSheet(null)}>
          <h3>A co-applicant won&rsquo;t raise this amount</h3>
          <p className="lede">The property value caps it: we can lend up to {ltvCap(o.price) * 100}% of {lakh(o.price)}, which is {lakh(o.ltvLoan)}. A bigger loan would need a bigger down payment, not more income.</p>
          <button className="btn teal" onClick={() => { setSheet(null); if (sheet.from === 'continue') goLock(); }}>{sheet.from === 'continue' ? 'Continue to lock' : 'Got it'}</button>
          <button className="btn ghost" style={{ marginTop: 10 }} onClick={() => goAdd()}>Add a co-applicant anyway</button>
        </Sheet>
      )}
      {sheet && sheet.k === 'age' && (
        <Sheet onClose={() => setSheet(null)}>
          <h3>{sheet.yrs} years runs past age {p.ageLimit}</h3>
          <p className="lede">You&rsquo;d be {ARJUN.age + sheet.yrs} when the loan ends. A younger earning co-applicant keeps the {sheet.yrs}-year tenure. Otherwise we cap it at {maxT} years.</p>
          <button className="btn teal" onClick={() => { set({ tenure: sheet.yrs }); goAdd(`Your ${sheet.yrs}-year tenure runs past age ${p.ageLimit}; a younger earning co-applicant keeps it.`); }}>Add a younger earning co-applicant</button>
          <button className="btn ghost" style={{ marginTop: 10 }} onClick={() => { log('COAPP-AGE', `Tenure capped at ${maxT} yrs`, 'INFO'); setTen(maxT); setSheet(null); }}>Cap at {maxT} years</button>
        </Sheet>
      )}
    </div>
  );
}

/* Pick the co-applicant, then how they do KYC */
function Coapp({ go }) {
  const { data, set, log } = useJ();
  const p = personaOf(data);
  const cos = activeCoapps(data);
  const must = !!data.coappMust && cos.length === 0;
  const coOwnerPending = data.owners && data.owners !== 'Just me' && !cos.some((c) => c.coOwner);
  const [view, setView] = useState('who');
  const [mode, setMode] = useState('withMe');
  const [f, setF] = useState({ rel: coOwnerPending ? 'Spouse' : '', occ: '', name: '', mobile: '', net: data.coappEst ? String(data.coappEst) : '', countIncome: true });
  const occ = occOf(f.occ);
  const fill = () => setF({ rel: COAPP_DEMO.rel, occ: COAPP_DEMO.occ, name: COAPP_DEMO.name, mobile: COAPP_DEMO.mobile, net: String(COAPP_DEMO.net), countIncome: true });
  const ok = f.rel && f.occ && f.name.trim().length > 2 && f.mobile.replace(/\s/g, '').length === 10 && (!occ.fin || !f.countIncome || +f.net > 0);
  const first = f.name.trim().split(/\s+/)[0] || 'them';
  const draft = () => {
    const isDemo = f.name.trim() === COAPP_DEMO.name;
    return {
      ...COAPP_DEMO, // identity fields for the demo sub-flows
      id: 'c' + ((data.coapps || []).length + 1), name: f.name.trim(), first, initials: initialsOf(f.name),
      rel: f.rel, occ: f.occ, financial: occ.fin, countIncome: occ.fin && f.countIncome,
      net: occ.fin && f.countIncome ? (isDemo ? COAPP_DEMO.net : +f.net) : 0,
      mobile: f.mobile, mobileMasked: maskMob(f.mobile),
      coOwner: coOwnerPending && f.rel === 'Spouse', mode,
    };
  };
  const back = view === 'who' ? (must ? undefined : () => go('offer')) : () => setView(view === 'invite' ? 'mode' : 'who');
  return (
    <div className="app">
      <FlowHeader title={view === 'who' ? 'Add a co-applicant' : view === 'mode' ? `How will ${first} do KYC?` : `Invite ${first}`}
        sub={must ? 'Required for this loan' : 'Optional · up to two'} stepNo={`Stage 4 / ${STAGE_COUNT}`} pct={48} onBack={back} />
      <div className="scroll"><div className="flow-body">
        {view === 'who' && <Fragment>
          {must
            ? <div className="info-note warn" style={{ marginBottom: 14 }}><span className="ni"><Ic k="alert" s={16} /></span><span><b>Required.</b> {data.coappReason}</span></div>
            : data.coappReason && <div className="info-note" style={{ marginBottom: 14 }}><span className="ni"><Ic k="info" s={16} /></span><span>{data.coappReason}</span></div>}
          <div className="field"><div className="lab">Relationship to you</div>
            <Seg options={p.offered} value={f.rel} onChange={(v) => setF({ ...f, rel: v })} />
            {coOwnerPending && <div className="hint">Your co-owner (spouse) must be on the loan.</div>}
            {p.note && <div className="hint">{p.note}</div>}
          </div>
          <div className="field"><div className="lab">What do they do?</div>
            <div className="chips">{OCCUPATIONS.map((x) => <div key={x.v} className={'chip' + (f.occ === x.v ? ' on' : '')} onClick={() => setF({ ...f, occ: x.v })}>{x.v}<small>{x.fin ? 'financial' : 'non-financial'}</small></div>)}</div>
            {f.occ && <div className="hint">{occ.fin ? `Financial co-applicant: their income can count. We check it via ${occ.lane}.` : 'Non-financial co-applicant: adds no income. Bureau hard rules only.'}</div>}
          </div>
          {occ.fin && f.occ && <Fragment>
            <Consent on={!f.countIncome} onToggle={() => setF({ ...f, countIncome: !f.countIncome })}>Don&rsquo;t count their income (they join as co-owner or guarantor only)</Consent>
            {f.countIncome && <div className="field"><div className="lab">Their monthly take-home (approx.)</div>
              <div className="ctrl"><span className="pre">₹</span><input inputMode="numeric" value={f.net} onChange={(e) => setF({ ...f, net: e.target.value.replace(/\D/g, '') })} /></div></div>}
          </Fragment>}
          <div className="field"><div className="lab">Full name (as on their ID)</div>
            <div className="ctrl"><input value={f.name} placeholder="e.g. Kavya Arjun Mehta" onChange={(e) => setF({ ...f, name: e.target.value })} /></div></div>
          <div className="field"><div className="lab">Their mobile</div>
            <div className="ctrl"><span className="pre">+91</span><input inputMode="numeric" value={f.mobile} onChange={(e) => setF({ ...f, mobile: e.target.value.replace(/[^\d ]/g, '').slice(0, 11) })} /></div>
            <div className="hint">Must be their own number, not yours.</div></div>
          <div className="center"><DemoChip onClick={fill}>Fill {COAPP_DEMO.first}&rsquo;s details</DemoChip></div>
        </Fragment>}

        {view === 'mode' && <Fragment>
          <div className="hub-intro">{first} needs a mobile OTP, PAN, Aadhaar, a selfie and bureau consent{occ.fin && f.countIncome ? ', plus bank data via Account Aggregator' : ''}.</div>
          <div className="choice">
            <div className={'choice-card' + (mode === 'invite' ? ' sel' : '')} onClick={() => setMode('invite')}>
              <div className="cc-ic"><Ic k="link" s={20} /></div>
              <div className="cc-body"><div className="cc-t">Send invite</div><div className="cc-d">A secure link to {first}&rsquo;s phone. You can lock your offer meanwhile; it rises when {first} finishes.</div></div><div className="radio" /></div>
            <div className={'choice-card' + (mode === 'withMe' ? ' sel' : '')} onClick={() => setMode('withMe')}>
              <div className="cc-ic"><Ic k="users" s={20} /></div>
              <div className="cc-body"><div className="cc-t">Do it with me</div><div className="cc-d">{first} is with you and completes KYC on this phone, with OTPs to {first}&rsquo;s own mobile.</div></div><div className="radio" /></div>
          </div>
        </Fragment>}

        {view === 'invite' && <Fragment>
          <div className="sms"><div className="sh"><b>UJJIVN · SMS to {maskMob(f.mobile)}</b><span>now</span></div>
            <p>{ARJUN.name} has added you as a co-applicant on home loan {DEAL.appId}. Verify in about 5 min: <a>ujjivansfb.in/co/K8f2</a> · valid 24 hrs · do not share.</p></div>
          <KV rows={[['Link valid', '24 hours'], ['Reminder', 'After 24 hours'], ['RM call', 'After 72 hours'], ['What they do', `OTP consent, PAN, Aadhaar, selfie, bureau${occ.fin && f.countIncome ? ', AA' : ''}`]]} />
          <div className="info-note"><span className="ni"><Ic k="info" s={16} /></span><span>You can lock your offer now. We&rsquo;ll re-run it when {first} finishes.</span></div>
        </Fragment>}
      </div></div>
      <div className="cta-bar">
        {view === 'who' && <button className={'btn' + (ok ? '' : ' off')} onClick={() => ok && setView('mode')}>Continue <Ic k="arrow" s={16} c="#fff" /></button>}
        {view === 'mode' && <button className="btn" onClick={() => {
          const d = draft();
          if (mode === 'invite') { setView('invite'); return; }
          log('COAPP-ADD', `${d.first} (${d.rel}, ${d.financial ? 'financial' : 'non-financial'}) · Do it with me`, 'INFO');
          set({ coappDraft: d }); go('coappKyc');
        }}>{mode === 'invite' ? 'Continue' : `Start ${first}'s KYC`} <Ic k="arrow" s={16} c="#fff" /></button>}
        {view === 'invite' && <button className="btn" onClick={() => {
          const d = { ...draft(), status: 'invited' };
          log('COAPP-ADD', `${d.first} (${d.rel}, ${d.financial ? 'financial' : 'non-financial'}) · Send invite`, 'INFO');
          log('COAPP-INVITE-' + d.id.toUpperCase(), `Link sent to ${d.mobileMasked} · valid 24 h · reminder 24 h · RM call 72 h`, 'INFO');
          set({ coapps: [...(data.coapps || []), d], coappMust: false, coappReason: null });
          go('offer');
        }}><Ic k="sms" s={16} c="#fff" /> Send invite</button>}
      </div>
    </div>
  );
}

/* Co-applicant present: consent in their name (OTP to their mobile), then the applicant's own KYC sub-flows */
function CoConsent({ who, onClose, onDone }) {
  const { log } = useJ();
  const [otp, setOtp] = useState('');
  return (
    <div className="sub">
      <SubHead title="Co-applicant consent" sub={`In ${who.first}'s name`} tag="CONSENT" onClose={onClose} />
      <div className="scroll"><div className="sub-body">
        <div className="consent-panel">
          <div className="cp-head"><div className="cp-logo"><Ic k="user" s={17} c="#fff" /></div><div><div className="cp-ht">{who.name}</div><div className="cp-hs">co-applicant · {who.rel.toLowerCase()} of {ARJUN.first}</div></div></div>
          {[['I agree to', `Be a co-applicant on ${DEAL.appId}`], ['Ujjivan may', 'Verify my PAN, Aadhaar and selfie'], ['and', who.financial && who.countIncome ? 'Check my credit report and bank data' : 'Check my credit report'], ['Confirmed by', `OTP to my mobile ${who.mobileMasked}`]].map(([k, v]) =>
            <div className="cp-row" key={k}><span className="cp-k">{k}</span><span className="cp-v">{v}</span></div>)}
        </div>
        <div className="otp-sent" style={{ marginTop: 14 }}>{who.first}, enter the code sent to <b>your</b> mobile <b>{who.mobileMasked}</b></div>
        <OtpRow value={otp} onChange={setOtp} demo="735204" /><ResendLine />
      </div></div>
      <div className="sub-cta"><button className={'btn teal' + (otp.length === 6 ? '' : ' off')} onClick={() => {
        if (otp.length !== 6) return;
        log('COAPP-C-00', `Consent in ${who.first}'s name · OTP to ${who.mobileMasked}, not the applicant's`, 'PASS');
        onDone(`OTP-confirmed on ${who.mobileMasked}`);
      }}>I agree</button></div>
    </div>
  );
}

function CoappKyc({ go }) {
  const { data, set, log } = useJ();
  const c = data.coappDraft || { ...COAPP_DEMO, id: 'c1', initials: 'KM', financial: true, countIncome: true, coOwner: false, mode: 'withMe' };
  const pre = 'COAPP-';
  const [open, setOpen] = useState(null);
  const [st, setSt] = useState({});
  const [fail, setFail] = useState(false);
  const [view, setView] = useState('hub');
  const [out, setOut] = useState(null);
  const done = (k, v) => { setSt({ ...st, [k]: v }); setOpen(null); };
  const aa = c.financial && c.countIncome;
  if (open === 'consent') return <CoConsent who={c} onClose={() => setOpen(null)} onDone={(v) => done('consent', v)} />;
  if (open === 'pan') return <PanVerify who={c} pre={pre} onClose={() => setOpen(null)} onDone={(v) => done('pan', v)} />;
  if (open === 'aadhaar') return <AadhaarDL who={c} pre={pre} onClose={() => setOpen(null)} onDone={(v) => done('aadhaar', v)} />;
  if (open === 'face') return <Liveness who={c} pre={pre} onClose={() => setOpen(null)} onDone={(v) => done('face', v)} />;
  if (open === 'consents') return <ConsentsTask who={c} pre={pre} aa={aa} onClose={() => setOpen(null)} onDone={(v) => done('consents', v)} />;

  if (view === 'check') return (
    <div className="sub"><Fetching title={`Checking ${c.first}'s details`} sub={aa ? `Bureau · ${occOf(c.occ).lane}` : 'Bureau hard rules only'}
      lines={fail ? [['Bureau report', 'FOUND'], ['Hard rules', '8 / 9']]
        : aa ? [['Bureau report', `CIBIL ${c.cibil}`], ['Hard rules', '9 / 9'], [occOf(c.occ).lane, `${inr(c.net)}/mo`], ['Income added to yours', 'YES']]
        : [['Bureau report', 'FOUND'], ['Hard rules', '9 / 9']]}
      onDone={() => {
        coappRuleLogs(c, log, fail);
        const o = fail ? (c.coOwner ? 'MANUAL' : 'FAIL') : 'PASS';
        log('COAPP-RESULT', o === 'PASS' ? `${c.first} added` : o === 'MANUAL' ? `${c.first} is a co-owner → credit review, not removed` : `${c.first} could not be added · reasons sent to ${c.first} only`, o);
        set({ coapps: [...(data.coapps || []).filter((x) => x.id !== c.id), { ...c, status: o === 'PASS' ? 'done' : o === 'MANUAL' ? 'manual' : 'failed' }], coappDraft: null, coappMust: false, coappReason: null, rerunWith: c.first });
        setOut(o); setView('res');
      }} /></div>
  );
  if (view === 'res') {
    if (out === 'PASS') return <SubDone title={`${c.first} is on your application`} chip={aa ? 'Income verified' : 'Non-financial · bureau clear'}
      line={aa ? `Verified. We'll now re-run your offer with ${c.first}'s income.` : `Verified as a non-financial co-applicant. We'll refresh your offer.`} cta="Re-run my offer" onDone={() => go('rerun')} />;
    if (out === 'MANUAL') return <SubDone warn title={`We'll review ${c.first}'s details`} chip="Credit review · you can keep going"
      line={`${c.first} co-owns the home, so our credit team reviews this instead of removing ${c.first}. Your offer stays as it is.`} cta="Back to my offer" onDone={() => go('offer')} />;
    return <SubDone warn title={`${c.first} could not be added`} chip="Your own offer is unchanged"
      line={`We've sent ${c.first} the reasons privately; they aren't shown here. You can add someone else or continue on your own.`} cta="Back to my offer" onDone={() => go('offer')} />;
  }

  const n = ['consent', 'pan', 'aadhaar', 'face', 'consents'].filter((k) => st[k]).length;
  return (
    <div className="app">
      <FlowHeader title={`${c.first}'s KYC`} sub={`${c.rel} · ${c.financial ? 'financial' : 'non-financial'} · on this phone`} stepNo={`Stage 4 / ${STAGE_COUNT}`} pct={50} onBack={() => go('coapp')} />
      <div className="scroll"><div className="flow-body">
        <div className="hub-intro">Hand the phone to <b>{c.first}</b>. Every OTP goes to {c.first}&rsquo;s own mobile or Aadhaar-linked mobile, never to {ARJUN.first}&rsquo;s.</div>
        <HubProgress done={n} total={5} />
        <Task icon="users" name="Consent" tag={`OTP to ${c.first}`} desc={`In ${c.first}'s name, confirmed on ${c.mobileMasked}.`} done={st.consent} onOpen={() => setOpen('consent')} />
        <Task icon="pan" name="PAN" desc="Checked with the Income Tax database." done={st.pan} locked={!st.consent} lockedText="Unlocks after consent." onOpen={() => setOpen('pan')} />
        <Task icon="aadhaar" name="Aadhaar e-KYC" tag="DigiLocker" desc={`OTP to ${c.first}'s Aadhaar-linked mobile.`} done={st.aadhaar} locked={!st.pan} lockedText="Unlocks after PAN." onOpen={() => setOpen('aadhaar')} />
        <Task icon="face" name="Live selfie" desc={`Matched to ${c.first}'s Aadhaar photo and checked against ${ARJUN.first}'s face.`} done={st.face} locked={!st.aadhaar} lockedText="Unlocks after Aadhaar." onOpen={() => setOpen('face')} />
        <Task icon="shield" name={aa ? 'Bureau & bank consent' : 'Bureau consent'} desc={aa ? 'Credit report and Account Aggregator, separately.' : 'Credit report only.'} done={st.consents} locked={!st.face} lockedText="Unlocks after the selfie." onOpen={() => setOpen('consents')} />
        <div className="center" style={{ marginTop: 6 }}><DemoChip onClick={() => setFail(!fail)}>{fail ? `Demo: ${c.first} will fail a bureau rule (tap to undo)` : `Demo: make ${c.first} fail a bureau rule`}</DemoChip></div>
      </div></div>
      <div className="cta-bar"><button className={'btn' + (n === 5 ? '' : ' off')} onClick={() => n === 5 && setView('check')}>{n === 5 ? `Check ${c.first}'s details` : 'Complete all five to continue'}</button></div>
    </div>
  );
}

/* Re-run the early BRE with the co-applicant. Guard: a locked offer never goes down. */
function Rerun({ go }) {
  const { sc, data, set, log } = useJ();
  const name = data.rerunWith || (activeCoapps(data)[0] || {}).first || 'your co-applicant';
  return <Engine eyebrow="EARLY BRE · RE-RUN" title={`Re-running your offer with ${name}`} unit="checks" total={3200}
    chips={['CO-INC', 'FOIR', 'LTV', 'B-02', 'COAPP-F', 'AGE', 'GUARD', 'CAP']}
    stages={[
      { t: 'Adding verified income', d: 'Only income that counts' },
      { t: 'Recomputing FOIR and LTV', d: 'Joint income, same property' },
      { t: 'Re-run guard', d: 'A locked offer never goes down' },
      { t: 'Revised offer', d: `Same rate · valid ${TERMS.offerValidDays} days once locked` },
    ]}
    onDone={() => {
      const ten = data.locked ? data.locked.tenure : data.tenure || DEAL.tenureYrs;
      const co = coIncomeOf(data);
      const now = offerFor(sc, co, ten);
      const prev = offerFor(sc, 0, ten);
      if (data.locked && now.elig < data.locked.amount) {
        const last = (data.coapps || []).find((c) => c.first === name);
        set({ coapps: data.coapps.map((c) => (c === last ? { ...c, countIncome: false } : c)) });
        log('RERUN-GUARD', `New ${lakhS(now.elig)} < locked ${lakhS(data.locked.amount)} → ${name}'s income dropped, locked offer kept`, 'FLAG');
      } else {
        log('RERUN', `With ${name}: income ${inr(now.inc)} · FOIR cap ${now.foirPct}% · offer ${lakhS(prev.elig)} → ${lakhS(now.elig)}${now.limit === 'LTV' ? ' (capped by property value)' : ''}`, 'PASS');
        if (data.locked) set({ eligNow: now.elig });
      }
      go(data.locked ? 'ips' : 'offer');
    }} />;
}
