/* Shell — router, journey state, scenario switcher and BRE console */

const URLS = {
  web: 'home-loans', lead1: 'home-loans/apply', lead2: 'home-loans/apply', lead3: 'home-loans/apply', eligLoad: 'home-loans/apply/eligibility', elig: 'home-loans/apply/eligibility',
};
const urlFor = (s) => URLS[s] || `home-loans/application/${DEAL.appId}`;

/* Data a stage needs when the console jumps straight to it */
const KYC_DONE = { pan: 'ABCPM1234K · name match 100', aadhaar: 'DigiLocker e-KYC · address verified', face: 'Live · match 92', consents: 'Bureau ✓ · Account Aggregator ✓' };
const PROP_DONE = { docs: '7 documents · OCR classified', seller: 'Identity, ownership & payee verified', valuer: 'Visit done · report submitted' };
/* Co-applicants already on file when the console jumps past stage 4 */
const SC_COAPPS = {
  coappUplift: [{ ...COAPP_DEMO, id: 'c1', financial: true, countIncome: true, coOwner: false, mode: 'withMe', status: 'done' }],
  coappMandatory: [{ ...COAPP_DEMO, id: 'c1', financial: true, countIncome: true, coOwner: true, mode: 'invite', status: 'invited' }],
};
function defaultsFor(stage, sc = 'happy') {
  const b = dealBase(sc), d = {};
  if (stage >= 2) Object.assign(d, { lead: true, emp: 'Salaried', price: b.price, ask: b.ask, tenure: DEAL.tenureYrs, owners: sc === 'coappMandatory' ? 'Jointly with spouse' : 'Just me' });
  if (stage >= 3) d.kyc = KYC_DONE;
  if (stage >= 4) Object.assign(d, { kycOutcome: sc === 'faceGrey' ? 'MANUAL' : 'PASS', fin: FIN_DONE });
  if (stage >= 5) {
    const coapps = SC_COAPPS[sc] || [];
    const elig = offerFor(sc, coIncomeOf({ coapps }), DEAL.tenureYrs).elig;
    Object.assign(d, { offerShown: true, coapps, ask: Math.min(b.ask, elig), nudge: { t1: true, t2: sc === 'coappSkip', skipped: sc === 'coappSkip' } });
  }
  if (stage >= 6) Object.assign(d, { feePaid: true, locked: { amount: d.ask, tenure: DEAL.tenureYrs } });
  if (stage >= 7) d.prop = PROP_DONE;
  if (stage >= 9) d.sign = { esign: '8 documents signed', enach: 'e-NACH accepted' };
  // valLow from the final offer on means the counter-offer was already accepted
  if (sc === 'valLow' && stage >= 7) d.ask = dealFor('valLow').sanctioned;
  return d;
}

// Deep link for demos: index.html#<screen>&<scenario>, e.g. #done&sellerLoan
const HASH = location.hash.slice(1).split('&');
const START = SCREEN_STAGE[HASH[0]] ? HASH[0] : 'web';
const START_SC = SCENARIOS.some((x) => x.id === HASH[1]) ? HASH[1] : 'happy';

/* Control tower (ops console): property document checklist per transaction type. Ops edits it without a release;
   the customer's "Property papers" task reads it live. Switch the type here to see the checklist change. */
function ControlTower({ sc, data, set }) {
  const { t, docs } = propDocsFor(sc, data);
  return (
    <div className="panel">
      <h3>Control tower · property papers <small>{CONTROL_TOWER.version}</small></h3>
      <select className="scn" value={t} onChange={(e) => set({ txnType: e.target.value })}>
        {Object.entries(CONTROL_TOWER.types).map(([k, v]) => <option key={k} value={k}>{v.label} · {v.code}</option>)}
      </select>
      <div className="ct-list" style={{ marginTop: 8 }}>
        {docs.map((d) => (
          <div className={'ct-row' + (d.needed ? '' : ' off')} key={d.n}>
            <span style={{ flex: 1 }}>{d.needed ? '●' : '○'} {d.n}</span>
            <span style={{ color: '#6E9599', fontSize: 10.5 }}>{d.when ? (d.needed ? 'applies' : WHEN_LABEL[d.when]) : d.who}</span>
          </div>
        ))}
      </div>
      <div className="scn-desc" style={{ marginTop: 8 }}>Managed by {CONTROL_TOWER.owner} · updated {CONTROL_TOWER.updated}. Changes reach the app without a release.</div>
    </div>
  );
}

function App() {
  const [screen, setScreen] = useState(START);
  const [sc, setSc] = useState(START_SC);
  const [data, setData] = useState(() => defaultsFor(SCREEN_STAGE[START], START_SC));
  const [logs, setLogs] = useState([]);
  const [key, setKey] = useState(0);
  const logRef = useRef(null);

  const set = (patch) => setData((d) => ({ ...d, ...patch }));
  const log = (id, text, outcome = 'PASS') => setLogs((l) => [...l.filter((x) => x.id !== id), { id, text, outcome }]);
  const go = (s) => setScreen(s);
  const reset = (nextSc = sc) => { setSc(nextSc); setData({}); setLogs([]); setScreen('web'); setKey((k) => k + 1); };
  const jump = (st) => {
    const stage = STAGES.find((x) => x.n === st);
    setData(defaultsFor(st, sc));
    setLogs([{ id: 'JUMP', text: `Jumped to stage ${st} with defaults`, outcome: 'INFO' }]);
    setScreen(stage.start); setKey((k) => k + 1);
  };
  useEffect(() => { if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight; }, [logs]);

  const curStage = SCREEN_STAGE[screen] || 1;
  const scObj = SCENARIOS.find((x) => x.id === sc);
  const S = {
    web: <Landing go={go} />, lead1: <Lead1 go={go} />, lead2: <Lead2 go={go} />, lead3: <Lead3 go={go} />,
    eligLoad: <BrandLoader msg="Calculating your eligibility" sub="Using only what you told us — no credit check yet" ms={2300} onDone={() => go('elig')} />,
    elig: <Eligibility go={go} />, kyc: <KycHub go={go} />, kycDecision: <KycDecision go={go} />, fin: <FinScreen go={go} />,
    uw: <Underwrite go={go} />, offer: <Offer go={go} />, coapp: <Coapp go={go} />, coappKyc: <CoappKyc go={go} />, rerun: <Rerun go={go} />,
    lock: <Lock go={go} />, ips: <InPrinciple go={go} />,
    prop: <PropHub go={go} />, propEngine: <PropEngine go={go} />, cleared: <Cleared go={go} />,
    final: <FinalOffer go={go} />, sign: <SignHub go={go} />, dcheck: <DCheck go={go} />, reg: <Registration go={go} />,
    done: <Done restart={() => reset()} />,
  };

  return (
    <JourneyCtx.Provider value={{ sc, data, set, log }}>
      <div className="stage">
        <div className="proto-banner"><Ic k="alert" s={14} /> Design prototype, not an Ujjivan SFB website. Demo data only; nothing you type is sent anywhere.</div>
        <div className="stage-header">
          <div className="stage-brand"><Wordmark light size={34} />
            <div><h1>Home Loan journey prototype</h1><p>Persona: Arjun Mehta, salaried, Nagpur · buyer side, end to end</p></div></div>
          <div className="meta">HL-STP · {DEAL.appId}</div>
        </div>
        <div className="layout">
          <div className="phone-shell">
            <div className="phone-label">Customer · Android</div>
            <AndroidDevice url={urlFor(screen)}><Fragment key={key + screen}>{S[screen]}</Fragment></AndroidDevice>
          </div>
          <div className="console">
            <div className="panel">
              <h3>Scenario <small>{SCENARIOS.findIndex((x) => x.id === sc) + 1} / {SCENARIOS.length}</small></h3>
              <select className="scn" value={sc} onChange={(e) => reset(e.target.value)}>
                {SCENARIOS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
              </select>
              <div className="scn-desc">{scObj.desc}</div>
            </div>
            <div className="panel">
              <h3>Journey stages <small>click to jump</small></h3>
              {STAGES.map((x) => (
                <button key={x.n} className={'stp' + (x.n < curStage ? ' done' : x.n === curStage ? ' on' : '')} onClick={() => jump(x.n)}>
                  <span className="n">{x.n < curStage ? '✓' : x.n}</span>{x.name}{x.human && <span className="h">{x.human}</span>}
                </button>
              ))}
            </div>
            <ControlTower sc={sc} data={data} set={set} />
            <div className="panel">
              <h3>Rule engine log <small>{logs.length} entries</small></h3>
              <div className="log" ref={logRef}>
                {logs.length === 0 ? <div className="log-empty">Rules fire here as Arjun moves through the journey.</div>
                  : logs.map((l) => <div className="log-row" key={l.id}><span className="id">{l.id}</span><span className="tx">{l.text}</span><span className={'oc ' + l.outcome}>{l.outcome}</span></div>)}
              </div>
            </div>
            <div className="kbd-note">Prototype only. All figures are illustrative and live in <span className="mono">src/data.jsx</span>. OTPs auto-fill with the demo chip. <a href="rulebook/index.html" style={{ color: 'var(--og)' }}>Open the BRE rule book →</a></div>
          </div>
        </div>
      </div>
    </JourneyCtx.Provider>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
