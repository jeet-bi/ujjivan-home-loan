/* Stage 2 — applicant KYC (PAN, Aadhaar, selfie, consents). Stage 3 — KYC decision and financial data.
   Sub-flows take a `who` person so the co-applicant reuses them; PAN seeds the golden record. */

function KycHub({ go }) {
  const { data, set } = useJ();
  const [open, setOpen] = useState(null);
  const st = data.kyc || {};
  const done = (k, v) => { set({ kyc: { ...st, [k]: v } }); setOpen(null); };
  if (open === 'pan') return <PanVerify onClose={() => setOpen(null)} onDone={(v) => done('pan', v)} />;
  if (open === 'aadhaar') return <AadhaarDL onClose={() => setOpen(null)} onDone={(v) => done('aadhaar', v)} />;
  if (open === 'face') return <Liveness onClose={() => setOpen(null)} onDone={(v) => done('face', v)} />;
  if (open === 'consents') return <ConsentsTask onClose={() => setOpen(null)} onDone={(v) => done('consents', v)} />;
  const n = ['pan', 'aadhaar', 'face', 'consents'].filter((k) => st[k]).length;
  return (
    <div className="app">
      <FlowHeader title="Verify it's you" sub="Four quick steps · about 4 minutes" stepNo={`Stage 2 / ${STAGE_COUNT}`} pct={30} onBack={() => go('elig')} />
      <div className="scroll"><div className="flow-body">
        <div className="hub-intro">You type only your PAN. Everything else comes from <b>government sources</b>, and nothing about your money is fetched until you approve it.</div>
        <HubProgress done={n} total={4} />
        <Task icon="pan" name="PAN" tag="Start here" desc="We check it with the Income Tax database." done={st.pan} onOpen={() => setOpen('pan')} />
        <Task icon="aadhaar" name="Aadhaar e-KYC" tag="DigiLocker" desc="Address and photo, straight from DigiLocker." done={st.aadhaar} locked={!st.pan} lockedText="Unlocks after PAN." onOpen={() => setOpen('aadhaar')} />
        <Task icon="face" name="Selfie check" desc="A 5-second live selfie matched to your Aadhaar photo." done={st.face} locked={!st.aadhaar} lockedText="Unlocks after Aadhaar." onOpen={() => setOpen('face')} />
        <Task icon="shield" name="Consents" tag="Two toggles" desc="Credit bureau and Account Aggregator, each approved separately. Nothing is fetched yet." done={st.consents} locked={!st.face} lockedText="Unlocks after the selfie." onOpen={() => setOpen('consents')} />
        <div className="hub-secure"><Ic k="lock" s={13} /> Encrypted · stored in India · we never ask for net-banking passwords</div>
        <div className="center" style={{ marginTop: 6 }}><DemoChip onClick={() => set({ kycFail: !data.kycFail })}>{data.kycFail ? 'Demo: KYC will FAIL (tap to undo)' : 'Demo: make the KYC decision fail'}</DemoChip></div>
      </div></div>
      <HelpFab />
      <div className="cta-bar"><button className={'btn' + (n === 4 ? '' : ' off')} onClick={() => n === 4 && go('kycDecision')}>{n === 4 ? 'Submit KYC' : 'Complete all four to submit'}</button></div>
    </div>
  );
}

/* Bureau + AA consents on separate toggles. Nothing is pulled here; fetches happen in stage 3.
   Reused for a co-applicant (who, pre) — AA only when their income counts. */
function ConsentsTask({ onClose, onDone, who = ARJUN, pre = '', aa = true }) {
  const { log } = useJ();
  const [c, setC] = useState({ bureau: false, aa: false });
  const ok = c.bureau && (!aa || c.aa);
  const own = who === ARJUN;
  return (
    <div className="sub">
      <SubHead title="Consents" sub={own ? 'Two separate permissions' : `${who.first}'s permissions`} tag="DPDP 2023" onClose={onClose} />
      <div className="scroll"><div className="sub-body">
        <div className="sub-lede"><div className="sl-ic"><Ic k="shield" s={24} c="#fff" /></div><h2>{own ? 'Your permission, item by item' : `${who.first}, your permission`}</h2>
          <p>Each consent is saved separately with time, device and purpose. Nothing is fetched yet — we use these {own ? 'after your KYC is approved' : 'when we check your details'}.</p></div>
        <div className="consents" style={{ background: '#fff', border: '1.5px solid var(--border)', borderRadius: 14, padding: '2px 12px' }}>
          <Consent on={c.bureau} onToggle={() => setC({ ...c, bureau: !c.bureau })}><b>Credit bureau report</b> — a hard enquiry with CIBIL (Experian / CRIF as backup) for this home loan.</Consent>
          {aa && <Consent on={c.aa} onToggle={() => setC({ ...c, aa: !c.aa })}><b>Bank data via Account Aggregator</b> — 12 months of deposit-account data, one-time fetch, for underwriting. Consent expires in 30 days.</Consent>}
        </div>
        <div className="center"><DemoChip onClick={() => setC({ bureau: true, aa: true })}>{aa ? 'Tick both' : 'Tick it'}</DemoChip></div>
      </div></div>
      <div className="sub-cta"><button className={'btn teal' + (ok ? '' : ' off')} onClick={() => {
        if (!ok) return;
        log(pre + 'C-01', `${who.first}: bureau consent captured · no pull yet`, 'PASS');
        if (aa) log(pre + 'C-02', `${who.first}: AA consent captured · no fetch yet`, 'PASS');
        onDone(aa ? 'Bureau ✓ · Account Aggregator ✓ · nothing fetched yet' : 'Bureau ✓');
      }}>Save consents</button></div>
    </div>
  );
}

/* Stage 3 — KYC decision on hard rules only */
const KD_CHIPS = ['K-01', 'K-02', 'K-03', 'K-04', 'K-05', 'K-06', 'K-08', 'SANCTIONS', 'PEP', 'B-01', 'B-03', 'B-05', 'KO-FRAUD', 'DEDUPE'];
function KycDecision({ go }) {
  const { sc, data, set, log } = useJ();
  const [out, setOut] = useState(null);
  if (!out) return <Engine eyebrow="UJJIVAN KYC DECISION · HARD RULES" title="Checking your KYC" chips={KD_CHIPS} unit="hard rules" total={3600}
    stages={[
      { t: 'Identity', d: 'PAN valid, Aadhaar matches PAN, live selfie' },
      { t: 'Screening', d: 'Sanctions, PEP, wilful defaulter lists' },
      { t: 'Bureau hard rules', d: 'Using the consent you just gave · no scoring yet' },
      { t: 'Fraud score', d: 'Device, velocity and identity signals' },
    ]}
    onDone={() => {
      const o = data.kycFail ? 'FAIL' : sc === 'faceGrey' ? 'MANUAL' : 'PASS';
      log('KD-01', 'PAN valid & operative', 'PASS'); log('KD-02', 'Aadhaar matches PAN name & DOB', 'PASS');
      log('KD-03', sc === 'faceGrey' ? 'Liveness passed after assisted retry (89)' : 'Liveness & face match passed', sc === 'faceGrey' ? 'MANUAL' : 'PASS');
      log('KD-04', 'Sanctions / PEP / wilful defaulter: no hit', 'PASS');
      log('B-01', `Bureau hit, PAN match · CIBIL ${ARJUN.cibil}`, 'PASS');
      log('B-03', o === 'FAIL' ? 'Current overdue on a credit card (demo)' : 'No current overdue', o === 'FAIL' ? 'FAIL' : 'PASS');
      log('B-05', 'No derogatory', 'PASS'); log('KD-05', 'Fraud score below threshold', 'PASS');
      log('KYC-DECISION', o === 'PASS' ? 'All hard rules passed' : o === 'MANUAL' ? 'Grey-zone face match → ops review in parallel' : 'Hard rule failed → application closed', o);
      if (o === 'FAIL') log('LOGIN-FEE', 'KYC fail → no fee is ever asked', 'INFO');
      set({ kycOutcome: o }); setOut(o);
    }} />;
  if (out === 'FAIL') return (
    <div className="sub"><div className="sub-done">
      <div className="ring-ok" style={{ background: 'var(--muted)' }}><Ic k="info" s={34} c="#fff" /></div>
      <h2>We can&rsquo;t take this forward online</h2>
      <p>Thanks for your time, {ARJUN.first}. Based on our checks we&rsquo;re unable to offer a home loan on this application right now. <b>You haven&rsquo;t been charged anything</b>, and no fee will be asked.</p>
      <div className="sd-chip"><Ic k="mail" s={14} /> The reasons are in your email, as the rules require</div>
      <div style={{ height: 22 }} />
      <button className="btn teal" onClick={() => go('web')}>Back to home</button>
      <button className="btn ghost" style={{ marginTop: 10 }}>Talk to us at a branch</button>
    </div></div>
  );
  return <SubDone warn={out === 'MANUAL'} title={out === 'MANUAL' ? 'You can keep going' : 'KYC approved'}
    line={out === 'MANUAL' ? "We'll check a couple of things; you can keep going. Nothing you do next is lost." : 'PAN, Aadhaar and your selfie all check out. Next, your income.'}
    chip={out === 'MANUAL' ? 'Ops review running in parallel' : 'Hard rules passed'} cta="Continue to bank data" onDone={() => go('fin')} />;
}

/* PAN → anchor of the golden record */
function PanVerify({ onClose, onDone, who = ARJUN, pre = '' }) {
  const { log } = useJ();
  const [view, setView] = useState('enter');
  const [pan, setPan] = useState('');
  if (view === 'fetch') return (
    <div className="sub"><Fetching title="Verifying your PAN" sub="Income Tax · Protean (NSDL)"
      lines={[['PAN status', 'VALID'], ['Name on PAN', 'match 100'], ['Date of birth', 'EXACT'], ['Aadhaar seeding', 'Y'], ['CKYC search by PAN', 'FOUND']]}
      onDone={() => { log(pre + 'K-01', `PAN ${who.pan} valid`, 'PASS'); log(pre + 'K-02', 'PAN operative · Aadhaar-seeded', 'PASS'); if (!pre) { log('§3', 'Golden record anchored on PAN name + DOB', 'INFO'); log('CKYC', 'Record 300012345678901 found (updated 2021)', 'INFO'); } setView('res'); }} /></div>
  );
  if (view === 'res') return (
    <div className="sub">
      <SubHead title="PAN verified" sub="This is now your identity anchor" tag="PROTEAN" onClose={onClose} />
      <div className="scroll"><div className="sub-body">
        <div className="sub-lede"><div className="sl-ic ok"><Check s={24} /></div><h2>Hi {who.first}, that&rsquo;s you.</h2>
          <p>Every document from here on is matched against these details, so nobody else can apply in your name.</p></div>
        <KV rows={[['Name', who.name], ['PAN', who.pan, 1], ['Date of birth', who.dobText], ['Aadhaar linked', 'Yes'], ['CKYC record', 'Found · will be updated after disbursal']]} />
      </div></div>
      <div className="sub-cta"><button className="btn teal" onClick={() => onDone(`${who.pan} · name & DOB matched`)}>Continue</button></div>
    </div>
  );
  const ok = /^[A-Z]{5}\d{4}[A-Z]$/.test(pan);
  return (
    <div className="sub">
      <SubHead title="Verify PAN" sub={who === ARJUN ? 'The only thing you type' : `${who.first}'s PAN`} tag="STEP 1" onClose={onClose} />
      <div className="scroll"><div className="sub-body">
        <div className="sub-lede"><div className="sl-ic"><Ic k="pan" s={24} c="#fff" /></div><h2>{who === ARJUN ? 'Enter your PAN' : `${who.first}, enter your PAN`}</h2><p>We check status, name and date of birth with the Income Tax database.</p></div>
        <div className="field"><div className="lab">PAN</div>
          <div className="ctrl"><input className="mono" style={{ letterSpacing: '.14em', textTransform: 'uppercase' }} placeholder="ABCDE1234F" maxLength={10}
            value={pan} onChange={(e) => setPan(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />{ok && <span className="verified-pill">Format OK</span>}</div></div>
        <div className="center"><DemoChip onClick={() => setPan(who.pan)}>Use {who.first}&rsquo;s PAN</DemoChip></div>
        <div className="sub-points">
          <div className="sub-point ok"><span className="sp-ic"><Check s={11} /></span><span>By continuing, you consent to PAN verification and a CKYC search for this application.</span></div>
        </div>
      </div></div>
      <div className="sub-cta"><button className={'btn' + (ok ? '' : ' off')} onClick={() => ok && setView('fetch')}>Verify PAN</button></div>
    </div>
  );
}

/* Aadhaar OKYC via DigiLocker */
/* Alternatives to DigiLocker, offered on the Aadhaar intro (not walked in the prototype) */
const AADHAAR_ALTS = [
  ['otp', 'I’d rather use Aadhaar OTP e-KYC', 'UIDAI sends an OTP to the Aadhaar-linked mobile.', 'sms'],
  ['face', 'I’d rather use Aadhaar face authentication', 'A live selfie matched with UIDAI’s photo record.', 'face'],
  ['video', 'I’d rather do video KYC', 'A short video call with our team, about 5 minutes.', 'camera'],
];
function AadhaarDL({ onClose, onDone, who = ARJUN, pre = '' }) {
  const { log } = useJ();
  const [view, setView] = useState('intro');
  const [aad, setAad] = useState(''); const [otp, setOtp] = useState('');
  const [alt, setAlt] = useState(null);
  const order = ['intro', 'login', 'otp', 'consent'];
  if (view === 'fetch') return (
    <div className="sub"><Fetching slate title="Fetching from DigiLocker" sub="Government-issued Aadhaar e-KYC"
      lines={['Signing in to DigiLocker', 'Authorising Aadhaar e-KYC', 'Downloading signed Aadhaar XML', ['Validating digital signature', 'VALID']]}
      onDone={() => { log(pre + 'K-03', 'PAN–Aadhaar name score 100', 'PASS'); log(pre + 'K-04', `DOB ${who.dobText} exact`, 'PASS'); log(pre + 'K-09', 'Address PIN 440015 + locality match CKYC', 'PASS'); if (!pre) log('§3', 'Record enriched (address, photo) and locked', 'INFO'); setView('res'); }} /></div>
  );
  if (view === 'res') return (
    <div className="sub">
      <SubHead title="Aadhaar verified" sub="Pulled from DigiLocker" tag="DIGILOCKER" step={3} total={3} onClose={onClose} />
      <div className="scroll"><div className="sub-body">
        <div className="sub-lede" style={{ marginBottom: 14 }}><div className="sl-ic ok"><Check s={24} /></div><h2>Matched with your PAN</h2><p>No uploads, no typing. Only a reference to your Aadhaar is stored — never the full number.</p></div>
        <div className="ekyc-card">
          <div className="ekyc-head"><div className="ek-pic">{who.initials}</div><div><div className="ek-nm">{who.name}</div><div className="ek-src"><Ic k="shield" s={12} /> Verified · DigiLocker e-KYC</div></div></div>
          <div className="kv-card" style={{ border: 0, margin: 0 }}>
            {[['Date of birth', who.dobText], ['Gender', who.gender], ['Aadhaar', 'XXXX XXXX ' + who.aadhaarLast4], ['Address', who.address], ['Match with PAN', <span className="ok">Name 100 · DOB exact</span>]].map(([k, v]) =>
              <div className="r" key={k}><span className="k">{k}</span><span className="v">{v}</span></div>)}
          </div>
        </div>
      </div></div>
      <div className="sub-cta"><button className="btn teal" onClick={() => onDone(`Aadhaar ••${who.aadhaarLast4} · address & photo verified`)}>Confirm &amp; continue</button></div>
    </div>
  );
  const back = view === 'intro' ? undefined : () => setView(order[order.indexOf(view) - 1]);
  return (
    <div className="sub">
      <SubHead title="Aadhaar verification" sub="Securely via DigiLocker" tag="DIGILOCKER" step={order.indexOf(view)} total={3} onClose={view === 'intro' ? onClose : undefined} onBack={back} />
      <div className="scroll"><div className="sub-body">
        {view === 'intro' && <Fragment>
          <div className="sub-lede"><div className="sl-ic slate"><Ic k="aadhaar" s={24} c="#fff" /></div><h2>Verify Aadhaar via DigiLocker</h2>
            <p>Sharing Aadhaar is <b>voluntary</b>. DigiLocker is quickest; other ways are below.</p></div>
          <div className="sub-points">
            <div className="sub-point"><span className="sp-ic"><Ic k="doc" s={12} /></span><span>No card photos, no manual entry.</span></div>
            <div className="sub-point ok"><span className="sp-ic"><Check s={11} /></span><span>You approve exactly what we can read, one time only.</span></div>
          </div>
          <button className="btn teal" onClick={() => setView('login')}>Continue to DigiLocker</button>
          <div className="alt-kyc">
            <div className="ak-lab">Other ways to verify</div>
            {AADHAAR_ALTS.map(([k, t, d, ic]) => (
              <button key={k} onClick={() => { setAlt(k); log(pre + 'K-03-ALT', `Alternative chosen: ${k === 'otp' ? 'Aadhaar OTP e-KYC' : k === 'face' ? 'Aadhaar face auth' : 'video KYC'} (shown only; prototype uses DigiLocker)`, 'INFO'); }}>
                <Ic k={ic} s={16} /><span className="ak-t">{t}<span>{d}</span></span><Ic k="chev" s={14} />
              </button>
            ))}
            {alt && <div className="hint" style={{ marginTop: 6 }}>In the live app: {AADHAAR_ALTS.find((a) => a[0] === alt)[2]} This prototype walks the DigiLocker route.</div>}
          </div>
        </Fragment>}
        {view === 'login' && <Fragment>
          <div className="info-note" style={{ marginBottom: 16 }}><span className="ni"><Ic k="lock" s={16} /></span><span>You&rsquo;re on DigiLocker&rsquo;s secure sign-in. Ujjivan can&rsquo;t see your DigiLocker credentials.</span></div>
          <div className="field"><div className="lab">Aadhaar number</div>
            <div className="ctrl"><input className="mono" placeholder="XXXX XXXX XXXX" value={aad}
              onChange={(e) => setAad(e.target.value.replace(/\D/g, '').slice(0, 12).replace(/(\d{4})(?=\d)/g, '$1 '))} /></div></div>
          <div className="center"><DemoChip onClick={() => setAad(who.aadhaarFull)}>Use {who.first}&rsquo;s Aadhaar</DemoChip></div>
        </Fragment>}
        {view === 'otp' && <Fragment>
          <div className="otp-sent">DigiLocker sent a 6-digit OTP to {who === ARJUN ? 'your' : `${who.first}'s`} Aadhaar-linked mobile<br /><b>{who.mobileMasked}</b></div>
          <OtpRow value={otp} onChange={setOtp} /><ResendLine />
        </Fragment>}
        {view === 'consent' && <Fragment>
          <div className="consent-panel">
            <div className="cp-head slate"><div className="cp-logo"><Ic k="aadhaar" s={17} c="#fff" /></div><div><div className="cp-ht">Ujjivan Small Finance Bank</div><div className="cp-hs">requests access via DigiLocker</div></div></div>
            {[['Document', 'Aadhaar e-KYC (XML)'], ['Shares', 'Name, DOB, gender, address & photo'], ['Purpose', who === ARJUN ? 'KYC for home loan' : 'KYC as co-applicant on a home loan'], ['Access', 'One-time only']].map(([k, v]) =>
              <div className="cp-row" key={k}><span className="cp-k">{k}</span><span className="cp-v">{v}</span></div>)}
          </div>
          <div className="foot-note">Consent logged with time, device and purpose (DPDP Act 2023).</div>
        </Fragment>}
      </div></div>
      {view === 'login' && <div className="sub-cta"><button className={'btn teal' + (aad.length === 14 ? '' : ' off')} onClick={() => aad.length === 14 && setView('otp')}>Send OTP</button></div>}
      {view === 'otp' && <div className="sub-cta"><button className={'btn teal' + (otp.length === 6 ? '' : ' off')} onClick={() => otp.length === 6 && setView('consent')}>Verify</button></div>}
      {view === 'consent' && <div className="sub-cta"><button className="btn teal" onClick={() => setView('fetch')}>Allow &amp; share</button></div>}
    </div>
  );
}

/* Selfie with passive liveness + face match (K-05/K-06), with grey-zone assisted recovery */
function Liveness({ onClose, onDone, who = ARJUN, pre = '' }) {
  const { sc, log } = useJ();
  const co = who !== ARJUN;
  const [view, setView] = useState('intro');
  const [attempt, setAttempt] = useState(1);
  const grey = !co && sc === 'faceGrey' && attempt === 1;
  if (view === 'scan') return <div className="sub"><SubHead title="Face verification" sub={attempt > 1 ? 'Second attempt · daylight' : 'Follow the prompts'} tag="LIVENESS" onBack={() => setView('intro')} /><LiveScan onEnd={() => setView('match')} /></div>;
  if (view === 'match') return (
    <div className="sub"><Fetching slate title="Matching your face" sub="Against your Aadhaar photo" hold={500}
      lines={[['Passive liveness', '0.97'], ['Extracting face features', ''], ['Match with Aadhaar photo', grey ? '68' : attempt > 1 ? '89' : '91'], ...(co ? [[`Not ${ARJUN.first}'s face`, 'DIFFERENT']] : [])]}
      onDone={() => {
        log(pre + 'K-05', 'Passive liveness 0.97 ≥ 0.9', 'PASS');
        if (co) log(pre + 'K-07', `Selfie checked against the applicant's face · similarity 0.12 → different person`, 'PASS');
        if (grey) { log('K-06', 'Face match 68 — grey zone 65–79', 'REFER'); log('§13', 'Assisted-support ticket auto-opened (failed step)', 'INFO'); setView('grey'); }
        else { log(pre + 'K-06', `Face match ${attempt > 1 ? 89 : 91} ≥ 80`, 'PASS'); setView('ok'); }
      }} /></div>
  );
  if (view === 'ok') return <SubDone title="It's really you" line={`Live selfie matched ${co ? who.first + "'s" : 'your'} Aadhaar photo (score ${attempt > 1 ? 89 : 91}).`} chip="Liveness passed" cta="Continue" onDone={() => onDone(`Live selfie · match ${attempt > 1 ? 89 : 91}${attempt > 1 ? ' (after assisted retry)' : ''}`)} />;
  if (view === 'grey') return <GreyZone onRetry={() => { setAttempt(2); setView('intro'); }} onClose={onClose} />;
  return (
    <div className="sub">
      <SubHead title="Face verification" sub="Quick liveness check" tag="LIVENESS" onClose={onClose} />
      <div className="scroll"><div className="sub-body">
        <div className="sub-lede"><div className="sl-ic"><Ic k="face" s={24} c="#fff" /></div><h2>{attempt > 1 ? "Let's try once more" : co ? `${who.first}, a quick live selfie` : 'A quick live selfie'}</h2>
          <p>{attempt > 1 ? 'Face a window or a bright light. Our executive is on the line if you need them.' : co ? `Matched to ${who.first}'s Aadhaar photo, and checked that it isn't ${ARJUN.first}.` : 'This confirms a real person — not a photo — is applying, and matches you to your Aadhaar.'}</p></div>
        <div className="sub-points">
          <div className="sub-point"><span className="sp-ic"><Ic k="sun" s={12} /></span><span>Find a <b>well-lit</b> spot, facing the light.</span></div>
          <div className="sub-point"><span className="sp-ic"><Ic k="face" s={12} /></span><span>Remove caps and sunglasses.</span></div>
          <div className="sub-point"><span className="sp-ic"><Ic k="phone" s={12} /></span><span>Hold the phone at <b>eye level</b>.</span></div>
        </div>
      </div></div>
      <div className="sub-cta"><button className="btn teal" onClick={() => setView('scan')}><Ic k="camera" s={16} c="#fff" /> Start selfie</button></div>
    </div>
  );
}
function LiveScan({ onEnd }) {
  const ch = [['Center your face in the oval', 'Hold still…'], ['Blink slowly', 'Detecting liveness'], ['Turn your head left', 'A little more…'], ['Now turn right', 'Almost there'], ['Smile', 'Capturing']];
  const [i, setI] = useState(0);
  useEffect(() => { if (i >= ch.length) { const t = setTimeout(onEnd, 450); return () => clearTimeout(t); } const t = setTimeout(() => setI(i + 1), 1000); return () => clearTimeout(t); }, [i]);
  const cur = ch[Math.min(i, ch.length - 1)], pct = Math.min(1, i / ch.length);
  const w = 232, h = 282, rx = 112, ry = 137, circ = Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry)));
  return (
    <div className="live-stage">
      <div className="live-prompt">{cur[0]}</div><div className="live-sub">{cur[1]}</div>
      <div className="live-oval-wrap">
        <div className="live-oval"><div className="live-head" /><div className="live-body" /><div className="live-scanl" /></div>
        <div className="live-ring" />
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: 'absolute', inset: -6, transform: 'rotate(-90deg)' }} fill="none">
          <ellipse cx={w / 2} cy={h / 2} rx={rx} ry={ry} stroke="#FFB066" strokeWidth="4" strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={circ * (1 - pct)} style={{ transition: 'stroke-dashoffset .5s ease' }} />
        </svg>
      </div>
      <div className="live-dots">{ch.map((_, k) => <div key={k} className={'ld' + (k < i ? ' done' : k === i ? ' active' : '')} />)}</div>
      <div className="live-tips"><span className="live-tip"><Check s={11} /> Face detected</span><span className="live-tip"><Check s={11} /> Camera only for KYC</span></div>
    </div>
  );
}
/* Section 13: grey zone → executive call → scoped "Re-initiate KYC" link */
function GreyZone({ onRetry, onClose }) {
  const { log } = useJ();
  const [step, setStep] = useState(0);
  useEffect(() => { if (step === 0) { const t = setTimeout(() => setStep(1), 2200); return () => clearTimeout(t); } }, [step]);
  return (
    <div className="sub">
      <SubHead title="Face verification" sub="We need one more try" tag="ASSISTED" onClose={onClose} />
      <div className="scroll"><div className="sub-body">
        {step === 0 && <Fragment>
          <div className="sub-lede"><div className="sl-ic warn"><Ic k="sun" s={24} c="#fff" /></div><h2>The light was a bit low</h2>
            <p>Your selfie scored <b>68</b> — not clear enough to confirm a match. Nothing is wrong with your application. A home-loan expert will call you in a moment to help.</p></div>
          <div className="info-note"><span className="ni"><Ic k="clock" s={16} /></span><span>Your progress is saved. Typical call-back: under 15 minutes.</span></div>
        </Fragment>}
        {step === 1 && <Fragment>
          <div className="call-card">
            <div className="call-av">PK</div>
            <div className="disp" style={{ fontSize: 17 }}>Priya · Ujjivan Home Loans</div>
            <div style={{ fontSize: 12, opacity: .7, marginTop: 3 }}>Incoming call · recorded for quality</div>
            <div className="call-actions">
              <button style={{ background: '#C0392B' }} onClick={() => setStep(2)}><Ic k="close" s={20} c="#fff" /></button>
              <button style={{ background: '#12A16B' }} onClick={() => { setStep(2); log('§13', 'Executive called within 15 min · view-only guidance', 'INFO'); }}><Ic k="call" s={20} c="#fff" /></button>
            </div>
          </div>
        </Fragment>}
        {step === 2 && <Fragment>
          <div className="sms"><div className="sh"><b>Priya (on call)</b><span>now</span></div>
            <p>&ldquo;Your selfie was taken in low light. Please stand facing a window. I&rsquo;m sending you a secure link that reopens only the selfie step — I can&rsquo;t take it for you.&rdquo;</p></div>
          <div className="sms"><div className="sh"><b>UJJIVN · SMS</b><span>now</span></div>
            <p>Re-initiate KYC for your home-loan application {DEAL.appId}: <a onClick={() => { log('§13', 'Single-use link (24 h, OTP-bound) — scope: Re-initiate KYC', 'INFO'); onRetry(); }}>ujjivansfb.in/r/7Hq2</a> · valid 24 hrs · do not share.</p></div>
        </Fragment>}
      </div></div>
      {step === 2 && <div className="sub-cta"><button className="btn teal" onClick={() => { log('§13', 'Single-use link (24 h, OTP-bound) — scope: Re-initiate KYC', 'INFO'); onRetry(); }}><Ic k="link" s={16} c="#fff" /> Open secure link</button></div>}
    </div>
  );
}

/* Income & credit: separate consents → AA (or statement upload) → 4 parallel lanes */
const AA_BANKS = [
  { id: 'hdfc', nm: 'HDFC Bank', sub: 'Accounts linked to your mobile', c: '#004C8F', ab: 'H' },
  { id: 'icici', nm: 'ICICI Bank', sub: 'Savings · Current', c: '#AE282E', ab: 'I' },
  { id: 'sbi', nm: 'State Bank of India', sub: 'Savings', c: '#22409A', ab: 'S' },
  { id: 'ujj', nm: 'Ujjivan SFB', sub: 'Savings', c: '#219D83', ab: 'U' },
];
/* Final cross-check across bank, bureau, salary slips (or employer certificate) and EPFO */
function triRows({ uan, manual, cert }) {
  const slipLab = manual ? (cert ? 'Employer cert.' : 'Salary slips') : 'Salary slips';
  const slip = (v, sc2) => (manual ? (cert ? [v, sc2, 'unverified'] : ['Not provided', null]) : [v, sc2]);
  const ep = (v, sc2) => (uan ? [v, sc2] : ['No UAN on PAN', null]);
  return [
    { k: 'Name', rule: `Score ≥ ${NAME_PASS} vs KYC`, cells: [['Bank', ['ARJUN R MEHTA', 94]], ['Bureau', ['ARJUN R MEHTA', 94]], [slipLab, slip('ARJUN RAMESH MEHTA', 100)], ['EPFO', ep('ARJUN RAMESH MEHTA', 100)]] },
    { k: 'Employer', rule: 'Fuzzy ≥ 80 on any two', cells: [['Bank', ['TECHNOVA SOLN SAL (narration)', 88]], ['Bureau', ['Technova Solutions', 96]], [slipLab, slip('Technova Solutions Pvt Ltd', 100)], ['EPFO', ep('TECHNOVA SOLUTIONS PVT LTD', 94)]] },
    { k: 'Monthly income', rule: 'Within ±15%; lowest verified is used', cells: [['Bank', ['₹65,000 median credit', 100]], ['Bureau', ['₹62–70k estimate', 100]], [slipLab, slip('₹65,000 net', 100)], ['EPFO', ep('Basic ₹26,000 = slip basic', 100)]] },
    { k: 'Existing EMIs', rule: 'Highest of the sources', cells: [['Bank', ['₹6,500 NACH', 100]], ['Bureau', ['₹6,500 personal loan', 100]], [slipLab, manual && !cert ? ['Not provided', null] : ['No loan deductions', 100]], ['EPFO', ['Not applicable', null]]] },
  ];
}

/* Stage 3 — financial data, straight after a KYC pass:
   bank (AA, or several statement PDFs) → UAN lookup from PAN → EPFO consent only if a UAN exists →
   salary slips with OCR name match (or "I don't have slips" → employer certificate, optional → manual) → lanes → final cross-check */
function FinScreen({ go }) {
  const { sc, data, set, log } = useJ();
  const [view, setView] = useState('bank');
  const [bank, setBank] = useState('hdfc'); const [otp, setOtp] = useState(''); const [acct, setAcct] = useState(true);
  const [route, setRoute] = useState('aa');                 // 'aa' | 'pdf'
  const [files, setFiles] = useState([]);                   // statement PDFs: {...STMT_FILES[i], st: 'reading'|'ok'|'bad'}
  const [epfo, setEpfo] = useState(false);
  const [slips, setSlips] = useState({});                   // month → 'reading' | 'ok' | 'bad'
  const [sheet, setSheet] = useState(null);                 // 'noss'
  const [cert, setCert] = useState(null);                   // null | 'reading' | 'ok'
  const [manual, setManual] = useState(false);
  const uan = uanFor(sc);

  /* Statement PDFs: page-1 OCR name check and per-file fraud checks before the file is accepted */
  const addFile = (f) => {
    setFiles((xs) => [...xs.filter((x) => x.id !== f.id), { ...f, st: 'reading' }]);
    setTimeout(() => {
      const bad = f.score < NAME_PASS;
      setFiles((xs) => xs.map((x) => (x.id === f.id ? { ...x, st: bad ? 'bad' : 'ok' } : x)));
      log('F-14-' + f.id.toUpperCase(), `${f.file}: page 1 holder "${f.holder}" · name ${f.score} vs KYC${bad ? ' → name mismatch, file rejected' : ''}`, bad ? 'FAIL' : 'PASS');
      if (!bad) log('F-15-' + f.id.toUpperCase(), `${f.file}: producer, fonts, running balance, account no. · 4/4`, 'PASS');
    }, 1100);
  };
  const okFiles = files.filter((f) => f.st === 'ok');
  const badFiles = files.filter((f) => f.st === 'bad');
  const months = okFiles.reduce((n, f) => n + f.months, 0);
  const covered = Math.min(months, STMT_MONTHS_NEEDED);
  const nextFile = STMT_FILES.find((f) => !files.some((x) => x.id === f.id));
  const pdfOk = covered >= STMT_MONTHS_NEEDED && !badFiles.length && !files.some((f) => f.st === 'reading');

  /* Salary slips: OCR + name triangulation against KYC */
  const addSlip = (m, bad) => {
    setSlips((x) => ({ ...x, [m]: 'reading' }));
    setTimeout(() => {
      const o = bad ? SLIP_BAD : SLIP_OCR[m];
      const fail = o.score < NAME_PASS;
      setSlips((x) => ({ ...x, [m]: fail ? 'bad' : 'ok' }));
      log('F-13-' + m.replace(' ', '').toUpperCase(), `Slip ${m}: OCR name "${o.name}" ${o.score} vs KYC${fail ? ' → name mismatch, slip rejected' : ` · employer ${uan ? 'matches EPFO' : 'matches bank narration'} · net ${inr(o.net)} = bank credit`}`, fail ? 'FAIL' : 'PASS');
    }, 1000);
  };
  const slipOk = SALARY_SLIPS.every((m) => slips[m] === 'ok');
  const slipBad = SALARY_SLIPS.some((m) => slips[m] === 'bad');
  const slipBusy = SALARY_SLIPS.some((m) => slips[m] === 'reading');

  const goNoSlips = () => {
    setSheet(null); setManual(true); setView('noss');
    log('F-16', `No salary slips → persona switched Salaried → ${PERSONAS[NO_SLIP_PERSONA].label} · STP stops at financial data`, 'REFER');
  };
  const finishNoSlips = (withCert) => {
    set({ personaKey: NO_SLIP_PERSONA, finManual: true });
    log('F-17', withCert ? `Employer certificate: OCR name "${EMP_CERT.name}" ${EMP_CERT.score} · ${EMP_CERT.employer} · net ${inr(EMP_CERT.net)} (to be verified by credit)` : 'Employer certificate skipped', withCert ? 'PASS' : 'INFO');
    setView('lanes');
  };

  if (view === 'tamper') return (
    <div className="sub" key="tamper"><Fetching key="tamper" title="Checking your statements together" sub={`${okFiles.length} files · ${covered} months`}
      lines={[['Same account in every file', ARJUN.acct], ['Periods continuous, no overlap', 'OK'], ['Opening = previous closing balance', 'MATCH'], ['Salary credits found', '12 / 12']]}
      onDone={() => { log('F-01', `AA unavailable → ${okFiles.length} statement PDFs · 12 months continuous · same a/c · tamper score below threshold`, 'PASS'); setView('uan'); }} /></div>
  );
  if (view === 'uan') return (
    <div className="sub" key="uan"><Fetching key="uan" title="Looking up your UAN" sub="From your PAN · no OTP needed"
      lines={[['PAN → EPFO UAN lookup', uan ? 'FOUND' : 'NOT FOUND'], uan ? ['UAN', uan] : ['EPFO consent', 'NOT ASKED']]}
      onDone={() => {
        log('E-00', uan ? `UAN ${uan} found from PAN → EPFO consent asked` : 'No UAN linked to PAN → EPFO consent not asked · employment from slips + bank narration', uan ? 'PASS' : 'INFO');
        setView(uan ? 'epfo' : 'slips');
      }} /></div>
  );
  if (view === 'lanes') return <Lanes uan={!!uan} manual={manual} onDone={() => setView('res')} />;
  if (view === 'res') {
    const rows = triRows({ uan, manual, cert: cert === 'ok' });
    const okCells = (r) => r.cells.filter(([, [, sc2]]) => sc2 != null);
    return (
      <div className="sub">
        <SubHead title={manual ? 'Sent for credit review' : 'Income & credit verified'} sub="Cross-checked across your sources" tag={`STAGE 3 / ${STAGE_COUNT}`} onBack={() => setView(manual ? 'noss' : 'slips')} />
        <div className="scroll"><div className="sub-body">
          {manual
            ? <div className="sub-lede" style={{ marginBottom: 12 }}><div className="sl-ic warn"><Ic k="clock" s={24} c="#fff" /></div><h2>A credit officer will check your income</h2><p>Without salary slips this can&rsquo;t be approved automatically. We&rsquo;ll review it, usually within 1 working day, and tell you here and by SMS.</p></div>
            : <div className="sub-lede" style={{ marginBottom: 12 }}><div className="sl-ic ok"><Check s={24} /></div><h2>Your numbers agree</h2><p>We cross-checked your bank, credit bureau{uan ? ', salary slips and EPFO' : ' and salary slips'}. Next, our engine works out your offer.</p></div>}
          <div className="kv-title">Cross-check · {rows[0].cells.length} sources</div>
          {rows.map((r) => {
            const have = okCells(r), weak = manual && (r.k === 'Monthly income' || (r.k !== 'Existing EMIs' && have.length < 3));
            return (
              <details className="tri" key={r.k}>
                <summary><span className="tri-k">{r.k}</span><span className={'tri-r' + (weak ? ' warn' : '')}>{weak ? 'Needs review' : r.k === 'Monthly income' ? 'Using ₹65,000' : r.k === 'Existing EMIs' ? 'Using ₹6,500' : `${have.length}/${r.cells.length} match`}</span><Ic k="chev" s={14} /></summary>
                <div className="tri-b">
                  {r.cells.map(([src, [v, sc2, note]]) => (
                    <div className={'tri-c' + (sc2 == null ? ' na' : '')} key={src}><span className="tri-s">{src}</span><span className="tri-v">{v}{note && <em> · {note}</em>}</span>
                      {sc2 != null ? <span className="tri-sc">{sc2 === 100 && r.k !== 'Name' && r.k !== 'Employer' ? <Check s={11} /> : sc2}</span> : <span className="tri-sc na">—</span>}</div>
                  ))}
                  <div className="hint" style={{ marginTop: 6 }}>Rule: {r.rule}</div>
                </div>
              </details>
            );
          })}
          <KV title="What we found" rows={[
            ['Take-home (median, 6 mths)', '₹65,000 · 6/6 credits'], ['Employer', uan ? 'Technova Solutions · EPF 12/12' : 'Technova Solutions · from slips + bank'],
            ['Salary slips', manual ? (cert === 'ok' ? 'None · employer certificate given' : 'None given') : `${SALARY_SLIPS.length} months · OCR name match`],
            ['Credit score', `CIBIL ${ARJUN.cibil}`], ['Current EMIs', '₹6,500 (personal loan, 14 left)'], ['Token to seller', '₹1,00,000 IMPS · 12 Sep'],
            ['Salary account', `${ARJUN.bank} ${ARJUN.acct} · ${route === 'pdf' ? `${okFiles.length} PDFs` : 'AA'}`]]} />
        </div></div>
        <div className="sub-cta">
          {manual
            ? <button className="btn teal" onClick={() => { log('MANUAL-UW', 'Credit officer: income ₹65,000 accepted (bank + bureau' + (cert === 'ok' ? ' + employer certificate' : '') + ') · cash-salary haircut not applied (salary via bank)', 'PASS'); set({ fin: FIN_MANUAL }); go('uw'); }}>Continue · demo: officer approves</button>
            : <button className="btn teal" onClick={() => { set({ fin: FIN_DONE }); go('uw'); }}>See my offer</button>}
        </div>
      </div>
    );
  }
  const order = ['bank', 'otp', 'disc', 'aaok', 'epfo', 'slips'];
  const idx = Math.max(0, order.indexOf(view === 'upload' || view === 'down' ? 'aaok' : view === 'noss' ? 'slips' : view));
  const back = {
    bank: () => go('kycDecision'), down: () => setView('bank'), upload: () => setView(sc === 'aaDown' && bank === 'hdfc' ? 'down' : 'bank'),
    otp: () => setView('bank'), disc: () => setView('otp'), aaok: () => setView('disc'),
    epfo: () => setView(route === 'pdf' ? 'upload' : 'aaok'), slips: () => setView(uan ? 'epfo' : route === 'pdf' ? 'upload' : 'aaok'),
    noss: () => { setManual(false); setView('slips'); },
  }[view];
  return (
    <div className="sub">
      <SubHead title="Your income" sub={uan ? 'Bank · EPFO · salary slips' : 'Bank · salary slips'} tag={`STAGE 3 / ${STAGE_COUNT}`} step={idx} total={6} onBack={back} />
      <div className="scroll"><div className="sub-body">
        {view === 'bank' && <Fragment>
          {data.kycOutcome === 'MANUAL' && <div className="info-note" style={{ marginBottom: 12 }}><span className="ni"><Ic k="clock" s={16} /></span><span>We&rsquo;re checking a couple of KYC things in the background. Carry on.</span></div>}
          <div className="sub-lede"><div className="sl-ic"><Ic k="bank" s={24} c="#fff" /></div><h2>Where does your salary come in?</h2><p>You already approved Account Aggregator. Pick the bank — we&rsquo;ll never ask for your net-banking password.</p></div>
          <div className="choice">{AA_BANKS.map((b) => (
            <div key={b.id} className={'choice-card' + (bank === b.id ? ' sel' : '')} onClick={() => setBank(b.id)}>
              <div className="bank-mark" style={{ background: b.c }}>{b.ab}</div>
              <div className="cc-body"><div className="cc-t">{b.nm}</div><div className="cc-d">{b.sub}</div></div><div className="radio" />
            </div>))}</div>
          <div className="center" style={{ marginTop: 12 }}><button className="link-btn" onClick={() => { setRoute('pdf'); setView('upload'); }}><Ic k="upload" s={14} /> Upload statement PDFs instead</button></div>
        </Fragment>}
        {view === 'down' && <Fragment>
          <div className="sub-lede"><div className="sl-ic warn"><Ic k="alert" s={24} c="#fff" /></div><h2>HDFC Bank isn&rsquo;t responding on Account Aggregator</h2><p>We tried twice and the backup route. You can upload bank-issued e-statements instead — it takes a minute.</p></div>
          <div className="choice">
            <div className="choice-card or" onClick={() => { setRoute('pdf'); setView('upload'); }}><div className="cc-ic"><Ic k="upload" s={20} /></div><div className="cc-body"><div className="cc-t">Upload 12 months of e-statements (PDF)</div><div className="cc-d">One file or several. Password-protected files are fine.</div></div><Ic k="chev" s={16} c="var(--faint)" /></div>
            <div className="choice-or">OR</div>
            <div className="choice-card" onClick={() => setView('bank')}><div className="cc-ic"><Ic k="bank" s={20} /></div><div className="cc-body"><div className="cc-t">Try another bank</div><div className="cc-d">If your salary also lands elsewhere.</div></div><Ic k="chev" s={16} c="var(--faint)" /></div>
          </div>
        </Fragment>}
        {view === 'upload' && <Fragment>
          <div className="sub-lede"><h2 style={{ fontSize: 18 }}>Upload your bank statements</h2><p>Original PDFs from {ARJUN.bank} covering the last 12 months. Lots of transactions? Add as many files as you downloaded.</p></div>
          <div className="cover">
            <div className="cover-h"><b>{covered} of {STMT_MONTHS_NEEDED} months</b><span>{covered >= STMT_MONTHS_NEEDED ? 'Oct 2025 – Sep 2026 covered' : okFiles.length ? 'Add the remaining months' : 'Oct 2025 – Sep 2026 needed'}</span></div>
            <div className="cover-bar">{Array.from({ length: STMT_MONTHS_NEEDED }).map((_, i) => <i key={i} className={i < covered ? 'on' : ''} />)}</div>
          </div>
          {files.map((f) => (
            <div key={f.id} className={'doc-row stmt' + (f.st === 'ok' ? ' done' : f.st === 'bad' ? ' bad' : '')}>
              <div className="di"><Ic k={f.st === 'ok' ? 'check' : f.st === 'bad' ? 'alert' : 'doc'} s={18} /></div>
              <div className="dn"><b>{f.file}</b>
                {f.st === 'reading' && <span>Reading page 1 · running fraud checks…</span>}
                {f.st === 'ok' && <span className="ocr">Page 1: {f.holder} · name {f.score} · a/c {f.acct} · {f.from} – {f.to}</span>}
                {f.st === 'ok' && <span className="fchk"><Check s={9} /> {STMT_FRAUD_CHECKS.length}/{STMT_FRAUD_CHECKS.length} fraud checks passed</span>}
                {f.st === 'bad' && <span className="err"><b>Name mismatch.</b> Page 1 shows &ldquo;{f.holder}&rdquo;, but your KYC name is &ldquo;{ARJUN.name.toUpperCase()}&rdquo;. Upload a statement in your own name.</span>}
              </div>
              {f.st === 'reading' ? <div className="spin-dark" /> : <button className="mini-btn ghost-mini" aria-label={`Remove ${f.file}`} onClick={() => setFiles((xs) => xs.filter((x) => x.id !== f.id))}><Ic k="close" s={12} /></button>}
            </div>
          ))}
          {nextFile && <button className="add-file" onClick={() => addFile(nextFile)}><Ic k="upload" s={15} /> {files.length ? 'Add another PDF' : 'Choose PDF files'}</button>}
          <div className="hint" style={{ marginTop: 8 }}>We read only page 1 to check the name and account, then check every page for tampering.</div>
          <div className="center" style={{ gap: 6, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', marginTop: 8 }}>
            <DemoChip onClick={() => STMT_FILES.forEach((f) => !files.some((x) => x.id === f.id) && addFile(f))}>Add Arjun&rsquo;s 2 PDFs</DemoChip>
            <DemoChip onClick={() => addFile(STMT_BAD)}>Add a statement in another name</DemoChip>
          </div>
        </Fragment>}
        {view === 'otp' && <Fragment>
          <div className="otp-sent">Enter the OTP from your Account Aggregator, sent to<br /><b>{ARJUN.mobileMasked}</b></div>
          <OtpRow value={otp} onChange={setOtp} /><ResendLine />
        </Fragment>}
        {view === 'disc' && <Fragment>
          <div className="sub-lede"><div className="sl-ic ok"><Check s={24} /></div><h2>Accounts found</h2><p>Choose the account your salary comes into.</p></div>
          <div className={'choice-card' + (acct ? ' sel' : '')} onClick={() => setAcct(!acct)}><Cbox on={acct} /><div className="cc-body"><div className="cc-t">Savings account</div><div className="cc-d mono">{ARJUN.bank} · {ARJUN.acct}</div></div></div>
        </Fragment>}
        {view === 'aaok' && <Fragment>
          <div className="consent-panel">
            <div className="cp-head"><div className="cp-logo"><Ic k="bank" s={17} c="#fff" /></div><div><div className="cp-ht">Ujjivan Small Finance Bank</div><div className="cp-hs">requests via your Account Aggregator</div></div></div>
            {[['What', 'Deposit-account statements (transactions & balances)'], ['Account', `${ARJUN.bank} ${ARJUN.acct}`], ['Period', 'Last 12 months'], ['Purpose', 'Loan underwriting'], ['Frequency', 'One-time fetch'], ['Consent expires', '30 days']].map(([k, v]) =>
              <div className="cp-row" key={k}><span className="cp-k">{k}</span><span className="cp-v">{v}</span></div>)}
          </div>
          <div className="foot-note">Revoke anytime from your AA app — we&rsquo;ll stop and delete the fetched data as the consent requires.</div>
        </Fragment>}
        {view === 'epfo' && <Fragment>
          <div className="sub-lede"><div className="sl-ic"><Ic k="building" s={24} c="#fff" /></div><h2>Confirm your employer with EPFO</h2><p>We found a UAN linked to your PAN. EPFO confirms where you work and your last PF contributions.</p></div>
          <div className="info-note ok" style={{ marginBottom: 12 }}><span className="ni"><Check s={14} /></span><span>UAN <b className="mono">{uan}</b> · linked to PAN {ARJUN.pan.slice(0, 3)}••••{ARJUN.pan.slice(-2)}</span></div>
          <div className="consents" style={{ background: '#fff', border: '1.5px solid var(--border)', borderRadius: 14, padding: '2px 12px', marginBottom: 12 }}>
            <Consent on={epfo} onToggle={() => setEpfo(!epfo)}><b>EPFO / UAN</b> — employer and last six PF contributions, one-time.</Consent>
          </div>
          <div className="center"><DemoChip onClick={() => setEpfo(true)}>Tick EPFO</DemoChip></div>
        </Fragment>}
        {view === 'slips' && <Fragment>
          <div className="sub-lede"><div className="sl-ic"><Ic k="doc" s={24} c="#fff" /></div><h2>Your last 3 salary slips</h2><p>We read each slip and match the name, employer and net pay with your KYC, {uan ? 'EPFO' : 'bank narration'} and bank credits.</p></div>
          {!uan && <div className="info-note" style={{ marginBottom: 12 }}><span className="ni"><Ic k="info" s={16} /></span><span>No UAN is linked to your PAN, so we won&rsquo;t ask for EPFO. Your slips and bank credits confirm your employer.</span></div>}
          {SALARY_SLIPS.map((m) => {
            const st = slips[m], o = st === 'bad' ? SLIP_BAD : SLIP_OCR[m];
            return (
              <div key={m} className={'doc-row stmt' + (st === 'ok' ? ' done' : st === 'bad' ? ' bad' : '')}>
                <div className="di"><Ic k={st === 'ok' ? 'check' : st === 'bad' ? 'alert' : 'doc'} s={18} /></div>
                <div className="dn"><b>Salary slip · {m}</b>
                  {!st && <span>PDF or photo</span>}
                  {st === 'reading' && <span>Reading the slip…</span>}
                  {st === 'ok' && <span className="ocr">{o.name} · name {o.score} · {o.employer.replace(' Pvt Ltd', '')} · net {inr(o.net)}</span>}
                  {st === 'ok' && <span className="fchk"><Check s={9} /> Name, employer and net pay match</span>}
                  {st === 'bad' && <span className="err"><b>Name mismatch.</b> This slip shows &ldquo;{o.name}&rdquo;, not &ldquo;{ARJUN.name.toUpperCase()}&rdquo;. Upload your own slip for {m}.</span>}
                </div>
                {!st && <button className="mini-btn" onClick={() => addSlip(m)}>Upload</button>}
                {st === 'reading' && <div className="spin-dark" />}
                {st === 'bad' && <button className="mini-btn" onClick={() => addSlip(m)}>Replace</button>}
              </div>);
          })}
          <div className="center" style={{ gap: 6, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', marginTop: 4 }}>
            <DemoChip onClick={() => SALARY_SLIPS.forEach((m) => slips[m] !== 'ok' && addSlip(m))}>Add Arjun&rsquo;s 3 slips</DemoChip>
            <DemoChip onClick={() => addSlip(SALARY_SLIPS[2], true)}>Upload a slip in another name</DemoChip>
          </div>
          <button className="alt-path" onClick={() => setSheet('noss')}><Ic k="info" s={15} /><span>I don&rsquo;t have salary slips</span><Ic k="chev" s={14} /></button>
        </Fragment>}
        {view === 'noss' && <Fragment>
          <div className="sub-lede"><div className="sl-ic warn"><Ic k="doc" s={24} c="#fff" /></div><h2>Add an employer certificate</h2><p>A letter from your employer stating your role, joining date and monthly salary. It&rsquo;s optional, but it speeds up the review.</p></div>
          <div className="info-note warn" style={{ marginBottom: 12 }}><span className="ni"><Ic k="clock" s={16} /></span><span>Your profile is now <b>{PERSONAS[NO_SLIP_PERSONA].label.toLowerCase()}</b> and a credit officer reviews your income, usually within 1 working day.</span></div>
          <div className={'doc-row stmt' + (cert === 'ok' ? ' done' : '')}>
            <div className="di"><Ic k={cert === 'ok' ? 'check' : 'doc'} s={18} /></div>
            <div className="dn"><b>{cert === 'ok' ? EMP_CERT.file : 'Employer certificate'}</b>
              {!cert && <span>PDF or photo · on company letterhead</span>}
              {cert === 'reading' && <span>Reading the certificate…</span>}
              {cert === 'ok' && <span className="ocr">{EMP_CERT.name} · name {EMP_CERT.score} · {EMP_CERT.employer.replace(' Pvt Ltd', '')} · {inr(EMP_CERT.net)}/mo · since {EMP_CERT.since}</span>}
            </div>
            {!cert && <button className="mini-btn" onClick={() => { setCert('reading'); setTimeout(() => setCert('ok'), 1000); }}>Upload</button>}
            {cert === 'reading' && <div className="spin-dark" />}
          </div>
        </Fragment>}
      </div></div>
      {view === 'bank' && <div className="sub-cta"><button className="btn teal" onClick={() => { setRoute('aa'); setView(sc === 'aaDown' && bank === 'hdfc' ? 'down' : 'otp'); }}>Continue with {AA_BANKS.find((b) => b.id === bank).nm}</button></div>}
      {view === 'upload' && <div className="sub-cta"><button className={'btn teal' + (pdfOk ? '' : ' off')} onClick={() => pdfOk && setView('tamper')}>
        {badFiles.length ? 'Remove the mismatched file to continue' : covered < STMT_MONTHS_NEEDED ? `Add ${STMT_MONTHS_NEEDED - covered} more month${STMT_MONTHS_NEEDED - covered > 1 ? 's' : ''} to continue` : `Verify ${okFiles.length} statement${okFiles.length > 1 ? 's' : ''}`}</button></div>}
      {view === 'otp' && <div className="sub-cta"><button className={'btn teal' + (otp.length === 6 ? '' : ' off')} onClick={() => otp.length === 6 && setView('disc')}>Verify</button></div>}
      {view === 'disc' && <div className="sub-cta"><button className={'btn teal' + (acct ? '' : ' off')} onClick={() => acct && setView('aaok')}>Continue</button></div>}
      {view === 'aaok' && <div className="sub-cta"><button className="btn teal" onClick={() => { log('F-00', 'AA fetch approved · 12 months', 'PASS'); setView('uan'); }}><Ic k="shield" s={16} c="#fff" /> Approve &amp; share</button></div>}
      {view === 'epfo' && <div className="sub-cta"><button className={'btn teal' + (epfo ? '' : ' off')} onClick={() => { if (!epfo) return; log('E-00C', `EPFO consent given for UAN ${uan}`, 'PASS'); setView('slips'); }}>Continue</button></div>}
      {view === 'slips' && <div className="sub-cta"><button className={'btn teal' + (slipOk ? '' : ' off')} onClick={() => {
        if (!slipOk) return;
        log('F-13', `Salary slips ${SALARY_SLIPS.length}/${SALARY_SLIPS.length} · OCR names ≥ ${NAME_PASS} · net matches bank credits`, 'PASS'); setView('lanes');
      }}>{slipBad ? 'Replace the mismatched slip to continue' : slipBusy ? 'Reading your slips…' : 'Build my financial profile'}</button></div>}
      {view === 'noss' && <div className="sub-cta">
        <button className={'btn teal' + (cert === 'ok' ? '' : ' off')} onClick={() => cert === 'ok' && finishNoSlips(true)}>Continue with certificate</button>
        <button className="btn ghost" style={{ marginTop: 10 }} onClick={() => finishNoSlips(false)}>Skip, continue without it</button>
      </div>}
      {sheet === 'noss' && (
        <Sheet onClose={() => setSheet(null)}>
          <h3>No salary slips?</h3>
          <p className="lede">That&rsquo;s fine, but it changes how we look at your income. Without slips we can&rsquo;t treat you as a regular salaried employee, so:</p>
          <div className="sub-points" style={{ margin: '0 0 16px' }}>
            <div className="sub-point"><span className="sp-ic"><Ic k="user" s={12} /></span><span>Your profile moves from <b>Salaried</b> to <b>{PERSONAS[NO_SLIP_PERSONA].label}</b>.</span></div>
            <div className="sub-point"><span className="sp-ic"><Ic k="doc" s={12} /></span><span>You can add an <b>employer certificate</b> instead, or skip it.</span></div>
            <div className="sub-point"><span className="sp-ic"><Ic k="clock" s={12} /></span><span>A credit officer reviews your income (about 1 working day) instead of an instant decision.</span></div>
          </div>
          <button className="btn" onClick={goNoSlips}>I don&rsquo;t have slips, continue</button>
          <button className="btn ghost" style={{ marginTop: 10 }} onClick={() => setSheet(null)}>I&rsquo;ll upload my slips</button>
        </Sheet>
      )}
    </div>
  );
}

/* Stage 3 parallel orchestration — 4 lanes, 1 gate */
function Lanes({ onDone, uan = true, manual = false }) {
  const { log } = useJ();
  const L = [
    { t: 'Identity', items: [['CKYC', 'FOUND', 1], ['OKYC', 'MATCH', 2], ['Face', 'PASS', 3]] },
    { t: 'Bureau', items: [['CIBIL', '762', 2], ['DPD 24m', '0', 3], ['Enquiries 3m', '1', 4]] },
    { t: 'Banking · AA', items: [['Salary 6/6', '₹65,000', 3], ['Bounces', '0', 5], ['Token', '₹1L', 6]] },
    { t: 'Employment & checks', items: [[uan ? 'EPFO' : 'Slips + narration', uan ? '12/12' : manual ? 'REVIEW' : 'MATCH', 2], ['Penny drop', '100', 4], ['Screening', 'CLEAR', 5]] },
  ];
  const [t, setT] = useState(0);
  useEffect(() => {
    if (t > 7) {
      [['B-01', 'Bureau hit, PAN match', 'PASS'], ['B-02', 'CIBIL 762 (green)', 'PASS'], ['B-03', 'No current overdue', 'PASS'], ['B-04', '0 DPD in 24 months', 'PASS'], ['B-05', 'No derogatory', 'PASS'], ['B-06', '1 enquiry in 3 months', 'PASS'], ['B-07', 'Unsecured ₹1.08L ≤ 12× income', 'PASS'],
        ['F-02', 'Salary 6/6, same employer, variance <1%', 'PASS'], ['F-03', 'AA median ₹65,000 = declared', 'PASS'], ['F-04', '0 bounces', 'PASS'], ['F-05', 'No hidden NACH debits', 'PASS'], ['F-06', 'Cash 2.1%, no circular flow', 'PASS'], ['F-07', 'ABB ₹41,200 ≥ 1 EMI', 'PASS'], ['F-08', 'Balance ₹4.13L + token ≥ 50% own contribution', 'PASS'], ['F-09', 'IMPS ₹1,00,000 → SURESH K JAIN', 'PASS'], ['F-10', 'AA holder name 100', 'PASS'], ['F-11', 'Penny-drop name 100, same a/c', 'PASS'],
        uan ? ['E-01', 'EPFO establishment match 94, last contribution Sep-26', 'PASS'] : ['E-01', manual ? 'No EPFO, no slips → employment to credit review' : 'No UAN → employer from slips 100 + bank narration 88', manual ? 'REFER' : 'PASS'], ['K-08', 'Sanctions / wilful defaulter / suit-filed: no hit', 'PASS'], ['K-10', 'Telco name score ≥ 70', 'PASS']].forEach(([a, b, c]) => log(a, b, c));
      [['T-01', 'Name across bank, bureau' + (manual ? '' : ', slips') + (uan ? ', EPFO' : '') + ' ≥ 85', 'PASS'], ['T-02', 'Employer agrees on ≥ 2 sources', manual && !uan ? 'REFER' : 'PASS'], ['T-03', 'Income within ±15% · ₹65,000 used', manual ? 'REFER' : 'PASS'], ['T-04', 'Obligations: max of bank and bureau ₹6,500', 'PASS']].forEach(([a, b, c]) => log(a, b, c));
      const x = setTimeout(onDone, 900); return () => clearTimeout(x);
    }
    const x = setTimeout(() => setT(t + 1), 520); return () => clearTimeout(x);
  }, [t]);
  return (
    <div className="sub"><div className="fetching" style={{ paddingTop: 40 }}>
      <div className="ft-ring" />
      <h2>Building your financial profile</h2>
      <div className="ft-sub">Four checks run in parallel — as long as the slowest one</div>
      <div className="lanes">
        {L.map((l) => {
          const done = l.items.every((i) => t >= i[2]);
          return (
            <div key={l.t} className={'lane' + (done ? ' done' : '')}>
              <div className="lh">{l.t}{done ? <Check s={12} /> : <span className="mini-spin" />}</div>
              <div className="ll">{l.items.map(([n, v, at]) => <div key={n} className={'li' + (t >= at ? ' on' : '')}><span>{n}</span><b>{t >= at ? v : '…'}</b></div>)}</div>
            </div>
          );
        })}
      </div>
      <div className="gate">{t > 6 ? <Check s={11} /> : <span className="mini-spin" />} Gate · {t > 6 ? 'all lanes reported' : 'waiting for all lanes'}</div>
    </div></div>
  );
}
