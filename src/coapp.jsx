/* Stage 4 — in-principle sanction (lock or increase), two-touch co-applicant nudge, co-applicant step (invite or "do it with me"),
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
  occOf(c.occ).docs.forEach((d, i) => log(`COAPP-DOC-0${i + 1}`, `${c.first}: ${d}`, 'PASS'));
}

/* Status label for a co-applicant */
const coStatus = (c) => (c.status === 'done' ? 'Verified' : c.status === 'manual' ? 'In review' : c.status === 'progress' ? 'In progress' : 'Invited');
const coMeta = (c) => `${c.rel} · ${!c.financial ? 'non-financial' : c.countIncome ? 'income counts' : 'income not counted'}`;

/* What removing c does to the amount (offer before the lock, locked amount after) */
function removalImpact(sc, data, c) {
  const ten = data.locked ? data.locked.tenure : data.tenure || DEAL.tenureYrs;
  const without = { ...data, coapps: data.coapps.map((x) => (x.id === c.id ? { ...x, status: 'removed' } : x)) };
  const now = offerFor(sc, coIncomeOf(data), ten).elig, after = offerFor(sc, coIncomeOf(without), ten).elig;
  const cur = data.locked ? data.locked.amount : Math.min(data.ask || dealBase(sc).ask, now);
  return { cur, after: Math.min(cur, after) };
}

/* Read-only roster: the applicant plus co-applicants (used in sheets and the re-run check) */
function Roster({ list, note }) {
  return (
    <div className="crew">
      <div className="crew-row me"><div className="crew-av">{ARJUN.initials}</div>
        <div className="crew-pn"><b>{ARJUN.name}</b><span>Applicant · you</span></div><span className="tk-tag">You</span></div>
      {list.map((c) => (
        <div className="crew-row" key={c.id}><div className="crew-av or">{c.initials}</div>
          <div className="crew-pn"><b>{c.name}</b><span>{coMeta(c)}</span></div>
          <span className={'tk-tag' + (c.status === 'done' ? '' : ' or')}>{coStatus(c)}</span></div>
      ))}
      {note && <div className="crew-foot">{note}</div>}
    </div>
  );
}

/* "Who's on this loan": everyone in one card. Tap a co-applicant for details and remove (two-step);
   a dashed row adds one. Used on the in-principle sanction page and the locked letter. */
function CoappList({ go, canAdd = true }) {
  const { sc, data, set, log } = useJ();
  const [open, setOpen] = useState(null);   // co-applicant id in the details sheet
  const [confirm, setConfirm] = useState(false);
  const cos = activeCoapps(data);
  const removed = removedCoapps(data);
  const joint = data.owners && data.owners !== 'Just me';
  const slots = MAX_COAPPS - cos.length;
  const advance = (c) => {
    const next = c.status === 'invited' ? 'progress' : 'done';
    const coapps = data.coapps.map((x) => (x.id === c.id ? { ...x, status: next } : x));
    log('COAPP-INVITE-' + c.id.toUpperCase(), `${c.first}: ${next === 'progress' ? 'opened the link · KYC in progress on own phone' : 'finished KYC on own phone'}`, next === 'done' ? 'PASS' : 'INFO');
    if (next === 'progress') { set({ coapps }); return; }
    coappRuleLogs(c, log, false);
    set({ coapps, rerunWith: c.first });
    go('rerun');
  };
  const close = () => { setOpen(null); setConfirm(false); };
  const doRemove = (c) => {
    const { cur, after } = removalImpact(sc, data, c);
    const patch = { coapps: data.coapps.map((x) => (x.id === c.id ? { ...x, status: 'removed', prevStatus: c.status, removedAt: Date.now(), lockedBefore: data.locked ? data.locked.amount : null } : x)) };
    if (data.locked && after < cur) patch.locked = { ...data.locked, amount: after };
    if (data.eligNow) patch.eligNow = null;
    set(patch);
    log('COAPP-REMOVE-' + c.id.toUpperCase(), `${c.first} removed by applicant${c.status === 'invited' || c.status === 'progress' ? ' · invite link cancelled' : ''}${after < cur ? ` · amount ${lakhS(cur)} → ${lakhS(after)}` : ' · amount unchanged'} · details kept for one-tap add-back`, after < cur ? 'FLAG' : 'INFO');
    close();
  };
  const steps = ['invited', 'progress', 'done'];
  const oc = open && cos.find((c) => c.id === open);
  const oi = oc && removalImpact(sc, data, oc);
  const pending = oc && (oc.status === 'invited' || oc.status === 'progress');
  const locksIn = oc && oc.coOwner && joint;
  return (
    <Fragment>
      <div className="o2-sec">Who&rsquo;s on this loan</div>
      <div className="crew">
        <div className="crew-row me"><div className="crew-av">{ARJUN.initials}</div>
          <div className="crew-pn"><b>{ARJUN.name}</b><span>Applicant · you</span></div><span className="tk-tag">You</span></div>
        {cos.map((c) => (
          <div className="crew-item" key={c.id}>
            <button className="crew-row tap" onClick={() => setOpen(c.id)} aria-label={`${c.name}: details and remove`}>
              <div className="crew-av or">{c.initials}</div>
              <div className="crew-pn"><b>{c.name}</b><span>{coMeta(c)} · {c.mode === 'invite' ? 'invite link' : 'done with you'}</span></div>
              <span className={'tk-tag' + (c.status === 'done' ? '' : ' or')}>{coStatus(c)}</span>
              <span className="crew-chev"><Ic k="chev" s={16} /></span>
            </button>
            {c.mode === 'invite' && (c.status === 'invited' || c.status === 'progress') && (
              <div className="crew-sub">
                <div className="status-steps" style={{ margin: '0 0 8px' }}>
                  {['Invited', 'In progress', 'Done'].map((l, i) => {
                    const k = steps.indexOf(c.status);
                    return <div key={l} className={i < k ? 'on' : i === k ? 'cur' : ''}><i />{l}</div>;
                  })}
                </div>
                <div className="center"><DemoChip onClick={() => advance(c)}>{c.status === 'invited' ? `Simulate: ${c.first} opens the link` : `Simulate: ${c.first} finishes KYC`}</DemoChip></div>
              </div>
            )}
          </div>
        ))}
        {canAdd && slots > 0 && (
          <button className="crew-add" onClick={() => { set({ coappReason: null, coappMust: false }); go('coapp'); }}>
            <span className="crew-plus"><Ic k="users" s={16} /></span>
            <span className="crew-pn"><b>{cos.length ? 'Add another co-applicant' : 'Add a co-applicant'}</b>
              <span>{removed.length ? `Add ${removed[0].first} back in one tap, or someone new` : `Optional · up to ${MAX_COAPPS} · share the loan or raise the amount`}</span></span>
            <span className="crew-chev"><Ic k="chev" s={16} /></span>
          </button>
        )}
        <div className="crew-foot">{canAdd && slots <= 0 ? `That’s the maximum of ${MAX_COAPPS}. Remove one to add someone else.` : cos.length ? 'Tap a person to see details or remove them.' : 'Just you for now.'}</div>
      </div>

      {oc && (
        <Sheet onClose={close}>
          {!confirm ? (
            <Fragment>
              <div className="crew-head"><div className="crew-av or lg">{oc.initials}</div><div><h3 style={{ margin: 0 }}>{oc.name}</h3><div className="hint" style={{ marginTop: 2 }}>{oc.rel} · co-applicant</div></div></div>
              <KV rows={[
                ['Status', <span className={oc.status === 'done' ? 'ok' : ''}>{coStatus(oc)}</span>],
                ['Role', oc.financial ? 'Financial co-applicant' : 'Non-financial co-applicant'],
                ['Income', oc.financial && oc.countIncome ? `${inr(oc.net)} / month, counted` : 'Not counted'],
                ['Effect on your amount', oi.after < oi.cur ? <span className="ok">+{lakh(oi.cur - oi.after)}</span> : 'No change'],
                ['KYC', oc.mode === 'invite' ? 'On their own phone (invite link)' : 'Done with you on this phone']]} />
              {locksIn
                ? <div className="info-note"><span className="ni"><Ic k="lock" s={16} /></span><span>{oc.first} co-owns the home, so {oc.first} must stay on the loan.</span></div>
                : <button className="btn ghost danger-ghost" onClick={() => setConfirm(true)}><Ic k="close" s={14} /> Remove {oc.first} from this loan</button>}
              <button className="btn" style={{ marginTop: 10 }} onClick={close}>Done</button>
            </Fragment>
          ) : (
            <Fragment>
              <h3>Remove {oc.first}?</h3>
              <p className="lede">
                {pending ? `${oc.first}’s invite link stops working and anything shared so far is set aside. ` : `${oc.first} comes off your application. `}
                {oi.after < oi.cur
                  ? <Fragment>Your {data.locked ? 'locked amount' : 'offer'} counts {oc.first}&rsquo;s income, so it drops from <b>{lakh(oi.cur)}</b> to <b>{lakh(oi.after)}</b>.</Fragment>
                  : <Fragment>Your {data.locked ? 'locked amount' : 'offer'} stays at <b>{lakh(oi.cur)}</b>.</Fragment>}
              </p>
              <div className="kv-title">On the loan after this</div>
              <Roster list={cos.filter((c) => c.id !== oc.id)} />
              <div className="info-note ok" style={{ marginBottom: 14 }}><span className="ni"><Check s={14} /></span>
                <span>Changed your mind later? Add {oc.first} back from &ldquo;Add a co-applicant&rdquo;{oc.status === 'done' ? ' with no new documents or checks' : ''}.{data.locked ? ' No second login fee.' : ''}</span></div>
              <button className="btn danger" onClick={() => doRemove(oc)}>Yes, remove {oc.first}</button>
              <button className="btn ghost" style={{ marginTop: 10 }} onClick={() => setConfirm(false)}>Keep {oc.first}</button>
            </Fragment>
          )}
        </Sheet>
      )}
    </Fragment>
  );
}

/* In-principle sanction (previous page design), before the fee. Two ways forward:
   primary "Lock this offer" (skips the co-applicant, so it carries the two-touch nudge) and
   secondary "Increase loan amount" (co-applicant path; honest about when a co-applicant can't help). */
function Offer({ go }) {
  const { sc, data, set, log } = useJ();
  const b = dealBase(sc), ask = data.ask || b.ask;
  const cos = activeCoapps(data);
  const reason = mandatoryReason(data);
  const mustAdd = !!reason && cos.length === 0;
  const ten = data.tenure || DEAL.tenureYrs, m = ten * 12;
  const o = offerFor(sc, coIncomeOf(data), ten);
  const amt = Math.min(ask, o.elig);
  const [sheet, setSheet] = useState(null); // 'inc' | 'n1' | 'n2'
  const [earn, setEarn] = useState(data.coappEst || 35000);
  const nudge = data.nudge || {};
  const joint = coIncomeOf(data) > 0;

  useEffect(() => {
    if (mustAdd) { log('COAPP-MAND', reason, 'FLAG'); set({ coappReason: reason, coappMust: true }); go('coapp'); }
    else if (!data.offerShown) set({ offerShown: true });
  }, []);
  if (mustAdd) return null;

  const emi = emiFor(amt, TERMS.cardRate, m);
  const Y = coappEstimate(o, earn), Z = Math.max(0, Y - o.elig);
  const emiY = emiFor(Y, TERMS.cardRate, m), emiE = emiFor(o.elig, TERMS.cardRate, m);
  const canAdd = cos.length < MAX_COAPPS;
  const helps = o.limit === 'FOIR'; // a co-applicant's income only helps when income is the limit

  const goLock = () => { set({ ask: amt, tenure: ten }); log('OFFER', `Lock chosen · ${lakhS(amt)} · ${ten} yrs · EMI ${inr(emi)}`, 'INFO'); go('lock'); };
  const goAdd = () => { set({ coappEst: earn, coappReason: null, coappMust: false }); go('coapp'); };
  const onLock = () => {
    if (cos.length === 0 && !nudge.t1 && helps && canAdd) {
      set({ nudge: { ...nudge, t1: true } });
      log('COAPP-NUDGE-1', `Shown on "Lock this offer" · FOIR-limited at ${lakhS(o.elig)}`, 'INFO');
      setSheet('n1'); return;
    }
    if (cos.length === 0 && !helps) log('COAPP-NUDGE-1', `Not shown · LTV-limited, a co-applicant would not raise ${lakhS(o.elig)}`, 'INFO');
    goLock();
  };
  const onIncrease = () => {
    log('INCREASE', `Customer chose "Increase loan amount" · ${o.limit}-limited at ${lakhS(o.elig)}`, 'INFO');
    setSheet('inc');
  };

  return (
    <div className="app">
      <div className="o2-hero">
        <div className="o2-top"><div className="o2-back" onClick={() => go('fin')}><Ic k="back" s={15} c="#fff" /></div><div className="o2-eyebrow">IN-PRINCIPLE SANCTION</div><div style={{ width: 32 }} /></div>
        <div className="o2-matched"><span className="o2-pulse" /> {data.finManual ? 'Income reviewed by our credit team · then decided by the engine' : 'Decided in 4 min 52 s · no human review needed'}</div>
        <div className="o2-approved">Congratulations {ARJUN.first}, you&rsquo;re approved for</div>
        <div className="o2-amount">{inr(amt)}</div>
        <div className="o2-amtlabel">home loan · subject to property clearance</div>
        <div className="o2-meta"><span>Valid <b>{TERMS.offerValidDays} days</b> once locked</span><span>Ref <b className="mono" style={{ fontSize: 12 }}>{DEAL.appId}</b></span></div>
      </div>
      <div className="scroll"><div className="o2-body">
        <div className="o2-terms">
          <div className="o2-term"><div className="o2-tk">Rate</div><div className="o2-tv">{TERMS.cardRate}%</div><div className="o2-ts">floating · reset quarterly</div></div>
          <div className="o2-term"><div className="o2-tk">Tenure</div><div className="o2-tv">{m} mo</div><div className="o2-ts">{ten} years</div></div>
          <div className="o2-term"><div className="o2-tk">EMI</div><div className="o2-tv">{inr(emi)}</div><div className="o2-ts">per month</div></div>
        </div>
        {ask > o.elig && <div className="info-note warn" style={{ marginTop: 12 }}><span className="ni"><Ic k="info" s={16} /></span>
          <span>You asked for {lakh(ask)}. {helps ? `Your ${joint ? 'joint ' : ''}income caps this offer at ${lakh(o.elig)}.` : `The property value caps this offer at ${lakh(o.elig)}.`}</span></div>}
        <details className="why" style={{ marginTop: 12 }}>
          <summary>How we decided <Ic k="chev" s={16} /></summary>
          <div className="wb">
            <KV rows={[
              [joint ? 'Your joint income can repay up to' : 'Your salary can repay up to', lakh(o.foirLoan)], [`The house allows (${ltvCap(o.price) * 100}% of ${lakhS(o.price)})`, lakh(o.ltvLoan)],
              ['You asked for', lakh(ask)], ['EMIs after this loan', `${Math.round((emi + ARJUN.existingEmi) / o.inc * 100)}% of ${joint ? 'joint ' : ''}take-home`],
              ['…once your personal loan ends', `${Math.round(emi / o.inc * 100)}% (in ${ARJUN.plLeft} months)`], ['Risk grade', `${TERMS.grade} · ${TERMS.score}/1,000`]]} />
            <div className="hint">You were 10 points short of Grade A (8.50%). Paying off the personal loan early would help at your next rate review.</div>
          </div>
        </details>
        <CoappList go={go} />
        <div className="o2-sec">Next: we check the house and the seller</div>
        <div className="bens">
          {[['Lock your offer', `A one-time login fee of ${inr(TERMS.loginFee.total)} reserves it for ${TERMS.offerValidDays} days`],
            ['Upload the property papers you have', 'Agreement to sell, seller’s sale deed, tax receipt…'],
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
      <div className="cta-bar">
        <button className="btn" onClick={onLock}><Ic k="lock" s={16} c="#fff" /> Lock this offer</button>
        {canAdd ? <button className="btn ghost" style={{ marginTop: 10 }} onClick={onIncrease}>Increase loan amount</button>
          : <div className="hint center" style={{ marginTop: 8 }}>Two co-applicants added. Need more? Your RM can add them.</div>}
      </div>

      {sheet === 'inc' && (
        <Sheet onClose={() => setSheet(null)}>
          <h3>Increase your loan amount</h3>
          {amt < o.elig && <p className="lede">On your own you can already go up to <b>{lakh(o.elig)}</b>.
            <span className="link-btn" style={{ display: 'inline', padding: 0, marginLeft: 6 }} onClick={() => { set({ ask: o.elig }); log('INCREASE', `Raised to ${lakhS(o.elig)} without a co-applicant`, 'PASS'); setSheet(null); }}>Use {lakh(o.elig)}</span></p>}
          {helps ? (
            <Fragment>
              <p className="lede">Above that, add an earning family member as co-applicant. Their income is added to yours.</p>
              <div className="slider-card" style={{ marginTop: 0 }}>
                <div className="sh"><span>Roughly how much do they earn a month?</span><b>{inr(earn)}</b></div>
                <input className="range" type="range" min={10000} max={150000} step={1000} value={earn} onChange={(e) => setEarn(+e.target.value)} />
                <div className="hint">You could reach about <b>{lakh(Y)}</b>, subject to verification.{Y >= o.ltvLoan ? ' That is the most the property value allows.' : ''}</div>
              </div>
              <button className="btn teal" onClick={() => { log('COAPP-ADD-INTENT', `Increase via co-applicant · estimate ${inr(earn)}/mo → about ${lakhS(Y)}`, 'PASS'); goAdd(); }}><Ic k="users" s={16} c="#fff" /> Add a co-applicant</button>
              <button className="btn ghost" style={{ marginTop: 10 }} onClick={() => setSheet(null)}>Not now</button>
            </Fragment>
          ) : (
            <Fragment>
              <p className="lede"><b>A co-applicant won&rsquo;t raise this amount.</b> The property value caps it: we can lend up to {ltvCap(o.price) * 100}% of {lakh(o.price)}, which is {lakh(o.ltvLoan)}. A bigger loan would need a bigger down payment, not more income.</p>
              <button className="btn teal" onClick={() => { setSheet(null); goLock(); }}><Ic k="lock" s={16} c="#fff" /> Lock this offer</button>
              <button className="btn ghost" style={{ marginTop: 10 }} onClick={() => { log('COAPP-ADD-INTENT', 'Added anyway (no uplift possible, e.g. co-owner)', 'INFO'); goAdd(); }}>Add a co-applicant anyway</button>
            </Fragment>
          )}
        </Sheet>
      )}
      {sheet === 'n1' && (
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
            set({ nudge: { ...nudge, t1: true, t2: true } }); setSheet('n2');
          }}>No</button>
        </Sheet>
      )}
      {sheet === 'n2' && (
        <Sheet onClose={() => setSheet(null)}>
          <h3>You&rsquo;ll leave {lakh(Z)} on the table</h3>
          <p className="lede">With a co-applicant you could borrow about {lakh(Y)} instead of {lakh(o.elig)}. The EMI would be {inr(emiY)} a month, {inr(emiY - emiE)} more, from two incomes. Without one, the {lakh(Z)} comes from your own pocket.</p>
          <button className="btn teal" onClick={() => { log('COAPP-NUDGE-2', 'Accepted · adding a co-applicant', 'PASS'); goAdd(); }}>Add now</button>
          <button className="btn ghost" style={{ marginTop: 10 }} onClick={() => {
            log('COAPP-SKIP', `Skipped after two nudges · locks ${lakhS(o.elig)}`, 'INFO');
            set({ nudge: { ...nudge, t1: true, t2: true, skipped: true } }); setSheet(null); goLock();
          }}>Skip</button>
        </Sheet>
      )}
    </div>
  );
}

/* Pick the co-applicant, then how they do KYC */
function Coapp({ go }) {
  const { sc, data, set, log } = useJ();
  const p = personaOf(data);
  const cos = activeCoapps(data);
  const must = !!data.coappMust && cos.length === 0;
  const coOwnerPending = data.owners && data.owners !== 'Just me' && !cos.some((c) => c.coOwner);
  const removed = removedCoapps(data);
  const slots = MAX_COAPPS - cos.length;
  const [view, setView] = useState(removed.length && !must ? 'pick' : 'who');
  const [fresh, setFresh] = useState(false);   // chose "someone new" while removed ones are on file
  const [sheet, setSheet] = useState(null);    // { back: id } | 'fresh'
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
  const home = data.locked ? 'ips' : 'offer';
  const purgeNote = () => removed.forEach((r) => log('COAPP-PURGE-' + r.id.toUpperCase(), `${r.first}: saved details deleted for good (someone new added)`, 'INFO'));
  /* One-tap add-back: reuses documents and the earlier check, so no new collection and no BRE re-run */
  const restore = (r) => {
    const reuse = r.prevStatus === 'done';
    const status = reuse ? 'done' : r.prevStatus === 'manual' ? 'manual' : 'invited';
    const patch = { coapps: data.coapps.map((x) => (x.id === r.id ? { ...x, status, removedAt: null } : x)), coappMust: false, coappReason: null };
    if (data.locked && reuse && r.lockedBefore && r.lockedBefore > data.locked.amount) patch.locked = { ...data.locked, amount: r.lockedBefore };
    set(patch);
    log('COAPP-RESTORE-' + r.id.toUpperCase(), reuse ? `${r.first} added back · verified documents and earlier result reused · no re-check` : `${r.first} added back · new invite link sent to ${r.mobileMasked}`, 'PASS');
    go(home);
  };
  const back = view === 'pick' ? () => go(home)
    : view === 'who' ? (must ? undefined : removed.length ? () => { setFresh(false); setView('pick'); } : () => go(home)) : () => setView(view === 'invite' ? 'mode' : 'who');
  return (
    <div className="app">
      <FlowHeader title={view === 'pick' || view === 'who' ? 'Add a co-applicant' : view === 'mode' ? `How will ${first} do KYC?` : `Invite ${first}`}
        sub={must ? 'Required for this loan' : 'Optional · up to two'} stepNo={`Stage 4 / ${STAGE_COUNT}`} pct={48} onBack={back} />
      <div className="scroll"><div className="flow-body">
        {view === 'pick' && <Fragment>
          <div className="kv-title" style={{ marginTop: 0 }}>Add back</div>
          <div className="hint" style={{ marginTop: -4, marginBottom: 10 }}>You removed {removed.length > 1 ? 'these people' : removed[0].first} earlier. Their details are still on file.</div>
          {removed.map((r, i) => {
            const reuse = r.prevStatus === 'done';
            const full = i >= slots;
            return (
              <div className={'choice-card back-card' + (full ? ' off' : '')} key={r.id} onClick={() => !full && setSheet({ back: r.id })}>
                <div className="crew-av or">{r.initials}</div>
                <div className="cc-body"><div className="cc-t">{r.name}</div>
                  <div className="cc-d">{coMeta(r)}</div>
                  <div className={'back-tag' + (reuse ? '' : ' or')}>{reuse ? <Fragment><Check s={10} /> Verified · nothing new needed</Fragment> : 'Was invited · we’ll send a new link'}</div></div>
                <span className="pill-btn">{full ? 'No slot' : 'Add back'}</span>
              </div>
            );
          })}
          <div className="or-div"><span>or</span></div>
          <div className="choice-card" onClick={() => setSheet('fresh')}>
            <div className="cc-ic"><Ic k="users" s={20} /></div>
            <div className="cc-body"><div className="cc-t">Someone new</div><div className="cc-d">Enter their details. They&rsquo;ll do KYC and share documents from the start.</div></div>
            <Ic k="chev" s={16} />
          </div>
        </Fragment>}
        {view === 'who' && <Fragment>
          {fresh && <div className="info-note warn" style={{ marginBottom: 14 }}><span className="ni"><Ic k="info" s={16} /></span><span>Adding this person deletes {removed.map((r) => r.first).join(' and ')}&rsquo;s saved details for good.</span></div>}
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
          <div className="kv-title">What we&rsquo;ll need from {first}</div>
          <div className="bens" style={{ marginBottom: 14 }}>
            {coappDocs({ financial: occ.fin, countIncome: f.countIncome, occ: f.occ }).map((d, i) => (
              <div className="ben" key={d}><span className={'tick' + (i >= COAPP_BASE_DOCS.length ? ' or' : '')}>{i >= COAPP_BASE_DOCS.length ? <Ic k="doc" s={11} /> : <Check s={11} />}</span>{d}</div>
            ))}
          </div>
          <div className="hint" style={{ marginBottom: 12 }}>{occ.fin && f.countIncome ? `${f.occ}: income documents are added because ${first}'s income counts.` : `Non-financial: identity and bureau only, no income documents.`}</div>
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
          <KV rows={[['Link valid', '24 hours'], ['Reminder', 'After 24 hours'], ['RM call', 'After 72 hours'], ['What they do', coappDocs({ financial: occ.fin, countIncome: f.countIncome, occ: f.occ }).join(', ')]]} />
          <div className="info-note"><span className="ni"><Ic k="info" s={16} /></span><span>{data.locked ? `Your locked offer stays as it is. We’ll re-run it when ${first} finishes.` : `You can lock your offer now. We’ll re-run it when ${first} finishes.`}</span></div>
        </Fragment>}
      </div></div>
      {view !== 'pick' && <div className="cta-bar">
        {view === 'who' && <button className={'btn' + (ok ? '' : ' off')} onClick={() => ok && setView('mode')}>Continue <Ic k="arrow" s={16} c="#fff" /></button>}
        {view === 'mode' && <button className="btn" onClick={() => {
          const d = draft();
          if (mode === 'invite') { setView('invite'); return; }
          log('COAPP-ADD', `${d.first} (${d.rel}, ${d.financial ? 'financial' : 'non-financial'}) · Do it with me`, 'INFO');
          log('COAPP-DOCS', `${d.first}: ${coappDocs(d).length} items triggered · ${d.financial && d.countIncome ? occOf(d.occ).docs.join(', ') : 'identity + bureau only'}`, 'INFO');
          set({ coappDraft: d, coappPurge: fresh }); go('coappKyc');
        }}>{mode === 'invite' ? 'Continue' : `Start ${first}'s KYC`} <Ic k="arrow" s={16} c="#fff" /></button>}
        {view === 'invite' && <button className="btn" onClick={() => {
          const d = { ...draft(), status: 'invited' };
          log('COAPP-ADD', `${d.first} (${d.rel}, ${d.financial ? 'financial' : 'non-financial'}) · Send invite`, 'INFO');
          log('COAPP-DOCS', `${d.first}: ${coappDocs(d).length} items triggered · ${d.financial && d.countIncome ? occOf(d.occ).docs.join(', ') : 'identity + bureau only'}`, 'INFO');
          log('COAPP-INVITE-' + d.id.toUpperCase(), `Link sent to ${d.mobileMasked} · valid 24 h · reminder 24 h · RM call 72 h`, 'INFO');
          if (fresh) purgeNote();
          set({ coapps: [...(fresh ? purgeRemoved(data.coapps) : data.coapps || []), d], coappMust: false, coappReason: null });
          go(home);
        }}><Ic k="sms" s={16} c="#fff" /> Send invite</button>}
      </div>}
      {sheet && sheet.back && (() => {
        const r = removed.find((x) => x.id === sheet.back);
        const reuse = r.prevStatus === 'done';
        const ten = data.locked ? data.locked.tenure : data.tenure || DEAL.tenureYrs;
        const withR = { ...data, coapps: data.coapps.map((x) => (x.id === r.id ? { ...x, status: reuse ? 'done' : 'invited' } : x)) };
        const cur = data.locked ? data.locked.amount : Math.min(data.ask || dealBase(sc).ask, offerFor(sc, coIncomeOf(data), ten).elig);
        const after = data.locked ? Math.max(cur, reuse && r.lockedBefore ? r.lockedBefore : cur) : Math.min(data.ask || dealBase(sc).ask, offerFor(sc, coIncomeOf(withR), ten).elig);
        return (
          <Sheet onClose={() => setSheet(null)}>
            <h3>Add {r.first} back?</h3>
            <p className="lede">{reuse
              ? <Fragment>We&rsquo;ll reuse {r.first}&rsquo;s verified documents and earlier check. Nothing new to collect. {after > cur ? <Fragment>Your {data.locked ? 'locked amount' : 'offer'} goes back to <b>{lakh(after)}</b>.</Fragment> : <Fragment>Your {data.locked ? 'locked amount' : 'offer'} stays at <b>{lakh(cur)}</b>.</Fragment>}</Fragment>
              : <Fragment>We&rsquo;ll send {r.first} a new link on {r.mobileMasked}. Your offer updates once {r.first} finishes KYC.</Fragment>}</p>
            <div className="kv-title">On the loan after this</div>
            <Roster list={[...cos, { ...r, status: reuse ? 'done' : r.prevStatus === 'manual' ? 'manual' : 'invited' }]} />
            <button className="btn teal" onClick={() => restore(r)}>Yes, add {r.first} back</button>
            <button className="btn ghost" style={{ marginTop: 10 }} onClick={() => setSheet(null)}>Cancel</button>
          </Sheet>
        );
      })()}
      {sheet === 'fresh' && (
        <Sheet onClose={() => setSheet(null)}>
          <h3>Start with someone new?</h3>
          <p className="lede">When you add the new person, {removed.map((r) => r.first).join(' and ')}&rsquo;s saved details and documents are <b>deleted for good</b>. To add {removed.length > 1 ? 'them' : removed[0].first} later, they&rsquo;d do KYC again from the start.</p>
          <button className="btn" onClick={() => { setFresh(true); setSheet(null); setView('who'); }}>Continue with someone new</button>
          {slots > 0 && <button className="btn ghost" style={{ marginTop: 10 }} onClick={() => setSheet({ back: removed[0].id })}>Add {removed[0].first} back instead</button>}
        </Sheet>
      )}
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

/* Income documents triggered by the co-applicant's occupation: AA items are fetched, the rest uploaded */
function CoappDocsTask({ c, onClose, onDone }) {
  const { log } = useJ();
  const docs = occOf(c.occ).docs;
  const [got, setGot] = useState([]);
  const all = got.length === docs.length;
  return (
    <div className="sub">
      <SubHead title="Income documents" sub={`${c.first} · ${c.occ}`} tag="DOCUMENTS" onClose={onClose} />
      <div className="scroll"><div className="sub-body">
        <div className="sub-lede"><div className="sl-ic"><Ic k="doc" s={24} c="#fff" /></div><h2>What {c.first}&rsquo;s income needs</h2><p>Based on {c.first}&rsquo;s occupation. Account Aggregator items are fetched with the consent just given; the rest are uploads.</p></div>
        {docs.map((d) => {
          const on = got.includes(d), fetch = /Account Aggregator|EPFO/.test(d);
          return (
            <div key={d} className={'doc-row' + (on ? ' done' : '')}>
              <div className="di"><Ic k={on ? 'check' : fetch ? 'bank' : 'doc'} s={18} /></div>
              <div className="dn"><b>{d}</b><span>{on ? (fetch ? 'Fetched · verified' : 'Uploaded · OCR read') : fetch ? 'Fetched with consent' : 'PDF or photo'}</span></div>
              {!on && <button className="mini-btn" onClick={() => setGot([...got, d])}>{fetch ? 'Fetch' : 'Upload'}</button>}
            </div>);
        })}
        <div className="center"><DemoChip onClick={() => setGot(docs)}>Add all {docs.length}</DemoChip></div>
      </div></div>
      <div className="sub-cta"><button className={'btn teal' + (all ? '' : ' off')} onClick={() => {
        if (!all) return;
        docs.forEach((d, i) => log(`COAPP-DOC-0${i + 1}`, `${c.first}: ${d}`, 'PASS'));
        onDone(`${docs.length} documents received`);
      }}>Submit documents</button></div>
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
  if (open === 'docs') return <CoappDocsTask c={c} onClose={() => setOpen(null)} onDone={(v) => done('docs', v)} />;

  if (view === 'check') return (
    <div className="sub"><Fetching title={`Checking ${c.first}'s details`} sub={aa ? `Bureau · ${occOf(c.occ).lane}` : 'Bureau hard rules only'}
      lines={fail ? [['Bureau report', 'FOUND'], ['Hard rules', '8 / 9']]
        : aa ? [['Bureau report', `CIBIL ${c.cibil}`], ['Hard rules', '9 / 9'], [occOf(c.occ).lane, `${inr(c.net)}/mo`], ['Income added to yours', 'YES']]
        : [['Bureau report', 'FOUND'], ['Hard rules', '9 / 9']]}
      onDone={() => {
        coappRuleLogs(c, log, fail);
        const o = fail ? (c.coOwner ? 'MANUAL' : 'FAIL') : 'PASS';
        log('COAPP-RESULT', o === 'PASS' ? `${c.first} added` : o === 'MANUAL' ? `${c.first} is a co-owner → credit review, not removed` : `${c.first} could not be added · reasons sent to ${c.first} only`, o);
        if (data.coappPurge) removedCoapps(data).forEach((r) => log('COAPP-PURGE-' + r.id.toUpperCase(), `${r.first}: saved details deleted for good (someone new added)`, 'INFO'));
        const base = data.coappPurge ? purgeRemoved(data.coapps) : data.coapps || [];
        set({ coappPurge: false, coapps: [...base.filter((x) => x.id !== c.id), { ...c, status: o === 'PASS' ? 'done' : o === 'MANUAL' ? 'manual' : 'failed' }], coappDraft: null, coappMust: false, coappReason: null, rerunWith: c.first });
        setOut(o); setView('res');
      }} /></div>
  );
  if (view === 'res') {
    if (out === 'PASS') return <SubDone title={`${c.first} is on your application`} chip={aa ? 'Income verified' : 'Non-financial · bureau clear'}
      line={aa ? `Verified. We'll now re-run your offer with ${c.first}'s income.` : `Verified as a non-financial co-applicant. We'll refresh your offer.`} cta="Re-run my offer" onDone={() => go('rerun')} />;
    if (out === 'MANUAL') return <SubDone warn title={`We'll review ${c.first}'s details`} chip="Credit review · you can keep going"
      line={`${c.first} co-owns the home, so our credit team reviews this instead of removing ${c.first}. Your offer stays as it is.`} cta="Back to my offer" onDone={() => go(data.locked ? 'ips' : 'offer')} />;
    return <SubDone warn title={`${c.first} could not be added`} chip="Your own offer is unchanged"
      line={`We've sent ${c.first} the reasons privately; they aren't shown here. You can add someone else or continue on your own.`} cta="Back to my offer" onDone={() => go(data.locked ? 'ips' : 'offer')} />;
  }

  const keys = ['consent', 'pan', 'aadhaar', 'face', 'consents', ...(aa ? ['docs'] : [])];
  const n = keys.filter((k) => st[k]).length, total = keys.length;
  return (
    <div className="app">
      <FlowHeader title={`${c.first}'s KYC`} sub={`${c.rel} · ${c.financial ? 'financial' : 'non-financial'} · on this phone`} stepNo={`Stage 4 / ${STAGE_COUNT}`} pct={50} onBack={() => go('coapp')} />
      <div className="scroll"><div className="flow-body">
        <div className="hub-intro">Hand the phone to <b>{c.first}</b>. Every OTP goes to {c.first}&rsquo;s own mobile or Aadhaar-linked mobile, never to {ARJUN.first}&rsquo;s.</div>
        <HubProgress done={n} total={total} />
        <Task icon="users" name="Consent" tag={`OTP to ${c.first}`} desc={`In ${c.first}'s name, confirmed on ${c.mobileMasked}.`} done={st.consent} onOpen={() => setOpen('consent')} />
        <Task icon="pan" name="PAN" desc="Checked with the Income Tax database." done={st.pan} locked={!st.consent} lockedText="Unlocks after consent." onOpen={() => setOpen('pan')} />
        <Task icon="aadhaar" name="Aadhaar e-KYC" tag="DigiLocker" desc={`OTP to ${c.first}'s Aadhaar-linked mobile.`} done={st.aadhaar} locked={!st.pan} lockedText="Unlocks after PAN." onOpen={() => setOpen('aadhaar')} />
        <Task icon="face" name="Live selfie" desc={`Matched to ${c.first}'s Aadhaar photo and checked against ${ARJUN.first}'s face.`} done={st.face} locked={!st.aadhaar} lockedText="Unlocks after Aadhaar." onOpen={() => setOpen('face')} />
        <Task icon="shield" name={aa ? 'Bureau & bank consent' : 'Bureau consent'} desc={aa ? 'Credit report and Account Aggregator, separately.' : 'Credit report only.'} done={st.consents} locked={!st.face} lockedText="Unlocks after the selfie." onOpen={() => setOpen('consents')} />
        {aa && <Task icon="doc" name="Income documents" tag={c.occ} desc={occOf(c.occ).docs.join(' · ')} done={st.docs} locked={!st.consents} lockedText="Unlocks after consents." onOpen={() => setOpen('docs')} />}
        <div className="center" style={{ marginTop: 6 }}><DemoChip onClick={() => setFail(!fail)}>{fail ? `Demo: ${c.first} will fail a bureau rule (tap to undo)` : `Demo: make ${c.first} fail a bureau rule`}</DemoChip></div>
      </div></div>
      <div className="cta-bar"><button className={'btn' + (n === total ? '' : ' off')} onClick={() => n === total && setView('check')}>{n === total ? `Check ${c.first}'s details` : `Complete all ${total} to continue`}</button></div>
    </div>
  );
}

/* Re-run the early BRE with the co-applicant. Guard: a locked offer never goes down. */
function Rerun({ go }) {
  const { sc, data, set, log } = useJ();
  const name = data.rerunWith || (activeCoapps(data)[0] || {}).first || 'your co-applicant';
  const [ok, setOk] = useState(false);
  const cos = activeCoapps(data), removed = removedCoapps(data);
  const home = data.locked ? 'ips' : 'offer';
  /* Check-before-BRE: the applicant confirms who is on the loan before the offer is re-run */
  if (!ok) return (
    <div className="app">
      <FlowHeader title="Check who’s on this loan" sub="Before we re-run your offer" stepNo={`Stage 4 / ${STAGE_COUNT}`} pct={50} onBack={() => go(home)} />
      <div className="scroll"><div className="flow-body">
        <p className="lede-p">{name} is verified. We&rsquo;ll now re-run your offer with everyone below. Is this right?</p>
        <Roster list={cos} note={cos.some((c) => c.financial && c.countIncome && c.status === 'done') ? 'Income counted: ' + cos.filter((c) => c.financial && c.countIncome && c.status === 'done').map((c) => `${c.first} ${inr(c.net)}/mo`).join(', ') : 'No co-applicant income is counted.'} />
        {cos.some((c) => c.status !== 'done') && <div className="hint" style={{ marginTop: -4, marginBottom: 10 }}>Anyone not yet verified is left out of this run. We&rsquo;ll re-run again when they finish.</div>}
        {removed.length > 0 && <div className="info-note" style={{ marginBottom: 10 }}><span className="ni"><Ic k="info" s={16} /></span><span>Not included: {removed.map((r) => r.first).join(', ')} (removed). You can still add {removed.length > 1 ? 'them' : removed[0].first} back first.</span></div>}
        <div className="info-note ok"><span className="ni"><Check s={14} /></span><span>Same rate. {data.locked ? 'Your locked amount never goes down in a re-run.' : `The new offer is valid ${TERMS.offerValidDays} days once locked.`}</span></div>
      </div></div>
      <div className="cta-bar">
        <button className="btn" onClick={() => { log('RERUN-CONFIRM', `Applicant confirmed: ${[ARJUN.first, ...cos.map((c) => c.first)].join(' + ')}${removed.length ? ` · not included: ${removed.map((r) => r.first).join(', ')}` : ''}`, 'INFO'); setOk(true); }}>Yes, re-run my offer <Ic k="arrow" s={16} c="#fff" /></button>
        <button className="btn ghost" style={{ marginTop: 10 }} onClick={() => { log('RERUN-CONFIRM', 'Applicant chose to make changes first', 'INFO'); go(home); }}>Make changes first</button>
      </div>
    </div>
  );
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
