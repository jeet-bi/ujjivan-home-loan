/* Stage 4 — early BRE (four layers) → offer preview. Stage 5 — lock + login fee → in-principle letter. */

const RULE_CHIPS = ['K-01', 'K-04', 'B-03', 'B-05', 'KO-FRAUD', 'KO-PAN', 'BUREAU', 'REPAY', 'APPETITE', 'BANKING', 'FOIR', 'RESIDUAL', 'LTV', 'EMPLOY', 'EMPLOYER', 'RESIDENCE', 'FOIR-LOAN', 'LTV-LOAN', 'CAP', 'DEV-01', 'DEV-02', 'FRAUD-SC', 'TRIANG'];

function Underwrite({ go }) {
  const { sc, data, set, log } = useJ();
  return <Engine eyebrow="UJJIVAN DECISION ENGINE · HL-BRE-4.2" title="Early BRE · building your offer" chips={RULE_CHIPS} unit="checks run" total={5200}
    stages={[
      { t: 'Layer 1 · Knock-outs', d: 'KYC, fraud, sanctions, current overdue, derogatory' },
      { t: 'Layer 2 · Risk scorecard', d: '10 factors · 1,000 points from verified data only' },
      { t: 'Layer 3 · Eligibility', d: 'Smaller of what your income repays and what the house allows' },
      { t: 'Layer 4 · Deviation check', d: 'No exceptions needed → straight-through' },
      { t: 'Preparing your offer preview', d: `Lock it within ${TERMS.offerValidDays} days` },
    ]}
    onDone={() => {
      const ask = data.ask || dealBase(sc).ask;
      const o = offerFor(sc, coIncomeOf(data), data.tenure || DEAL.tenureYrs);
      log('L1', 'No knock-out hit (KYC, fraud, sanctions, B-03, B-05, multiple PAN)', 'PASS');
      log('L2', `Scorecard ${TERMS.score} / 1,000 → Grade ${TERMS.grade} (10 short of A)`, 'PASS');
      log('L3', `FOIR loan ${lakhS(o.foirLoan)} · LTV loan ${lakhS(o.ltvLoan)} · ask ${lakhS(ask)} → ${lakhS(Math.min(ask, o.elig))} (${o.limit}-limited)`, ask <= o.elig ? 'PASS' : 'SOFT');
      log('L4', 'No deviation required', 'PASS');
      log('FRAUD', 'Vendor fraud score < 400 · triangulation no field < 70', 'PASS');
      log('S4', `OFFER_PREVIEW up to ${lakhS(o.elig)} — not a sanction; lock to get the letter`, 'PASS');
      set({ offerShown: true });
      go('offer');
    }} />;
}

/* Stage 5 — lock the offer and pay the login fee, in three short steps:
   1 · confirm the loan  2 · understand the fee  3 · pay  → success → letter.
   No offer, no fee; a KYC fail or decline never reaches this screen. */
const PAY_METHODS = [
  { v: 'UPI', d: 'Pay from any UPI app · instant', ic: 'phone', tag: 'Fastest' },
  { v: 'Debit or credit card', d: 'Visa, Mastercard, RuPay', ic: 'wallet' },
  { v: 'Net banking', d: 'All major banks', ic: 'bank' },
];
const LOCK_STEPS = ['Your loan', 'Login fee', 'Pay'];
function Lock({ go }) {
  const { sc, data, set, log } = useJ();
  const fee = TERMS.loginFee;
  const offerExists = !!data.offerShown && data.kycOutcome !== 'FAIL';
  const [ten, setTen] = useState(data.tenure || DEAL.tenureYrs);
  const o = offerFor(sc, coIncomeOf(data), ten);
  const [amt, setAmt] = useState(Math.min(data.ask || o.elig, o.elig));
  const [step, setStep] = useState(data.feePaid ? 'paid' : 0);
  const [ack, setAck] = useState(false);
  const [pay, setPay] = useState('UPI');
  const [ageSheet, setAgeSheet] = useState(null);
  const p = personaOf(data), maxT = maxTenureAlone(data);
  const cos = activeCoapps(data);
  const pending = cos.filter((c) => c.status !== 'done');
  useEffect(() => {
    if (data.feePaid) return;
    if (!offerExists) log('FEE-RULE', 'No offer yet → no fee asked', 'INFO');
    else log('FEE-RULE', data.kycOutcome === 'MANUAL' ? 'KYC review cleared · offer exists → fee allowed' : 'Offer exists · KYC passed · not a decline → fee allowed', 'PASS');
  }, []);
  useEffect(() => { if (amt > o.elig) setAmt(o.elig); }, [o.elig]);
  const emi = emiFor(amt, TERMS.cardRate, ten * 12);
  const tenures = [...new Set([...TENURE_OPTIONS, ten])].sort((a, b) => a - b);
  const pickTen = (y) => {
    if (tenureOk(data, y)) { setTen(y); return; }
    log('COAPP-AGE', `Age ${ARJUN.age} + ${y} yrs = ${ARJUN.age + y} > ${p.ageLimit} at maturity`, 'FLAG');
    setAgeSheet(y);
  };
  const locked = data.locked || { amount: amt, tenure: ten };

  if (!offerExists) return (
    <div className="app">
      <FlowHeader title="Lock your offer" stepNo={`Stage 5 / ${STAGE_COUNT}`} pct={54} onBack={() => go('kyc')} />
      <div className="scroll"><div className="flow-body">
        <div className="info-note"><span className="ni"><Ic k="info" s={16} /></span><span>There&rsquo;s no offer to lock yet, so there&rsquo;s nothing to pay. Finish your KYC and bank data first.</span></div>
      </div></div>
      <div className="cta-bar"><button className="btn" onClick={() => go('kyc')}>Go to KYC</button></div>
    </div>
  );
  if (step === 'paying') return (
    <div className="sub"><Fetching title={`Paying ${inr(fee.total)}`} sub={`${pay} · secure payment page`}
      lines={[[`Opening ${pay}`, ''], ['Payment authorised', inr(fee.total)], ['Receipt issued', 'RCPT-0482-01'], ['Offer reserved', `${TERMS.offerValidDays} days`]]}
      onDone={() => {
        set({ feePaid: true, locked: { amount: amt, tenure: ten }, ask: amt, tenure: ten });
        log('LOGIN-FEE', `PAID ${inr(fee.total)} (${inr(fee.base)} + GST ${inr(fee.gst)}) via ${pay} · covers all co-applicants`, 'PASS');
        log('LOCK', `${lakhS(amt)} · ${ten} yrs · reserved ${TERMS.offerValidDays} days`, 'PASS');
        setStep('done');
      }} /></div>
  );
  if (step === 'done') return <SubDone title="Your offer is locked" chip={`Paid ${inr(fee.total)} · receipt sent to your email`}
    line={`${inr(locked.amount)} for ${locked.tenure} years is reserved for you for ${TERMS.offerValidDays} days. Your in-principle letter is ready.`}
    cta="View my in-principle letter" onDone={() => go('ips')} />;
  if (step === 'paid') return (
    <div className="sub">
      <SubHead title="Offer locked" sub="Login fee paid" tag={`STAGE 5 / ${STAGE_COUNT}`} onBack={() => go('ips')} />
      <div className="scroll"><div className="sub-body">
        <div className="sub-lede"><div className="sl-ic ok"><Check s={24} /></div><h2>You&rsquo;re all set</h2><p>Your offer is reserved for {TERMS.offerValidDays} days. No second fee, even if your RM adds a co-applicant later.</p></div>
        <KV title="Receipt" rows={[['Locked amount', inr(locked.amount)], ['Tenure', `${locked.tenure} years`], ['Paid', inr(fee.total)], ['Receipt', 'RCPT-0482-01', 1]]} />
      </div></div>
      <div className="sub-cta"><button className="btn teal" onClick={() => go('ips')}>View my in-principle letter</button></div>
    </div>
  );

  const back = step === 0 ? () => go('offer') : () => setStep(step - 1);
  return (
    <div className="sub">
      <SubHead title="Lock your offer" sub={`Step ${step + 1} of 3 · ${LOCK_STEPS[step]}`} tag={`STAGE 5 / ${STAGE_COUNT}`} step={step} total={3} onBack={back} />
      <div className="scroll"><div className="sub-body">
        {step === 0 && <Fragment>
          <div className="elig-hero">
            <div className="lab2">Your monthly EMI</div>
            <div className="big">{inr(emi)}</div>
            <div className="disc">{inr(amt)} over {ten} years at {TERMS.cardRate}% floating</div>
          </div>
          <div className="slider-card">
            <div className="sh"><span>Loan amount</span><b>{inr(amt)}</b></div>
            <input className="range" type="range" min={500000} max={o.elig} step={10000} value={amt} onChange={(e) => setAmt(+e.target.value)} />
            <div className="hint">You can go up to {lakh(o.elig)}.</div>
          </div>
          <div className="slider-card">
            <div className="sh"><span>Tenure</span><b>{ten} years</b></div>
            <div className="chips" style={{ marginTop: 10 }}>
              {tenures.map((y) => <div key={y} className={'chip' + (ten === y ? ' on' : '')} onClick={() => pickTen(y)}>{y} yrs<small>{tenureOk(data, y) ? `${inr(emiFor(amt, TERMS.cardRate, y * 12))}/mo` : 'needs co-applicant'}</small></div>)}
            </div>
            <div className="hint">{ten > maxT ? 'Kept by your younger earning co-applicant.' : `Longer tenure, smaller EMI. Up to ${maxT} years on your own.`}</div>
          </div>
        </Fragment>}

        {step === 1 && <Fragment>
          <div className="fee-card">
            <div className="fee-lab">One-time login fee</div>
            <div className="fee-amt">{inr(fee.total)}</div>
            <div className="fee-sub">incl. GST · paid once for the whole application</div>
          </div>
          <div className="kv-title">What you get</div>
          <div className="bens">
            <div className="ben"><span className="tick"><Check s={11} /></span>{inr(amt)} for {ten} years reserved for {TERMS.offerValidDays} days</div>
            <div className="ben"><span className="tick"><Check s={11} /></span>Your in-principle letter, straight away</div>
            <div className="ben"><span className="tick"><Check s={11} /></span>Covers you and every co-applicant, with no second fee</div>
          </div>
          {pending.length > 0 && <div className="info-note" style={{ marginTop: 12 }}><span className="ni"><Ic k="clock" s={16} /></span>
            <span>{pending.map((c) => c.first).join(' and ')} {pending.length > 1 ? 'are' : 'is'} still verifying. You can pay now; we re-run your offer when they finish.</span></div>}
          <div className="info-note warn" style={{ marginTop: 12 }}><span className="ni"><Ic k="info" s={16} /></span><span><b>Non-refundable.</b> The fee covers our checks and isn&rsquo;t returned if you decide not to go ahead.</span></div>
          <details className="why" style={{ marginTop: 12 }}>
            <summary>See the breakdown <Ic k="chev" s={16} /></summary>
            <div className="wb"><KV rows={[['Login fee', inr(fee.base)], ['GST (18%)', inr(fee.gst)], ['Total', inr(fee.total)]]} /></div>
          </details>
          <div className="consents" style={{ marginTop: 6 }}>
            <Consent on={ack} onToggle={() => setAck(!ack)}>I understand the {inr(fee.total)} fee is non-refundable.</Consent>
          </div>
        </Fragment>}

        {step === 2 && <Fragment>
          <div className="pay-strip"><span>Paying Ujjivan SFB</span><b>{inr(fee.total)}</b></div>
          <div className="kv-title">Choose how to pay</div>
          <div className="choice">{PAY_METHODS.map((m) => (
            <div key={m.v} className={'choice-card' + (pay === m.v ? ' sel' : '')} onClick={() => setPay(m.v)}>
              <div className="cc-ic"><Ic k={m.ic} s={20} /></div>
              <div className="cc-body"><div className="cc-t">{m.v}{m.tag && <span className="tk-tag" style={{ marginLeft: 6 }}>{m.tag}</span>}</div><div className="cc-d">{m.d}</div></div><div className="radio" />
            </div>))}</div>
          <div className="hub-secure" style={{ marginTop: 14 }}><Ic k="lock" s={13} /> Secure payment · we never store your card or UPI PIN</div>
          <div className="hint center">This payment link stays valid for {fee.payLinkHrs} hours.</div>
        </Fragment>}
      </div></div>
      <div className="sub-cta">
        {step === 0 && <button className="btn" onClick={() => setStep(1)}>Looks good <Ic k="arrow" s={16} c="#fff" /></button>}
        {step === 1 && <button className={'btn' + (ack ? '' : ' off')} onClick={() => ack && setStep(2)}>Continue to pay {inr(fee.total)} <Ic k="arrow" s={16} c="#fff" /></button>}
        {step === 2 && <button className="btn" onClick={() => setStep('paying')}><Ic k="lock" s={16} c="#fff" /> Pay {inr(fee.total)} securely</button>}
      </div>
      {ageSheet && (
        <Sheet onClose={() => setAgeSheet(null)}>
          <h3>{ageSheet} years runs past age {p.ageLimit}</h3>
          <p className="lede">You&rsquo;d be {ARJUN.age + ageSheet} when the loan ends. A younger earning co-applicant keeps the {ageSheet}-year tenure. Otherwise we cap it at {maxT} years.</p>
          <button className="btn teal" onClick={() => { set({ tenure: ageSheet, coappReason: `Your ${ageSheet}-year tenure runs past age ${p.ageLimit}; a younger earning co-applicant keeps it.`, coappMust: false }); go('coapp'); }}>Add a younger earning co-applicant</button>
          <button className="btn ghost" style={{ marginTop: 10 }} onClick={() => { log('COAPP-AGE', `Tenure capped at ${maxT} yrs`, 'INFO'); setTen(maxT); setAgeSheet(null); }}>Cap at {maxT} years</button>
        </Sheet>
      )}
    </div>
  );
}

function InPrinciple({ go }) {
  const { sc, data, log } = useJ();
  const ten = data.locked ? data.locked.tenure : data.tenure || DEAL.tenureYrs, m = ten * 12;
  const o = offerFor(sc, coIncomeOf(data), ten);
  const ask = data.ask || dealBase(sc).ask;
  const amt = data.locked ? data.locked.amount : Math.min(ask, o.elig);
  const emi = emiFor(amt, TERMS.cardRate, m);
  const cos = activeCoapps(data);
  const joint = coIncomeOf(data) > 0;
  useEffect(() => { log('S5', `APPROVE_STP — in-principle letter issued after login fee${cos.length ? ` · co-applicants: ${cos.map((c) => c.first).join(', ')}` : ''}`, 'PASS'); }, []);
  return (
    <div className="app">
      <div className="o2-hero">
        <div className="o2-top"><div className="o2-back" onClick={() => go('lock')}><Ic k="back" s={15} c="#fff" /></div><div className="o2-eyebrow">OFFER LOCKED · IN-PRINCIPLE LETTER</div><div style={{ width: 32 }} /></div>
        <div className="o2-matched"><span className="o2-pulse" /> Issued on payment of the login fee · {data.finManual ? 'income reviewed by credit' : 'no human review needed'}</div>
        <div className="o2-approved">Congratulations {ARJUN.first}, you&rsquo;re approved for</div>
        <div className="o2-amount">{inr(amt)}</div>
        <div className="o2-amtlabel">home loan · subject to property clearance</div>
        <div className="o2-meta"><span>Valid till <b>{TERMS.ipsValidTill}</b></span><span>Ref <b className="mono" style={{ fontSize: 12 }}>{DEAL.appId}</b></span></div>
      </div>
      <div className="scroll"><div className="o2-body">
        <div className="o2-terms">
          <div className="o2-term"><div className="o2-tk">Rate</div><div className="o2-tv">{TERMS.cardRate}%</div><div className="o2-ts">floating · reset quarterly</div></div>
          <div className="o2-term"><div className="o2-tk">Tenure</div><div className="o2-tv">{m} mo</div><div className="o2-ts">{ten} years</div></div>
          <div className="o2-term"><div className="o2-tk">EMI</div><div className="o2-tv">{inr(emi)}</div><div className="o2-ts">per month</div></div>
        </div>
        <details className="why" style={{ marginTop: 12 }}>
          <summary>How we decided <Ic k="chev" s={16} /></summary>
          <div className="wb">
            <KV rows={[
              [joint ? 'Your joint income can repay up to' : 'Your salary can repay up to', lakh(o.foirLoan)], [`The house allows (${ltvCap(o.price) * 100}% of ${lakhS(o.price)})`, lakh(o.ltvLoan)],
              ['You locked', lakh(amt)], ['EMIs after this loan', `${Math.round((emi + ARJUN.existingEmi) / o.inc * 100)}% of ${joint ? 'joint ' : ''}take-home`],
              ['…once your personal loan ends', `${Math.round(emi / o.inc * 100)}% (in ${ARJUN.plLeft} months)`], ['Risk grade', `${TERMS.grade} · ${TERMS.score}/1,000`]]} />
            <div className="hint">You were 10 points short of Grade A (8.50%). Paying off the personal loan early would help at your next rate review.</div>
          </div>
        </details>
        {data.eligNow > amt && <div className="info-note ok" style={{ marginTop: 12 }}><span className="ni"><Check s={14} /></span>
          <span>With your co-applicant you&rsquo;re now eligible for up to <b>{lakh(data.eligNow)}</b>. Your RM can raise the locked amount before sanction, with no second fee.</span></div>}
        <CoappList go={go} />
        <div className="hint" style={{ marginTop: 8 }}>You can add or remove a co-applicant until sanction; no second fee.</div>
        <div className="o2-sec">Next: we check the house and the seller</div>
        <div className="bens">
          {[['Upload the property papers you have', 'Agreement to sell, seller’s sale deed, tax receipt…'],
            ['Invite your seller', 'He verifies identity, ownership and bank on his own phone (~10 min)'],
            ['Book the valuer’s visit', 'An empanelled valuer inspects the house — usually within 48 hrs'],
            ['Our lawyers check the title', '30-year title search, encumbrance and court records — no action from you']].map(([t, d]) => (
            <div className="ben" key={t}><span className="tick or"><Ic k="arrow" s={11} /></span><div>{t}<div className="hint" style={{ marginTop: 1 }}>{d}</div></div></div>
          ))}
        </div>
        <div className="info-note" style={{ marginTop: 14 }}><span className="ni"><Ic k="info" s={16} /></span>
          <span>This letter is non-binding. Your final offer and Key Facts Statement come once the property clears — usually 2–5 working days.</span></div>
        <div className="center"><button className="link-btn"><Ic k="download" s={14} /> Download sanction letter (PDF)</button></div>
      </div></div>
      <div className="cta-bar"><button className="btn" onClick={() => go('prop')}>Start property verification <Ic k="arrow" s={16} c="#fff" /></button></div>
    </div>
  );
}
