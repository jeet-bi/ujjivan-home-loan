/* Persona, product terms and scenario switches — all figures from
   "Home Loan STP Journey — BRE & Rule Book" (synthetic test data, application HL-2026-10-000482).
   Update numbers here only; screens read from these objects. */

const ARJUN = {
  name: 'Arjun Ramesh Mehta', first: 'Arjun', mobile: '98765 43210', mobileMasked: '+91 98765 ••210',
  email: 'arjun.mehta@gmail.com', dob: '17-03-1994', age: 32, pan: 'ABCPM1234K', aadhaarLast4: '4821',
  ckyc: '300012345678901', father: 'Ramesh Chand Mehta',
  address: 'House 14, Gali No 3, Shanti Nagar, Nagpur 440015',
  employer: 'Technova Solutions Pvt Ltd', employerCat: 'B', tenureJob: '4 yrs 2 mths',
  net: 65000, gross: 82000, existingEmi: 6500, plLeft: 14,
  bank: 'HDFC Bank', acct: 'XXXXXX4417', ifsc: 'HDFC0001234',
  altBank: 'ICICI Bank', altAcct: 'XXXXXX9150',
  uan: '1009XXXXXX21', cibil: 762,
  dobText: '17 Mar 1994', gender: 'Male', initials: 'AM', aadhaarFull: '5284 7190 4821',
};

const DEAL = {
  appId: 'HL-2026-10-000482', propertyType: 'Independent house', purpose: 'Resale purchase',
  address: 'House 18, Gali No 3, Shanti Nagar, Nagpur 440015', pin: '440015',
  price: 2500000, ask: 2000000, tenureYrs: 20, token: 100000,
  seller: 'Suresh Kumar Jain', sellerMobile: '98220 11873', sellerBank: 'SBI', sellerAcct: 'XXXXXXX9032', sellerIfsc: 'SBIN0005678',
  valuation: 2580000, guideline: 2340000, age: 18, residual: 42, builtUp: 1450, land: 1200,
  titleChain: '1998 allotment → 2011 gift deed → seller', geoFromApplicant: 58, geoFromAddress: 34,
};

const TERMS = {
  cardRate: 8.75, bufferRate: 9.25, grade: 'B', score: 740, pfPct: 0.0035, pf: 7000, gst: 1260,
  validityDays: 45, coolingOffDays: 3, kfsNo: 'HL-2026-10-000482-K1', estamp: 'IN-MH-2026-XXXX881',
  umrn: 'HDFC7021000012345678', firstEmi: '05 Nov 2026', lastEmi: '05 Oct 2046',
  registration: { office: 'Sub-Registrar Office, Nagpur (Urban-2)', date: 'Mon, 19 Oct 2026', time: '11:30 AM', exec: 'Priya Kulkarni', execPh: '+91 90110 4XXXX' },
  valuer: { name: 'R. Deshmukh & Associates', id: 'EMP-V-221' },
  utr: 'SBINR52026101900048213', loanAc: 'UJHL0004821', vault: 'VLT-NGP-0482-17',
  loginFee: { base: 5000, gst: 900, total: 5900, payLinkHrs: 24 }, // illustrative; one fee covers all co-applicants
  offerValidDays: 45, ipsValidTill: '21 Nov 2026',
};

/* Scenario overrides for the deal (bigger flat, income-limited) */
const SC_DEAL = {
  coappUplift: { price: 4500000, ask: 3600000, valuation: 4620000, guideline: 4200000 },
  coappSkip: { price: 4500000, ask: 3600000, valuation: 4620000, guideline: 4200000 },
};
const dealBase = (sc) => ({ ...DEAL, ...(SC_DEAL[sc] || {}) });

/* Co-applicant demo: Arjun's wife */
const COAPP_DEMO = {
  name: 'Kavya Arjun Mehta', first: 'Kavya', rel: 'Spouse', occ: 'Salaried', age: 29,
  net: 38000, cibil: 781, mobile: '98765 11220', mobileMasked: '+91 98765 ••220', pan: 'BKCPM5678L',
  dobText: '04 Aug 1997', gender: 'Female', initials: 'KM', aadhaarFull: '6193 2047 7732', aadhaarLast4: '7732',
  employer: 'Orange City Diagnostics Pvt Ltd', address: 'House 14, Gali No 3, Shanti Nagar, Nagpur 440015',
};
const MAX_COAPPS = 2;
const SALARY_SLIPS = ['Jul 2026', 'Aug 2026', 'Sep 2026'];
const FIN_DONE = 'CIBIL 762 · salary ₹65,000 verified · EPF active · 3 slips';

/* Applicant persona → co-applicant policy. need: who is mandatory beyond co-owners. */
const PERSONAS = {
  salaried: { label: 'Salaried', ageLimit: 60, need: null, offered: ['Spouse', 'Parent', 'Adult child', 'Sibling'] },
  prime: { label: 'Salaried · Prime', ageLimit: 60, need: null, offered: ['Spouse', 'Parent', 'Adult child', 'Sibling'] },
  seProf: { label: 'Self-employed professional', ageLimit: 65, need: null, offered: ['Spouse', 'Parent', 'Adult child', 'Sibling'] },
  seBiz: { label: 'Self-employed business', ageLimit: 65, need: null, offered: ['Spouse', 'Parent', 'Adult child', 'Sibling'], note: 'Business partner not offered as a co-applicant (open policy question).' },
  cashSalary: { label: 'Cash salary', ageLimit: 60, need: null, offered: ['Earning household member'], nudgeAlways: true },
  informal: { label: 'Informal income', ageLimit: 60, need: 'spouseOrEarner', offered: ['Spouse', 'Adult earning household member', 'One more family member'] },
  nri: { label: 'NRI', ageLimit: 60, need: 'resident', offered: ['Spouse', 'Parent'] },
};
const EMP_PERSONA = { 'Salaried': 'salaried', 'Self-employed professional': 'seProf', 'Self-employed business': 'seBiz' };
const personaOf = (data) => PERSONAS[EMP_PERSONA[data.emp] || 'salaried'];

/* Occupation → financial (income can count) or not, and the data lane we run for them */
const OCCUPATIONS = [
  { v: 'Salaried', fin: true, lane: 'AA + EPFO', docs: ['Bank statement via Account Aggregator (12 months)', 'EPFO / UAN', 'Last 3 salary slips'] },
  { v: 'Cash salary', fin: true, lane: 'AA + employer letter', docs: ['Bank statement via Account Aggregator (12 months)', 'Employer letter with salary'] },
  { v: 'Professional', fin: true, lane: 'GST + ITR', docs: ['ITR with computation (2 years)', 'GST returns (12 months)', 'Bank statement via Account Aggregator (12 months)', 'Professional registration'] },
  { v: 'Business owner', fin: true, lane: 'GST + ITR', docs: ['ITR with computation (2 years)', 'GST returns (12 months)', 'Bank statement via Account Aggregator (12 months)', 'Business proof (Udyam / GST certificate)'] },
  { v: 'Informal', fin: true, lane: 'AA + field visit', docs: ['Bank statement via Account Aggregator (12 months)', 'Income assessment at a field visit'] },
  { v: 'Working abroad', fin: true, lane: 'NRE/NRO via AA', docs: ['NRE / NRO statement via Account Aggregator', 'Passport and visa', 'Overseas salary slips (3 months)'] },
  { v: 'Pensioner', fin: true, lane: 'AA pension credits', docs: ['Pension credits via Account Aggregator', 'Pension payment order (PPO)'] },
  { v: 'Homemaker', fin: false, docs: [] }, { v: 'Student', fin: false, docs: [] }, { v: 'Retired, no pension', fin: false, docs: [] },
];
/* Every co-applicant gives these; financial ones add their occupation's documents (only when their income counts) */
const COAPP_BASE_DOCS = ['Mobile OTP consent', 'PAN', 'Aadhaar via DigiLocker', 'Live selfie', 'Credit bureau consent'];
const coappDocs = (c) => [...COAPP_BASE_DOCS, ...(c.financial && c.countIncome ? occOf(c.occ).docs : [])];
const occOf = (v) => OCCUPATIONS.find((o) => o.v === v) || OCCUPATIONS[0];

/* Non-financial co-applicant: bureau hard rules only */
const COAPP_NFB = [
  ['COAPP-NFB-01', 'PAN valid & operative'], ['COAPP-NFB-02', 'PAN–Aadhaar name & DOB match'],
  ['COAPP-NFB-03', 'Liveness & face match ≥ 80'], ['COAPP-NFB-04', "Face is not the applicant's"],
  ['COAPP-NFB-05', 'Sanctions / PEP / wilful defaulter: no hit'], ['COAPP-NFB-06', 'No current overdue'],
  ['COAPP-NFB-07', 'No write-off or settlement in 36 months'], ['COAPP-NFB-08', 'No 90+ DPD in 24 months'],
  ['COAPP-NFB-09', 'Fraud score below threshold'],
];

/* Mandatory co-applicant: returns a one-line reason, or null */
const activeCoapps = (data) => (data.coapps || []).filter((c) => !['failed', 'removed', 'deleted'].includes(c.status));
/* Removed by the applicant but kept on file (documents, checks) so they can be added back in one tap; latest first */
const removedCoapps = (data) => (data.coapps || []).filter((c) => c.status === 'removed').sort((a, b) => (b.removedAt || 0) - (a.removedAt || 0));
/* Adding someone new deletes the removed ones for good */
const purgeRemoved = (coapps) => (coapps || []).map((c) => (c.status === 'removed' ? { ...c, status: 'deleted' } : c));
function mandatoryReason(data) {
  const p = personaOf(data);
  if (data.owners && data.owners !== 'Just me') return "You'll own the home jointly, and every co-owner must be a co-applicant.";
  if (p.need === 'spouseOrEarner') return data.married !== false ? 'Informal-income loans need your spouse as a co-applicant.' : 'Informal-income loans need an adult earning household member as a co-applicant.';
  if (p.need === 'resident') return 'NRI loans need one co-applicant who lives in India.';
  return null;
}
/* Age at maturity: applicant, or a younger earning co-applicant, must be within the persona limit */
const tenureOk = (data, yrs) => {
  const lim = personaOf(data).ageLimit;
  return ARJUN.age + yrs <= lim || activeCoapps(data).some((c) => c.financial && c.age && c.age + yrs <= lim);
};
const maxTenureAlone = (data) => Math.min(30, personaOf(data).ageLimit - ARJUN.age);
const TENURE_OPTIONS = [15, 20, 25, 30];

/* Co-applicant income that counts: verified, financial, not excluded */
const coIncomeOf = (data) => (data.coapps || []).filter((c) => c.status === 'done' && c.financial && c.countIncome).reduce((s, c) => s + (c.net || 0), 0);

const SELLER_LENDER = { name: 'SBI Home Loans', foreclosure: 640000, acct: 'SBI loan a/c XXXX7731' };

const SCENARIOS = [
  { id: 'happy', label: 'Happy path — straight-through', desc: 'Every rule passes. Two planned human touches only: valuer visit and registration day.' },
  { id: 'faceGrey', label: 'Face match 68 → assisted re-KYC (K-06)', desc: 'Selfie in poor light lands in the 65–79 grey zone. A ticket opens, an ops executive calls and sends a scoped "Re-initiate KYC" link; retake scores 89.' },
  { id: 'aaDown', label: 'Salary bank not live on AA (F-01)', desc: 'Arjun uploads a 12-month e-statement PDF instead; tamper checks run on metadata, fonts and recomputed balances.' },
  { id: 'repayDiff', label: 'EMI from a different account (F-12 / N-01)', desc: 'Repayment account differs from the AA income account. Same-holder proof via reverse penny drop; mandate tagged NON_SALARY.' },
  { id: 'valLow', label: 'Valuation 88% of price → counter-offer (P-01)', desc: 'Valuer reports ₹22.0L. LTV re-computed on valuation, sanction becomes ₹19.8L and own contribution rises; Arjun accepts in-app.' },
  { id: 'sellerLoan', label: "Seller's house is mortgaged → split payout (P-10 / D-10)", desc: "Seller declares an SBI home loan. Foreclosure letter collected; disbursement pays the seller's lender first, balance to the seller." },
  { id: 'sellerQR', label: 'Seller misses link → valuer QR on site', desc: 'Seller link sits idle past 48 h. Valuer shows a geo-fenced QR at the visit; seller completes KYC on his own phone and originals are sighted.' },
  { id: 'coappUplift', label: 'Bigger flat, income-limited → co-applicant raises the offer', desc: 'Price ₹45L, ask ₹36L. Arjun alone is capped by FOIR at about ₹33L. On the sanction page Arjun taps "Increase loan amount" and adds Kavya on the same phone ("Do it with me"), with Kavya’s salary documents; the re-run lifts the offer to about ₹36L.' },
  { id: 'coappMandatory', label: 'Joint owner → co-applicant mandatory', desc: 'Lead says "Jointly with spouse", so the co-applicant step opens with no skip. Kavya gets an invite link; Arjun locks and pays while Kavya is pending, and the offer updates when Kavya finishes.' },
  { id: 'coappSkip', label: 'Customer skips the co-applicant', desc: 'Price ₹45L, income-limited. Arjun taps "Lock this offer" → touch 1 → No → touch 2 → Skip → locks the lower offer and pays.' },
];

const STAGES = [
  { n: 1, name: 'Lead', start: 'web', human: '' },
  { n: 2, name: 'Applicant KYC', start: 'kyc', human: '' },
  { n: 3, name: 'KYC decision & financial data', start: 'kycDecision', human: '' },
  { n: 4, name: 'Early BRE, offer & co-applicant', start: 'uw', human: '' },
  { n: 5, name: 'Lock offer, login fee & letter', start: 'lock', human: '' },
  { n: 6, name: 'Property & legal', start: 'prop', human: 'Valuer visit' },
  { n: 7, name: 'Final offer & KFS', start: 'final', human: '' },
  { n: 8, name: 'e-Sign & mandate', start: 'sign', human: '' },
  { n: 9, name: 'Disbursement', start: 'dcheck', human: 'Registration day' },
];
const STAGE_COUNT = STAGES.length;

const SCREEN_STAGE = {
  web: 1, lead1: 1, lead2: 1, lead3: 1, eligLoad: 1, elig: 1,
  kyc: 2, kycDecision: 3, fin: 3,
  uw: 4, offer: 4, coapp: 4, coappKyc: 4, rerun: 4,
  lock: 5, ips: 5, prop: 6, propEngine: 6, cleared: 6,
  final: 7, sign: 8, dcheck: 9, reg: 9, done: 9,
};

/* ── maths ── */
const inr = (n) => '₹' + Math.round(n).toLocaleString('en-IN');
const lakh = (n) => { const v = n / 1e5; return '₹' + (Math.abs(v - Math.round(v)) < 0.005 ? Math.round(v) : v.toFixed(1)) + ' lakh'; };
const lakhS = (n) => lakh(n).replace(' lakh', 'L');
const emiPerLakh = (rate, m) => { const r = rate / 1200, f = Math.pow(1 + r, m); return 1e5 * r * f / (f - 1); };
const emiFor = (p, rate, m) => p / 1e5 * emiPerLakh(rate, m);
const ltvCap = (v) => (v <= 3000000 ? 0.9 : v <= 7500000 ? 0.8 : 0.75);
const foirCap = (inc) => (inc <= 30000 ? 45 : inc <= 75000 ? 55 : inc <= 150000 ? 60 : 65);
// APR: rate at which the EMI stream discounts to (principal − upfront charges)
const aprFor = (p, emi, m, fees) => {
  let lo = 0, hi = 30;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; const r = mid / 1200; const pv = emi * (1 - Math.pow(1 + r, -m)) / r; pv > p - fees ? (lo = mid) : (hi = mid); }
  return (lo + hi) / 2;
};

/* Offer from the early BRE: the smaller of what income repays (FOIR) and what the house allows (LTV on price) */
function offerFor(sc, coInc = 0, tenureYrs = DEAL.tenureYrs) {
  const b = dealBase(sc), m = tenureYrs * 12, epl = emiPerLakh(TERMS.cardRate, m);
  const inc = ARJUN.net + coInc, foirPct = foirCap(inc);
  const foirLoan = Math.max(0, inc * foirPct / 100 - ARJUN.existingEmi) / epl * 1e5;
  const ltvLoan = ltvCap(b.price) * b.price;
  const elig = Math.floor(Math.min(foirLoan, ltvLoan) / 10000) * 10000;
  return { elig, foirLoan, ltvLoan, limit: foirLoan < ltvLoan ? 'FOIR' : 'LTV', foirPct, inc, epl, price: b.price };
}
/* Nudge estimate: their income × FOIR limit ÷ EMI per lakh, capped by the house */
function coappEstimate(o, earn) {
  const uplift = earn * o.foirPct / 100 / o.epl * 1e5;
  return Math.floor(Math.min(o.foirLoan + uplift, o.ltvLoan) / 10000) * 10000;
}

/* Final numbers for the selected scenario */
function dealFor(sc, ask = DEAL.ask, tenureYrs = DEAL.tenureYrs, coInc = 0) {
  const b = dealBase(sc);
  const valuation = sc === 'valLow' ? 2200000 : b.valuation;
  const value = Math.min(b.price, valuation);
  const sanctioned = Math.min(ask, ltvCap(value) * value);
  const m = tenureYrs * 12;
  const emi = emiFor(sanctioned, TERMS.cardRate, m);
  const fees = TERMS.pf + TERMS.gst;
  const split = sc === 'sellerLoan'
    ? [{ to: SELLER_LENDER.name, ac: SELLER_LENDER.acct, amt: SELLER_LENDER.foreclosure, note: 'Foreclosure as per lender letter' },
       { to: DEAL.seller, ac: `${DEAL.sellerBank} ${DEAL.sellerAcct}`, amt: sanctioned - SELLER_LENDER.foreclosure, note: 'Balance sale consideration' }]
    : [{ to: DEAL.seller, ac: `${DEAL.sellerBank} ${DEAL.sellerAcct}`, amt: sanctioned, note: 'Sale consideration' }];
  return {
    valuation, value, sanctioned, m, emi, fees, apr: aprFor(sanctioned, Math.round(emi), m, fees),
    own: b.price - sanctioned, ltv: sanctioned / b.price * 100, price: b.price, guideline: b.guideline,
    foir: (emi + ARJUN.existingEmi) / (ARJUN.net + coInc) * 100, foirLater: emi / (ARJUN.net + coInc) * 100,
    mandateMax: Math.ceil(emi * 1.5 / 100) * 100, split,
  };
}
