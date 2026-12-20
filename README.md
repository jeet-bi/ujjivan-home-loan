# Ujjivan SFB · Home Loan journey prototype

A clickable, buyer-side home-loan journey for the persona **Arjun Mehta** (salaried, Nagpur, buying a ₹25 lakh resale house with a ₹20 lakh loan), based on the *Home Loan STP Journey — BRE & Rule Book*.

It runs inside an Android phone frame, with a side console showing the scenario, the nine journey stages and every rule as it fires.

## Run it

```bash
node build.mjs        # inlines src/ into index.html
open index.html       # works straight from the file system (needs internet for React/Babel/fonts CDN)
```

Deep links let you start anywhere: `index.html#<screen>&<scenario>`, for example `#offer&coappUplift`, `#final&sellerLoan` or `#prop&sellerQR`.
- Screens: web, lead1, lead2, lead3, eligLoad, elig, kyc, kycDecision, fin, uw, offer, coapp, coappKyc, rerun, lock, ips, prop, propEngine, cleared, final, sign, dcheck, reg, done.
- The console's stage list also jumps, filling in sensible defaults for the earlier stages.

## Journey

| Stage | Screens | What Arjun sees |
|---|---|---|
| 1 · Lead | `web`, `lead1`–`lead3`, `eligLoad`, `elig` | ujjivansfb.in landing page → 3-screen lead form (mobile OTP, work and income, the home, who will own it). Entering the mobile OTP on screen 1 is the consent to be contacted (call, SMS, WhatsApp, email) and to the Terms of Use and Privacy Notice (`L-00`); there are no consent ticks later → eligibility estimate with a down-payment slider. No PAN is asked in the lead. |
| 2 · Applicant KYC | `kyc` | One hub: PAN → Aadhaar via DigiLocker (the intro also lists Aadhaar OTP e-KYC, Aadhaar face authentication and video KYC as other ways; they are shown, not walked) → liveness selfie → consents (bureau and Account Aggregator on separate toggles; nothing fetched yet) → **Submit KYC** |
| 3 · KYC decision & financial data | `kycDecision`, `fin` | A short engine on hard rules only (PAN, Aadhaar match, liveness, sanctions, bureau hard rules, fraud). PASS or MANUAL continues; FAIL ends with a neutral message and no fee. Then AA fetch (statement upload fallback), EPFO and three salary slips, and the four parallel lanes. |
| 4 · Early BRE, sanction & co-applicant | `uw`, `offer`, `coapp`, `coappKyc`, `rerun` | The four-layer engine ends on the **in-principle sanction page** (same design as before: amount, rate, tenure, EMI, "how we decided"), with two buttons: **Lock this offer** (primary, solid) and **Increase loan amount** (secondary, bordered). Mandatory co-applicant check runs first. Lock skips the co-applicant, so it carries the two-touch nudge; Increase leads to the co-applicant step, which triggers the documents their occupation needs. Co-applicants join by invite link or "do it with me" on the same phone; the offer is re-run with their income. |
| 5 · Lock offer, login fee & letter | `lock`, `ips` | Three short steps with a progress bar. **1 · Your loan:** EMI shown large, amount slider and tenure chips (a tenure past the age limit asks for a younger earning co-applicant or caps the tenure). **2 · Login fee:** ₹5,900 incl. GST, what it gets you (offer reserved 45 days, letter straight away, one fee for all co-applicants), non-refundable, breakdown on tap, one tick box. **3 · Pay:** UPI, card or net banking (simulated). A success screen confirms the lock, then the in-principle letter lists co-applicants. |
| 6 · Property & legal | `prop`, `propEngine`, `cleared` | Property papers (OCR), seller invite (link, with the valuer's QR as fallback), valuer visit tracker, legal workstreams → property engine |
| 7 · Final offer & KFS | `final` | Key Facts Statement (EN/HI/MR), read-to-end, accepted by OTP |
| 8 · e-Sign & mandate | `sign` | Aadhaar e-sign of the document pack (registered on NeSL), and an e-NACH mandate |
| 9 · Disbursement | `dcheck`, `reg`, `done` | The 18 pre-disbursement checks, registration day at the sub-registrar, RTGS to the payee(s), welcome details |

## Co-applicants

All of the policy below is data in `src/data.jsx` (`PERSONAS`, `OCCUPATIONS`, `COAPP_NFB`, `mandatoryReason`, `tenureOk`).

- **Mandatory** (the step opens straight away with a one-line reason and no skip) when the home has a co-owner (`owners !== 'Just me'`), when the persona needs one (informal: spouse, else an adult earning household member; NRI: one resident co-applicant), or when the chosen tenure runs past the persona's age limit at maturity (salaried 60). For the age case, a younger earning co-applicant keeps the tenure; otherwise the tenure is capped.
- **Two buttons on the sanction page.** *Lock this offer* is the path that skips the co-applicant: when income (FOIR) limits the offer, touch 1 estimates the uplift as *their income × FOIR limit ÷ EMI per lakh* ("about ₹Y, subject to verification"); touch 2 appears only after "No" and shows the amount and EMI difference left on the table; "Skip" goes to `lock`, with no third nudge. *Increase loan amount* opens a sheet that says honestly whether a co-applicant can help: if the applicant can go higher alone, it offers that first; when income is the limit it shows the estimate and "Add a co-applicant"; when the property value (LTV) is the limit it says a co-applicant won't raise the amount (and Lock skips the nudge for the same reason).
- **Documents triggered.** Every co-applicant gives mobile OTP consent, PAN, Aadhaar, a selfie and bureau consent. When their income counts, their occupation adds its own list (`OCCUPATIONS[].docs`), for example salaried: AA statement, EPFO, 3 salary slips; professional or business: ITR, GST, AA statement and registration proof; working abroad: NRE/NRO statement, passport and visa, overseas slips. The list is shown before they start and becomes an "Income documents" task in their KYC (`COAPP-DOCS`, `COAPP-DOC-0n`).
- **Who can be added** depends on the applicant's persona (salaried, Prime and SE professional: spouse, parent, adult child or sibling; SE business: the same, with business partner left as an open policy question; cash salary: an earning household member; informal: one more family member; NRI: spouse or parent). The occupation sets financial or non-financial, and a financial co-applicant can be marked "don't count their income". The maximum is 2; after that, "Need more? Your RM can add them."
- **Who's on this loan.** The in-principle sanction page and the locked letter (`ips`) show one card: the applicant, each co-applicant (status, income counted) and a dashed **Add a co-applicant** row (up to 2). Tapping a co-applicant opens their details (status, role, income, **effect on your amount**), with **Remove** behind a second confirmation. That confirmation shows the new amount (e.g. ₹36L → ₹33L), who stays on the loan, and that the person can be added back. A co-owner can't be removed while the home is joint. Removing an invited co-applicant cancels the link (`COAPP-REMOVE-Cn`).
- **Add back or someone new.** After a removal, **Add a co-applicant** opens with an *Add back* list. A verified person comes back in one tap, reusing their documents and earlier result: no new collection, no BRE re-run, and the offer or locked amount is restored (`COAPP-RESTORE-Cn`). An invited person gets a new link. Choosing **Someone new** warns that the removed person's details are deleted for good once the new person is added (`COAPP-PURGE-Cn`). Back from the form returns to the choice, with nothing deleted.
- **Check before the re-run.** Before the BRE re-runs with a newly verified co-applicant, the applicant sees *Check who's on this loan* (everyone included, income counted, anyone removed and not included) and chooses **Yes, re-run my offer** or **Make changes first** (`RERUN-CONFIRM`).
- **Checks.** Every co-applicant gives a mobile OTP, PAN, Aadhaar, a selfie (also checked against the applicant's face) and bureau consent. A financial co-applicant adds AA consent and their own data lane. A non-financial one gets bureau hard rules only (`COAPP-NFB-01..09`). A failed co-applicant is removed, and the reasons go to them only. A failed co-owner goes to MANUAL review instead.
- **Re-run guard.** If the re-run comes out lower than an already locked offer, the co-applicant's income is dropped and the locked offer kept.
- **Fee rules.** No offer, no fee. A refer pays only after review gives an offer. A decline or KYC fail never pays. The customer (or RM) can add or remove a co-applicant until sanction, with no second fee.

## Scenarios (console dropdown)

| Scenario | What changes |
|---|---|
| Happy path | Straight-through; the only human touches are the valuer visit and registration day |
| Face match 68 | Selfie lands in the 65–79 grey zone → assisted call → re-KYC link → retake scores 89 |
| Salary bank not on AA | Upload a statement PDF instead; tamper checks run on it |
| EMI from a different account | Reverse penny drop proves the same holder; the mandate is tagged NON_SALARY |
| Valuation 88% of price | Counter-offer at ₹19.8 lakh, accepted in the app |
| Seller's house mortgaged | SBI foreclosure letter; the payout is split, the seller's lender first |
| Seller misses the link | The valuer shows a geo-fenced QR on site; the seller completes verification there |
| Bigger flat, co-applicant raises the offer | Price ₹45L, ask ₹36L. Arjun alone is capped by income (FOIR) at ₹33L. "Increase loan amount" → add Kavya Mehta (wife, salaried, ₹38,000) with "Do it with me", including Kavya's salary documents → re-run lifts the offer to ₹36L |
| Joint owner, co-applicant mandatory | Lead says "Jointly with spouse", so the co-applicant step opens with no skip. Kavya gets an invite link; Arjun locks and pays while Kavya is pending, and the offer re-runs when Kavya finishes (it stays at ₹22.5L, capped by the property value) |
| Customer skips | Price ₹45L. Arjun taps "Lock this offer" → touch 1 → No → touch 2 → Skip → locks ₹33L and pays |

Demo chips on the phone also let you force a KYC-decision fail (stage 2 hub) and a co-applicant bureau fail (co-applicant KYC hub).

## BRE rule book console

`rulebook/index.html` is a companion desktop console. It walks the seven BRE-gated stages and evaluates every rule against the Arjun persona: indicative eligibility, the scorecard, the eligibility engine and the 18-point disbursement check. It is plain HTML and JS, with no build step, and is linked from the journey's side console.

## Source layout

```
src/data.jsx      persona, co-applicant demo and policy, deal, terms, login fee, scenarios, stages, maths (EMI, APR, LTV/FOIR, offer, split payout)
src/kit.jsx       shared UI: icons, logo mark, Android frame, loaders, engine, OTP, task cards, sheets
src/web.jsx       stage 1 — website + lead form + eligibility
src/kyc.jsx       stages 2–3 — KYC hub and sub-flows (reused for co-applicants), KYC decision, financial data
src/sanction.jsx  stages 4–5 — early BRE engine, lock + login fee, in-principle letter
src/coapp.jsx     stage 4 — offer preview, co-applicant nudge, co-applicant step and KYC, offer re-run
src/property.jsx  stage 6 — property hub, seller invite, valuer, property engine, counter-offer
src/close.jsx     stages 7–9 — KFS, e-sign, e-NACH, pre-disbursement, registration, done
src/app.jsx       router, journey state, side console
src/styles.css    theme
```

All figures (rates, fees, amounts, dates, names) live in `src/data.jsx`, so they can be updated in one place when the final rule book arrives. Rebuild after editing.

## Notes

- **Logo:** the official Ujjivan SFB mark lives in `assets/ujjivan-mark.png` (transparent background, cropped). The `UMark` component in `src/kit.jsx` uses it everywhere; on coloured surfaces it sits on a white disc, and in the loader the ring spins around it rather than rotating the logo itself.
- **Colours:** the teal tokens in `:root` (`src/styles.css`) come from the logo's teal `#219D83`, darkened to `#13806A` for buttons so white text stays readable. The orange `#F68E35` is from the logo's leaves.
- This is a prototype. Every number is illustrative, and no real KYC, bureau, AA or payment system is called.
