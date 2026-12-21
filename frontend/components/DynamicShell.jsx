"use client";
/**
 * DynamicShell.jsx
 * ─────────────────────────────────────────────────────────────────────────────
 * Responsibilities
 *   • Renders a dense, realistic tax / financial form (the "before" state).
 *   • Mounts a live telemetry HUD (Cognitive Load Score, status badge, mode).
 *   • Connects to ws://localhost:4000 via socket.io-client.
 *   • Emits  `friction_alert` → { score, formFields, currentState }
 *   • Listens `ui_morph`     → { code }   renders via DynamicRenderer
 *   • Listens `ui_fallback`  → { error }  shows inline error notice
 */

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import DynamicRenderer from "./DynamicRenderer";
import { useCognitiveLoad } from "../hooks/useCognitiveLoad";
import clsx from "clsx";

const SOCKET_URL = "http://localhost:4000";

// ── Score colour helpers ──────────────────────────────────────────────────────
function scoreColor(s) {
  if (s < 40) return "#22c55e"; // green
  if (s < 70) return "#f59e0b"; // amber
  return "#ef4444";             // red
}
function scoreBg(s) {
  if (s < 40) return "bg-green-500/20 border-green-600 text-green-300";
  if (s < 70) return "bg-amber-500/20 border-amber-600 text-amber-300";
  return "bg-red-500/20 border-red-600 text-red-300";
}

// ── Telemetry HUD ─────────────────────────────────────────────────────────────
function TelemetryHUD({ score, isFrustrated, mode, socketStatus, onSimulate, onReset }) {
  const color = scoreColor(score);
  const badgeCls = scoreBg(score);

  return (
    <div className="hud-panel space-y-4 w-full">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-aura-400 text-lg font-bold tracking-tight">⚡ AuraGen HUD</span>
          <span
            className={clsx(
              "text-xs font-mono px-2 py-0.5 rounded-full border",
              socketStatus === "connected"
                ? "bg-green-500/20 border-green-600 text-green-300"
                : socketStatus === "connecting"
                ? "bg-yellow-500/20 border-yellow-600 text-yellow-300"
                : "bg-gray-700 border-gray-600 text-gray-400"
            )}
          >
            {socketStatus}
          </span>
        </div>
        <span
          className={clsx(
            "text-xs font-semibold px-3 py-1 rounded-full border",
            mode === "morphed"
              ? "bg-aura-700/40 border-aura-500 text-aura-300"
              : "bg-gray-700 border-gray-600 text-gray-400"
          )}
        >
          {mode === "morphed" ? "🧠 AI-Morphed UI" : "📋 Static Form"}
        </span>
      </div>

      {/* Score bar */}
      <div>
        <div className="flex justify-between items-center mb-1.5">
          <span className="form-field-label">Cognitive Load Score</span>
          <span
            className="text-2xl font-black tabular-nums transition-colors"
            style={{ color }}
          >
            {score}
          </span>
        </div>
        <div className="w-full h-3 bg-gray-800 rounded-full overflow-hidden">
          <div
            className="h-full rounded-full score-bar-fill"
            style={{ width: `${score}%`, backgroundColor: color }}
          />
        </div>
        <div className="flex justify-between text-xs text-gray-600 mt-1 font-mono">
          <span>0 — Calm</span>
          <span>70 — Threshold</span>
          <span>100 — 🔥</span>
        </div>
      </div>

      {/* Status badge */}
      <div className="flex items-center gap-3">
        <AnimatePresence mode="wait">
          {isFrustrated ? (
            <motion.div
              key="frustrated"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              className={clsx("flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm font-semibold", badgeCls)}
            >
              <span className="animate-pulse">🚨</span> User Frustrated — Morphing UI…
            </motion.div>
          ) : (
            <motion.div
              key="calm"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg border bg-green-500/10 border-green-800 text-green-400 text-sm font-semibold"
            >
              ✅ Cognitive Load Normal
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap gap-2 pt-1 border-t border-gray-800">
        <button
          onClick={onSimulate}
          className="flex-1 min-w-[160px] py-2 px-3 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold tracking-wide transition active:scale-95 shadow-lg shadow-purple-900/40"
        >
          ⚡ Simulate &amp; Heal UI
        </button>
        <button
          onClick={onReset}
          className="flex-1 min-w-[120px] py-2 px-3 rounded-lg bg-gray-700 hover:bg-gray-600 text-white text-xs font-bold tracking-wide transition active:scale-95"
        >
          ↺ Reset Load
        </button>
      </div>
    </div>
  );
}

// ── Dense Indian ITR-1 (Sahaj) Tax Form (52 fields → 13 steps × 4 boxes) ─────
const INITIAL_FORM = {
  // Filing Information (16 fields → Steps 1–4)
  assessmentYear: "", filingSection: "", pan: "", aadhaarNumber: "",
  firstName: "", middleName: "", lastName: "", dateOfBirth: "",
  mobileNumber: "", emailAddress: "", employerCategory: "", residentialStatus: "",
  flatDoorBlock: "", roadStreetPost: "", cityDistrict: "", pinCode: "",
  // Income — Part B (12 fields → Steps 5–7)
  grossSalary: "", allowancesExempt: "", perquisitesValue: "", profitsInLieuOfSalary: "",
  standardDeduction16: "", entertainmentAllowance: "", professionalTax: "",
  housePropertyType: "", annualRentReceived: "", municipalTaxesPaid: "",
  interestOnHomeLoan: "", otherSourcesIncome: "",
  // Deductions — Chapter VI-A (12 fields → Steps 8–10)
  section80C: "", section80CCC: "", section80CCD1: "", section80CCD1B: "",
  section80CCD2: "", section80D: "", section80DD: "", section80DDB: "",
  section80E: "", section80G: "", section80TTA: "", section80TTB: "",
  // Tax Computation, Taxes Paid & Bank Details (12 fields → Steps 11–13)
  totalTaxableIncome: "", taxOnTotalIncome: "", rebate87A: "", healthEducationCess: "",
  reliefSection89: "", tdsOnSalary: "", tdsOtherThanSalary: "", advanceTaxPaid: "",
  selfAssessmentTax: "", taxPayableOrRefund: "", ifscCode: "", bankAccountNumber: "",
};

const FIELD_META = {
  assessmentYear:        { label: "Assessment Year",           section: "Filing Information", placeholder: "2025-26" },
  filingSection:         { label: "Filing Section",            section: "Filing Information", placeholder: "139(1) On Time / 139(4) Belated" },
  pan:                   { label: "PAN",                       section: "Filing Information", placeholder: "ABCDE1234F" },
  aadhaarNumber:         { label: "Aadhaar Number",            section: "Filing Information", placeholder: "XXXX-XXXX-XXXX" },
  firstName:             { label: "First Name",                section: "Filing Information" },
  middleName:            { label: "Middle Name",               section: "Filing Information" },
  lastName:              { label: "Last Name",                 section: "Filing Information" },
  dateOfBirth:           { label: "Date of Birth",             section: "Filing Information", placeholder: "DD/MM/YYYY" },
  mobileNumber:          { label: "Mobile Number",             section: "Filing Information", placeholder: "+91 98765 43210" },
  emailAddress:          { label: "Email Address",             section: "Filing Information", placeholder: "name@example.in" },
  employerCategory:      { label: "Employer Category",         section: "Filing Information", placeholder: "Private / Govt / PSU" },
  residentialStatus:     { label: "Residential Status",        section: "Filing Information", placeholder: "Resident / RNOR" },
  flatDoorBlock:         { label: "Flat / Door / Block No.",   section: "Filing Information" },
  roadStreetPost:        { label: "Road / Street / Locality",  section: "Filing Information" },
  cityDistrict:          { label: "Town / City / District",    section: "Filing Information" },
  pinCode:               { label: "PIN Code",                  section: "Filing Information", placeholder: "560001" },

  grossSalary:           { label: "1. Gross Salary u/s 17(1)", section: "Income Details (Part B)", type: "number", placeholder: "0.00" },
  allowancesExempt:      { label: "2. Allowances Exempt u/s 10", section: "Income Details (Part B)", type: "number", placeholder: "0.00" },
  perquisitesValue:      { label: "3. Value of Perquisites",   section: "Income Details (Part B)", type: "number", placeholder: "0.00" },
  profitsInLieuOfSalary: { label: "4. Profits in Lieu of Salary", section: "Income Details (Part B)", type: "number", placeholder: "0.00" },
  standardDeduction16:   { label: "5. Standard Deduction 16(ia)", section: "Income Details (Part B)", type: "number", placeholder: "75000" },
  entertainmentAllowance:{ label: "6. Entertainment Allowance",  section: "Income Details (Part B)", type: "number", placeholder: "0.00" },
  professionalTax:       { label: "7. Professional Tax 16(iii)", section: "Income Details (Part B)", type: "number", placeholder: "0.00" },
  housePropertyType:     { label: "8. House Property Type",    section: "Income Details (Part B)", placeholder: "Self-Occupied / Let Out" },
  annualRentReceived:    { label: "9. Annual Rent Received",   section: "Income Details (Part B)", type: "number", placeholder: "0.00" },
  municipalTaxesPaid:    { label: "10. Municipal Taxes Paid",  section: "Income Details (Part B)", type: "number", placeholder: "0.00" },
  interestOnHomeLoan:    { label: "11. Home Loan Interest 24(b)", section: "Income Details (Part B)", type: "number", placeholder: "0.00" },
  otherSourcesIncome:    { label: "12. Income from Other Sources", section: "Income Details (Part B)", type: "number", placeholder: "0.00" },

  section80C:            { label: "80C (PPF / LIC / ELSS)",    section: "Deductions (Chapter VI-A)", type: "number", placeholder: "0.00" },
  section80CCC:          { label: "80CCC (Pension Funds)",     section: "Deductions (Chapter VI-A)", type: "number", placeholder: "0.00" },
  section80CCD1:         { label: "80CCD(1) (NPS Employee)",   section: "Deductions (Chapter VI-A)", type: "number", placeholder: "0.00" },
  section80CCD1B:        { label: "80CCD(1B) (NPS Extra 50k)", section: "Deductions (Chapter VI-A)", type: "number", placeholder: "0.00" },
  section80CCD2:         { label: "80CCD(2) (NPS Employer)",   section: "Deductions (Chapter VI-A)", type: "number", placeholder: "0.00" },
  section80D:            { label: "80D (Health Insurance)",    section: "Deductions (Chapter VI-A)", type: "number", placeholder: "0.00" },
  section80DD:           { label: "80DD (Dependent Disability)", section: "Deductions (Chapter VI-A)", type: "number", placeholder: "0.00" },
  section80DDB:          { label: "80DDB (Medical Treatment)", section: "Deductions (Chapter VI-A)", type: "number", placeholder: "0.00" },
  section80E:            { label: "80E (Education Loan Int.)", section: "Deductions (Chapter VI-A)", type: "number", placeholder: "0.00" },
  section80G:            { label: "80G (Donations)",           section: "Deductions (Chapter VI-A)", type: "number", placeholder: "0.00" },
  section80TTA:          { label: "80TTA (Savings Interest)",  section: "Deductions (Chapter VI-A)", type: "number", placeholder: "0.00" },
  section80TTB:          { label: "80TTB (Senior Citizen Int.)", section: "Deductions (Chapter VI-A)", type: "number", placeholder: "0.00" },

  totalTaxableIncome:    { label: "Total Taxable Income",      section: "Taxes Paid & Bank Details", type: "number", placeholder: "0.00" },
  taxOnTotalIncome:      { label: "Tax on Total Income",       section: "Taxes Paid & Bank Details", type: "number", placeholder: "0.00" },
  rebate87A:             { label: "Rebate u/s 87A",            section: "Taxes Paid & Bank Details", type: "number", placeholder: "0.00" },
  healthEducationCess:   { label: "Health & Edu Cess (4%)",    section: "Taxes Paid & Bank Details", type: "number", placeholder: "0.00" },
  reliefSection89:       { label: "Relief u/s 89",             section: "Taxes Paid & Bank Details", type: "number", placeholder: "0.00" },
  tdsOnSalary:           { label: "TDS on Salary (Form 16)",   section: "Taxes Paid & Bank Details", type: "number", placeholder: "0.00" },
  tdsOtherThanSalary:    { label: "TDS Other than Salary",     section: "Taxes Paid & Bank Details", type: "number", placeholder: "0.00" },
  advanceTaxPaid:        { label: "Advance Tax Paid",          section: "Taxes Paid & Bank Details", type: "number", placeholder: "0.00" },
  selfAssessmentTax:     { label: "Self-Assessment Tax Paid",  section: "Taxes Paid & Bank Details", type: "number", placeholder: "0.00" },
  taxPayableOrRefund:    { label: "Net Tax Payable / Refund",  section: "Taxes Paid & Bank Details", type: "number", placeholder: "0.00" },
  ifscCode:              { label: "Bank IFSC Code",            section: "Taxes Paid & Bank Details", placeholder: "SBIN0001234" },
  bankAccountNumber:     { label: "Bank Account Number",       section: "Taxes Paid & Bank Details", placeholder: "Account No. for Refund" },
};

function FieldGroup({ title, children }) {
  return (
    <fieldset className="border border-gray-200 rounded-lg p-4 space-y-3">
      <legend className="text-xs font-black uppercase tracking-widest text-gray-500 px-2">
        {title}
      </legend>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{children}</div>
    </fieldset>
  );
}

function FormField({ label, name, value, onChange, type = "text", span = 1, placeholder = "" }) {
  return (
    <div className={clsx("flex flex-col", span === 2 && "col-span-2", span === 3 && "col-span-3")}>
      <label className="form-field-label">{label}</label>
      <input
        type={type}
        name={name}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        className="form-field-input"
      />
    </div>
  );
}

function TaxForm({ formData, onChange }) {
  return (
    <div className="space-y-5 text-gray-900">
      {/* Header */}
      <div className="bg-blue-900 text-white rounded-xl p-4 flex items-center justify-between">
        <div>
          <div className="text-xs font-mono uppercase tracking-widest text-blue-300">
            Form ITR-1 (SAHAJ) • AY 2025-26
          </div>
          <div className="text-lg font-black">Indian Income Tax Return</div>
          <div className="text-blue-300 text-xs mt-0.5">
            Income Tax Department — Government of India (Ministry of Finance)
          </div>
        </div>
        <div className="text-right">
          <div className="text-xs text-blue-300">Rule 12 • Sec 139(1)</div>
          <div className="text-xs text-blue-300 mt-1">For Resident Individuals (₹)</div>
        </div>
      </div>

      <FieldGroup title="Filing Information">
        <FormField label="Assessment Year" name="assessmentYear" value={formData.assessmentYear} onChange={onChange} placeholder="2025-26" />
        <FormField label="Filing Section" name="filingSection" value={formData.filingSection} onChange={onChange} placeholder="139(1) On Time / 139(4)" />
        <FormField label="PAN" name="pan" value={formData.pan} onChange={onChange} placeholder="ABCDE1234F" />
        <FormField label="Aadhaar Number" name="aadhaarNumber" value={formData.aadhaarNumber} onChange={onChange} placeholder="XXXX-XXXX-XXXX" />
        <FormField label="First Name" name="firstName" value={formData.firstName} onChange={onChange} />
        <FormField label="Middle Name" name="middleName" value={formData.middleName} onChange={onChange} />
        <FormField label="Last Name" name="lastName" value={formData.lastName} onChange={onChange} />
        <FormField label="Date of Birth" name="dateOfBirth" value={formData.dateOfBirth} onChange={onChange} placeholder="DD/MM/YYYY" />
        <FormField label="Mobile Number" name="mobileNumber" value={formData.mobileNumber} onChange={onChange} placeholder="+91 98765 43210" />
        <FormField label="Email Address" name="emailAddress" value={formData.emailAddress} onChange={onChange} placeholder="name@example.in" />
        <FormField label="Employer Category" name="employerCategory" value={formData.employerCategory} onChange={onChange} placeholder="Private / Govt / PSU" />
        <FormField label="Residential Status" name="residentialStatus" value={formData.residentialStatus} onChange={onChange} placeholder="Resident / RNOR" />
        <FormField label="Flat / Door / Block No." name="flatDoorBlock" value={formData.flatDoorBlock} onChange={onChange} />
        <FormField label="Road / Street / Locality" name="roadStreetPost" value={formData.roadStreetPost} onChange={onChange} />
        <FormField label="Town / City / District" name="cityDistrict" value={formData.cityDistrict} onChange={onChange} />
        <FormField label="PIN Code" name="pinCode" value={formData.pinCode} onChange={onChange} placeholder="560001" />
      </FieldGroup>

      <FieldGroup title="Part B — Gross Total Income (₹)">
        <FormField label="1. Gross Salary u/s 17(1)" name="grossSalary" value={formData.grossSalary} onChange={onChange} type="number" placeholder="0.00" />
        <FormField label="2. Allowances Exempt u/s 10" name="allowancesExempt" value={formData.allowancesExempt} onChange={onChange} type="number" placeholder="0.00" />
        <FormField label="3. Value of Perquisites" name="perquisitesValue" value={formData.perquisitesValue} onChange={onChange} type="number" placeholder="0.00" />
        <FormField label="4. Profits in Lieu of Salary" name="profitsInLieuOfSalary" value={formData.profitsInLieuOfSalary} onChange={onChange} type="number" placeholder="0.00" />
        <FormField label="5. Standard Deduction 16(ia)" name="standardDeduction16" value={formData.standardDeduction16} onChange={onChange} type="number" placeholder="75000" />
        <FormField label="6. Entertainment Allowance" name="entertainmentAllowance" value={formData.entertainmentAllowance} onChange={onChange} type="number" placeholder="0.00" />
        <FormField label="7. Professional Tax 16(iii)" name="professionalTax" value={formData.professionalTax} onChange={onChange} type="number" placeholder="0.00" />
        <FormField label="8. House Property Type" name="housePropertyType" value={formData.housePropertyType} onChange={onChange} placeholder="Self-Occupied / Let Out" />
        <FormField label="9. Annual Rent Received" name="annualRentReceived" value={formData.annualRentReceived} onChange={onChange} type="number" placeholder="0.00" />
        <FormField label="10. Municipal Taxes Paid" name="municipalTaxesPaid" value={formData.municipalTaxesPaid} onChange={onChange} type="number" placeholder="0.00" />
        <FormField label="11. Home Loan Interest 24(b)" name="interestOnHomeLoan" value={formData.interestOnHomeLoan} onChange={onChange} type="number" placeholder="0.00" />
        <FormField label="12. Income from Other Sources" name="otherSourcesIncome" value={formData.otherSourcesIncome} onChange={onChange} type="number" placeholder="0.00" />
      </FieldGroup>

      <FieldGroup title="Part C — Deductions (Chapter VI-A)">
        <FormField label="80C (PPF / LIC / ELSS)" name="section80C" value={formData.section80C} onChange={onChange} type="number" placeholder="0.00" />
        <FormField label="80CCC (Pension Funds)" name="section80CCC" value={formData.section80CCC} onChange={onChange} type="number" placeholder="0.00" />
        <FormField label="80CCD(1) (NPS Employee)" name="section80CCD1" value={formData.section80CCD1} onChange={onChange} type="number" placeholder="0.00" />
        <FormField label="80CCD(1B) (NPS Extra 50k)" name="section80CCD1B" value={formData.section80CCD1B} onChange={onChange} type="number" placeholder="0.00" />
        <FormField label="80CCD(2) (NPS Employer)" name="section80CCD2" value={formData.section80CCD2} onChange={onChange} type="number" placeholder="0.00" />
        <FormField label="80D (Health Insurance)" name="section80D" value={formData.section80D} onChange={onChange} type="number" placeholder="0.00" />
        <FormField label="80DD (Dependent Disability)" name="section80DD" value={formData.section80DD} onChange={onChange} type="number" placeholder="0.00" />
        <FormField label="80DDB (Medical Treatment)" name="section80DDB" value={formData.section80DDB} onChange={onChange} type="number" placeholder="0.00" />
        <FormField label="80E (Education Loan Int.)" name="section80E" value={formData.section80E} onChange={onChange} type="number" placeholder="0.00" />
        <FormField label="80G (Donations)" name="section80G" value={formData.section80G} onChange={onChange} type="number" placeholder="0.00" />
        <FormField label="80TTA (Savings Interest)" name="section80TTA" value={formData.section80TTA} onChange={onChange} type="number" placeholder="0.00" />
        <FormField label="80TTB (Senior Citizen Int.)" name="section80TTB" value={formData.section80TTB} onChange={onChange} type="number" placeholder="0.00" />
      </FieldGroup>

      <FieldGroup title="Part D & E — Tax Computation, Taxes Paid & Bank">
        <FormField label="Total Taxable Income" name="totalTaxableIncome" value={formData.totalTaxableIncome} onChange={onChange} type="number" placeholder="0.00" />
        <FormField label="Tax on Total Income" name="taxOnTotalIncome" value={formData.taxOnTotalIncome} onChange={onChange} type="number" placeholder="0.00" />
        <FormField label="Rebate u/s 87A" name="rebate87A" value={formData.rebate87A} onChange={onChange} type="number" placeholder="0.00" />
        <FormField label="Health & Edu Cess (4%)" name="healthEducationCess" value={formData.healthEducationCess} onChange={onChange} type="number" placeholder="0.00" />
        <FormField label="Relief u/s 89" name="reliefSection89" value={formData.reliefSection89} onChange={onChange} type="number" placeholder="0.00" />
        <FormField label="TDS on Salary (Form 16)" name="tdsOnSalary" value={formData.tdsOnSalary} onChange={onChange} type="number" placeholder="0.00" />
        <FormField label="TDS Other than Salary" name="tdsOtherThanSalary" value={formData.tdsOtherThanSalary} onChange={onChange} type="number" placeholder="0.00" />
        <FormField label="Advance Tax Paid" name="advanceTaxPaid" value={formData.advanceTaxPaid} onChange={onChange} type="number" placeholder="0.00" />
        <FormField label="Self-Assessment Tax Paid" name="selfAssessmentTax" value={formData.selfAssessmentTax} onChange={onChange} type="number" placeholder="0.00" />
        <FormField label="Net Tax Payable / Refund" name="taxPayableOrRefund" value={formData.taxPayableOrRefund} onChange={onChange} type="number" placeholder="0.00" />
        <FormField label="Bank IFSC Code" name="ifscCode" value={formData.ifscCode} onChange={onChange} placeholder="SBIN0001234" />
        <FormField label="Bank Account Number" name="bankAccountNumber" value={formData.bankAccountNumber} onChange={onChange} placeholder="Account No. for Refund" />
      </FieldGroup>

      {/* Sign / Verification bar */}
      <div className="bg-yellow-50 border border-yellow-300 rounded-lg p-3 text-xs text-yellow-900">
        <strong>Verification (Sec 140):</strong> I solemnly declare that to the best of my knowledge
        and belief, the information given in the return is correct and complete and is in accordance
        with the provisions of the <strong>Income-tax Act, 1961</strong>.
      </div>
    </div>
  );
}

// ── Main Shell ────────────────────────────────────────────────────────────────
export default function DynamicShell() {
  const { loadScore, isFrustrated, resetLoad, simulateHighFriction } =
    useCognitiveLoad(70);

  const [formData,     setFormData]     = useState(INITIAL_FORM);
  const [morphedCode,  setMorphedCode]  = useState(null);
  const [fallbackMsg,  setFallbackMsg]  = useState(null);
  const [socketStatus, setSocketStatus] = useState("disconnected");
  const [alertHistory, setAlertHistory] = useState([]);

  const socketRef    = useRef(null);
  const alertSentRef = useRef(false); // debounce: one alert per frustration burst

  // ── Socket connection ──────────────────────────────────────────────────────
  useEffect(() => {
    const socket = io(SOCKET_URL, {
      transports: ["websocket", "polling"],
      reconnectionAttempts: 5,
      timeout: 5000,
    });
    socketRef.current = socket;

    socket.on("connect",    () => setSocketStatus("connected"));
    socket.on("disconnect", () => setSocketStatus("disconnected"));
    socket.on("connect_error", () => setSocketStatus("error"));

    socket.on("ui_morph", ({ code }) => {
      setMorphedCode(code);
      setFallbackMsg(null);
      alertSentRef.current = false;
    });

    socket.on("ui_fallback", ({ error, reason }) => {
      const message = reason ? `${error}: ${reason}` : error || "Server could not generate a new UI.";
      setFallbackMsg(message);
      alertSentRef.current = false;
    });

    return () => { socket.disconnect(); };
  }, []);

  // Convert keys into structured field descriptors expected by backend/server.js
  const formFields = Object.keys(formData).map((name) => {
    const meta = FIELD_META[name] || {};
    return {
      name,
      label:
        meta.label ||
        name
          .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
          .replace(/^./, (c) => c.toUpperCase()),
      type: meta.type || "text",
      section: meta.section || "Filing Information",
      placeholder: meta.placeholder || "",
    };
  });

  // ── Emit friction alert when frustrated ───────────────────────────────────
  useEffect(() => {
    if (isFrustrated && !alertSentRef.current && socketRef.current?.connected) {
      alertSentRef.current = true;
      const payload = {
        score: loadScore,
        formFields,
        currentState: formData,
      };
      socketRef.current.emit("friction_alert", payload);
      setAlertHistory((prev) => [
        { score: loadScore, ts: new Date().toLocaleTimeString() },
        ...prev.slice(0, 4),
      ]);
    }
    if (!isFrustrated) alertSentRef.current = false;
  }, [isFrustrated, loadScore, formData]);

  const handleFormChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleMorphUpdate = (partial) => {
    setFormData((prev) => ({ ...prev, ...partial }));
  };

  const handleReset = () => {
    setMorphedCode(null);
    setFallbackMsg(null);
    resetLoad();
    alertSentRef.current = false;
  };

  const mode = morphedCode ? "morphed" : "static";

  return (
    <div className="min-h-screen bg-gray-950 p-4 md:p-8">
      <div className="max-w-7xl mx-auto space-y-6">

        {/* Page title */}
        <div className="text-center space-y-1">
          <h1 className="text-3xl md:text-4xl font-black bg-gradient-to-r from-aura-300 to-purple-400 bg-clip-text text-transparent">
            AuraGen
          </h1>
          <p className="text-gray-400 text-sm">
            Self-Healing Generative UI via Cognitive Load Detection
          </p>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-6 items-start">

          {/* ── Left: form area ─────────────────────────────────────────── */}
          <div>
            <AnimatePresence mode="wait">
              {morphedCode ? (
                <motion.div
                  key="morphed"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] } }}
                  exit={{ opacity: 0, y: -20, transition: { duration: 0.3 } }}
                  className="bg-white rounded-2xl shadow-2xl p-6"
                >
                  <div className="mb-4 flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-aura-700/20 border border-aura-600 text-aura-300 text-xs font-bold">
                      🧠 AI-Generated Conversational UI
                    </span>
                    <button
                      onClick={handleReset}
                      className="ml-auto text-xs text-gray-500 hover:text-gray-300 transition underline"
                    >
                      ← Back to original form
                    </button>
                  </div>
                  <DynamicRenderer
                    code={morphedCode}
                    formData={formData}
                    formFields={formFields}
                    onUpdate={handleMorphUpdate}
                    onReset={handleReset}
                  />
                </motion.div>
              ) : (
                <motion.div
                  key="static"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0, transition: { duration: 0.4 } }}
                  exit={{ opacity: 0, y: -20, transition: { duration: 0.3 } }}
                  className="bg-white rounded-2xl shadow-2xl p-6"
                >
                  <TaxForm formData={formData} onChange={handleFormChange} />
                </motion.div>
              )}
            </AnimatePresence>

            {/* Server fallback notice */}
            <AnimatePresence>
              {fallbackMsg && (
                <motion.div
                  key="fallback-notice"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="mt-4 rounded-xl bg-red-950/60 border border-red-700 p-4 flex items-start gap-3"
                >
                  <span className="text-xl">⚠️</span>
                  <div>
                    <div className="text-red-300 font-semibold text-sm">
                      Server could not morph the UI
                    </div>
                    <div className="text-red-400 text-xs mt-1 font-mono">{fallbackMsg}</div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* ── Right: HUD sidebar ───────────────────────────────────────── */}
          <div className="space-y-4">
            <TelemetryHUD
              score={loadScore}
              isFrustrated={isFrustrated}
              mode={mode}
              socketStatus={socketStatus}
              onSimulate={simulateHighFriction}
              onReset={handleReset}
            />

            {/* Alert history */}
            {alertHistory.length > 0 && (
              <div className="hud-panel space-y-2">
                <div className="text-xs font-bold uppercase tracking-widest text-gray-500">
                  Friction Alert Log
                </div>
                {alertHistory.map((a, i) => (
                  <div
                    key={i}
                    className="flex justify-between text-xs font-mono text-gray-400"
                  >
                    <span>🚨 Score {a.score}</span>
                    <span>{a.ts}</span>
                  </div>
                ))}
              </div>
            )}

            {/* How-to panel */}
            <div className="hud-panel space-y-3">
              <div className="text-xs font-bold uppercase tracking-widest text-gray-500">
                How to trigger a morph
              </div>
              <ol className="space-y-2 text-xs text-gray-400 list-decimal list-inside">
                <li>
                  Flail your mouse around rapidly to spike the velocity signal.
                </li>
                <li>
                  Hover over a field and stop — hesitation adds load after ~1.2 s.
                </li>
                <li>
                  Click the same spot 3× quickly to trigger a rage-click spike.
                </li>
                <li>
                  Or press <kbd className="bg-purple-700 px-1.5 py-0.5 rounded text-white font-mono">⚡ Simulate &amp; Heal UI</kbd> for instant demo.
                </li>
                <li>
                  When score exceeds <strong className="text-amber-400">70</strong>, AuraGen emits{" "}
                  <code className="text-aura-300">friction_alert</code> to the server.
                </li>
                <li>
                  The server responds with <code className="text-aura-300">ui_morph</code> containing
                  generated JSX that replaces the form in real-time.
                </li>
              </ol>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
