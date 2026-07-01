import { useState, useMemo } from "react";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";

const C = {
  bg: "#f5f4f0", card: "#ffffff", ink: "#1a1a18", stone: "#f5f4f0",
  slate: "#6b6860", fog: "#a8a49c", forest: "#2c5545", forestSoft: "#e4ede8",
  patina: "#8b7a55", patinaSoft: "#f2ece0", neg: "#9e3a2a", negSoft: "#faf0ed",
  border: "#e3e1db", borderLight: "#eeece7",
};

const fmt = (n) => Math.round(n).toLocaleString("zh-TW");
const wan = (n) => {
  if (n >= 100000000) return `${(n / 100000000).toFixed(1)} 億`;
  if (n >= 10000) return `${(n / 10000).toFixed(0)} 萬`;
  return fmt(n);
};

function calcLoan({ principal, rate, years, grace = 0, method = "annuity", introRate = 0, introMonths = 0 }) {
  const P = principal * 10000, rMain = rate / 100 / 12;
  const N = years * 12, G = Math.min(grace, N);
  if (P <= 0 || N <= 0) return null;
  const hasIntro = introRate > 0 && introMonths > 0;
  const rIntro = hasIntro ? introRate / 100 / 12 : rMain;
  const iEnd = hasIntro ? Math.min(introMonths, N) : 0;
  const rAt = (m) => (hasIntro && m <= iEnd) ? rIntro : rMain;
  let bal = P, tI = 0, tP = 0;
  const sch = [];
  for (let m = 1; m <= G; m++) {
    const r = rAt(m);
    const i = bal * (r || 0); tI += i; tP += i;
    sch.push({ month: m, balance: bal, interest: i, principal: 0, payment: i });
  }
  const rem = N - G;
  if (rem <= 0) return null;
  let mp, introMp = null;
  if (method === "annuity") {
    const r0 = rAt(G + 1);
    mp = r0 === 0 ? bal / rem : bal * r0 * Math.pow(1 + r0, rem) / (Math.pow(1 + r0, rem) - 1);
    if (hasIntro && G < iEnd) introMp = mp;
    for (let m = G + 1; m <= N; m++) {
      if (hasIntro && m === iEnd + 1 && m > G + 1) {
        const remN = N - m + 1;
        mp = rMain === 0 ? bal / remN : bal * rMain * Math.pow(1 + rMain, remN) / (Math.pow(1 + rMain, remN) - 1);
      }
      const r = rAt(m);
      const i = bal * (r || 0), pp = mp - i;
      bal = Math.max(0, bal - pp); tI += i; tP += mp;
      sch.push({ month: m, balance: bal, interest: i, principal: pp, payment: mp });
    }
  } else {
    const mPrin = bal / rem;
    mp = mPrin + bal * (rAt(G + 1) || 0);
    for (let m = G + 1; m <= N; m++) {
      const r = rAt(m);
      const i = bal * (r || 0); bal = Math.max(0, bal - mPrin);
      const pay = mPrin + i; tI += i; tP += pay;
      sch.push({ month: m, balance: bal, interest: i, principal: mPrin, payment: pay });
    }
  }
  return { monthlyPayment: Math.round(mp),
    introPayment: introMp && Math.round(introMp) !== Math.round(mp) ? Math.round(introMp) : null,
    gracePayment: G > 0 ? Math.round(P * (rAt(1) || 0)) : null,
    totalInterest: Math.round(tI), totalPayment: Math.round(tP), principal: P, schedule: sch, months: N };
}

function calcExtra({ principal, rate, years, grace = 0, extra }) {
  const base = calcLoan({ principal, rate, years, grace });
  if (!base || !extra || extra <= 0) return base ? { base, boosted: null } : null;
  const P = principal * 10000, r = rate / 100 / 12;
  const N = years * 12, G = Math.min(grace, N);
  let bal = P, tI = 0;
  const sch = [];
  for (let m = 1; m <= G; m++) { const i = bal * (r || 0); tI += i; sch.push({ month: m, balance: bal }); }
  const rem = N - G;
  const baseMP = r === 0 ? bal / rem : bal * r * Math.pow(1 + r, rem) / (Math.pow(1 + r, rem) - 1);
  const boostedMP = baseMP + extra * 10000;
  let month = G;
  while (bal > 0.01 && month < N * 2) {
    month++;
    const i = bal * (r || 0); const pp = Math.min(boostedMP - i, bal);
    bal = Math.max(0, bal - pp); tI += i;
    sch.push({ month, balance: bal });
    if (bal <= 0) break;
  }
  return { base, boosted: { monthlyPayment: Math.round(boostedMP), totalInterest: Math.round(tI),
    months: month, schedule: sch,
    interestSaved: Math.round(base.totalInterest - tI), monthsSaved: base.months - month } };
}

function Field({ label, value, onChange, suffix, step = 1, min = 0, max }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <label style={{ display: "block", fontSize: 11, color: C.fog, marginBottom: 3,
        fontWeight: 600, letterSpacing: "0.04em", textTransform: "uppercase" }}>{label}</label>
      <div style={{ display: "flex", alignItems: "center", border: `1px solid ${C.border}`,
        borderRadius: 6, overflow: "hidden", background: C.card }}>
        <input type="number" value={value} onChange={(e) => onChange(Number(e.target.value))}
          step={step} min={min} max={max}
          style={{ flex: 1, padding: "8px 10px", border: "none", fontSize: 15, fontWeight: 500,
            color: C.ink, outline: "none", background: "transparent", fontVariantNumeric: "tabular-nums",
            minWidth: 0 }}
        />
        {suffix && <span style={{ padding: "0 10px 0 0", fontSize: 12, color: C.fog,
          fontWeight: 500, whiteSpace: "nowrap" }}>{suffix}</span>}
      </div>
    </div>
  );
}

function MethodToggle({ value, onChange }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <label style={{ display: "block", fontSize: 11, color: C.fog, marginBottom: 3,
        fontWeight: 600, letterSpacing: "0.04em" }}>還款方式</label>
      <div style={{ display: "flex", border: `1px solid ${C.border}`, borderRadius: 6, overflow: "hidden" }}>
        {[["annuity", "本息均攤"], ["equal", "等額本金"]].map(([k, l]) => (
          <button key={k} onClick={() => onChange(k)} style={{
            flex: 1, padding: "7px 0", fontSize: 12, fontWeight: 600, border: "none", cursor: "pointer",
            background: value === k ? C.ink : C.card, color: value === k ? "#fff" : C.slate,
            transition: "all 0.12s" }}>{l}</button>
        ))}
      </div>
    </div>
  );
}

function Num({ value, prefix = "NT$", size = 26, color = C.ink }) {
  return (
    <div style={{ fontVariantNumeric: "tabular-nums" }}>
      <span style={{ fontSize: size * 0.48, color: C.fog, fontWeight: 500, marginRight: 3 }}>{prefix}</span>
      <span style={{ fontSize: size, fontWeight: 600, color, letterSpacing: "-0.02em" }}>{fmt(value)}</span>
    </div>
  );
}

function PlanPanel({ plan, setPlan, accent, label, result }) {
  const u = (k) => (v) => setPlan((p) => ({ ...p, [k]: v }));
  return (
    <div style={{ flex: 1, minWidth: 240 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
        <div style={{ width: 8, height: 8, borderRadius: "50%", background: accent }} />
        <span style={{ fontSize: 13, fontWeight: 600, color: C.ink }}>{label}</span>
      </div>
      <Field label="貸款金額" value={plan.principal} onChange={u("principal")} suffix="萬元" step={10} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <Field label="前期利率" value={plan.introRate} onChange={u("introRate")} suffix="%" step={0.1} min={0} max={20} />
        <Field label="前期" value={plan.introMonths} onChange={u("introMonths")} suffix="月" min={0} max={60} />
      </div>
      <Field label="年利率" value={plan.rate} onChange={u("rate")} suffix="%" step={0.1} min={0} max={20} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <Field label="年期" value={plan.years} onChange={u("years")} suffix="年" min={1} max={40} />
        <Field label="寬限期" value={plan.grace} onChange={u("grace")} suffix="月" min={0} max={60} />
      </div>
      <MethodToggle value={plan.method} onChange={u("method")} />
      {result && (
        <div style={{ padding: 16, borderRadius: 8, background: C.stone, marginTop: 4 }}>
          {result.introPayment ? (
            <>
              <div style={{ fontSize: 11, color: C.fog, fontWeight: 600, marginBottom: 6 }}>前期月付</div>
              <Num value={result.introPayment} size={28} />
              <div style={{ fontSize: 11, color: C.fog, fontWeight: 600, marginTop: 10, marginBottom: 6 }}>前期後月付</div>
              <Num value={result.monthlyPayment} size={28} />
            </>
          ) : (
            <>
              <div style={{ fontSize: 11, color: C.fog, fontWeight: 600, marginBottom: 6 }}>
                {result.gracePayment ? "寬限期後月付" : "每月還款"}</div>
              <Num value={result.monthlyPayment} size={28} />
            </>
          )}
          {result.gracePayment && (
            <div style={{ fontSize: 12, color: C.fog, marginTop: 4 }}>寬限期間　NT$ {fmt(result.gracePayment)}/月</div>
          )}
          <div style={{ display: "flex", gap: 20, marginTop: 14 }}>
            <div><div style={{ fontSize: 11, color: C.fog }}>總利息</div>
              <div style={{ fontSize: 15, fontWeight: 600, color: C.neg, fontVariantNumeric: "tabular-nums" }}>
                {wan(result.totalInterest)}</div></div>
            <div><div style={{ fontSize: 11, color: C.fog }}>總還款</div>
              <div style={{ fontSize: 15, fontWeight: 600, color: C.ink, fontVariantNumeric: "tabular-nums" }}>
                {wan(result.totalPayment)}</div></div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Tab: 方案比較 ─── */
function CompareTab() {
  const [a, setA] = useState({ principal: 500, rate: 2.2, years: 30, grace: 0, method: "annuity", introRate: 0, introMonths: 0 });
  const [b, setB] = useState({ principal: 500, rate: 2.2, years: 20, grace: 0, method: "annuity", introRate: 0, introMonths: 0 });
  const rA = useMemo(() => calcLoan(a), [a]);
  const rB = useMemo(() => calcLoan(b), [b]);
  const diff = rA && rB ? { m: rA.monthlyPayment - rB.monthlyPayment, i: rA.totalInterest - rB.totalInterest } : null;
  const chart = useMemo(() => {
    if (!rA && !rB) return [];
    const mx = Math.max(rA?.schedule.length || 0, rB?.schedule.length || 0);
    const d = [{ y: 0, a: rA?.principal || 0, b: rB?.principal || 0 }];
    for (let yr = 1; yr <= Math.ceil(mx / 12); yr++) {
      const idx = yr * 12 - 1;
      d.push({ y: yr, a: rA?.schedule[idx]?.balance ?? null, b: rB?.schedule[idx]?.balance ?? null });
    }
    return d;
  }, [rA, rB]);

  return (
    <div>
      <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
        <PlanPanel plan={a} setPlan={setA} accent={C.forest} label="方案 A" result={rA} />
        <PlanPanel plan={b} setPlan={setB} accent={C.patina} label="方案 B" result={rB} />
      </div>
      {diff && (
        <div style={{ marginTop: 20, padding: "16px 20px", borderRadius: 8, background: C.ink, color: "#fff",
          display: "flex", gap: 32, flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: 11, color: "rgba(255,255,255,0.45)", fontWeight: 600 }}>月付差額</div>
            <div style={{ fontSize: 22, fontWeight: 600, fontVariantNumeric: "tabular-nums", color: "#a8dcc8", marginTop: 2 }}>
              {diff.m > 0 ? "+" : diff.m < 0 ? "−" : "±"} NT$ {fmt(Math.abs(diff.m))}</div>
            <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", marginTop: 1 }}>A {diff.m > 0 ? "較高" : "較低"}</div>
          </div>
          <div>
            <div style={{ fontSize: 11, color: "rgba(255,255,255,0.45)", fontWeight: 600 }}>總利息差額</div>
            <div style={{ fontSize: 22, fontWeight: 600, fontVariantNumeric: "tabular-nums", color: "#e8c88a", marginTop: 2 }}>
              {diff.i > 0 ? "+" : diff.i < 0 ? "−" : "±"} NT$ {fmt(Math.abs(diff.i))}</div>
            <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", marginTop: 1 }}>A {diff.i > 0 ? "較高" : "較低"}</div>
          </div>
          {diff.m !== 0 && diff.i !== 0 && Math.sign(diff.m) !== Math.sign(diff.i) && (
            <div style={{ fontSize: 12, color: "rgba(255,255,255,0.6)", alignSelf: "center", maxWidth: 260, lineHeight: 1.6 }}>
              月付低的方案總利息反而高，差額相當於 {Math.round(Math.abs(diff.i / diff.m))} 個月的月付差。
            </div>
          )}
        </div>
      )}
      {chart.length > 1 && (
        <div style={{ marginTop: 20 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: C.slate, marginBottom: 10 }}>貸款餘額</div>
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={chart} margin={{ top: 5, right: 10, bottom: 5, left: 0 }}>
              <defs>
                <linearGradient id="gA" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={C.forest} stopOpacity={0.12} />
                  <stop offset="100%" stopColor={C.forest} stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gB" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={C.patina} stopOpacity={0.12} />
                  <stop offset="100%" stopColor={C.patina} stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="y" tick={{ fontSize: 10, fill: C.fog }} tickFormatter={(y) => `${y}年`}
                axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 10, fill: C.fog }} axisLine={false} tickLine={false} width={44}
                tickFormatter={(v) => v >= 10000 ? `${(v / 10000).toFixed(0)}萬` : v} />
              <Tooltip formatter={(v) => v != null ? `NT$ ${fmt(v)}` : "—"} labelFormatter={(y) => `第 ${y} 年`}
                contentStyle={{ fontSize: 12, borderRadius: 6, border: `1px solid ${C.border}`, boxShadow: "none" }} />
              {rA && <Area type="monotone" dataKey="a" name="A" stroke={C.forest} strokeWidth={2} fill="url(#gA)" dot={false} />}
              {rB && <Area type="monotone" dataKey="b" name="B" stroke={C.patina} strokeWidth={2} fill="url(#gB)" dot={false} />}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

/* ─── Tab: 提前還款 ─── */
function ExtraTab() {
  const [p, setP] = useState({ principal: 500, rate: 2.2, years: 30, grace: 0, extra: 0.5 });
  const u = (k) => (v) => setP((s) => ({ ...s, [k]: v }));
  const result = useMemo(() => calcExtra(p), [p]);
  const chart = useMemo(() => {
    if (!result?.base) return [];
    const bSch = result.base.schedule, eSch = result.boosted?.schedule;
    const mx = bSch.length;
    const d = [{ y: 0, normal: result.base.principal, boosted: result.base.principal }];
    for (let yr = 1; yr <= Math.ceil(mx / 12); yr++) {
      const idx = yr * 12 - 1;
      d.push({ y: yr, normal: bSch[idx]?.balance ?? null,
        boosted: eSch ? (eSch.find(s => s.month === yr * 12)?.balance ?? 0) : null });
    }
    return d;
  }, [result]);

  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10 }}>
        <Field label="貸款金額" value={p.principal} onChange={u("principal")} suffix="萬元" step={10} />
        <Field label="年利率" value={p.rate} onChange={u("rate")} suffix="%" step={0.1} min={0} />
        <Field label="年期" value={p.years} onChange={u("years")} suffix="年" min={1} max={40} />
        <Field label="每月多還" value={p.extra} onChange={u("extra")} suffix="萬元" step={0.1} min={0} />
      </div>
      {result?.base && (
        <div style={{ marginTop: 16 }}>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 200, padding: 16, borderRadius: 8, background: C.stone }}>
              <div style={{ fontSize: 11, color: C.fog, fontWeight: 600, marginBottom: 8 }}>原始方案</div>
              <Num value={result.base.monthlyPayment} size={22} />
              <div style={{ fontSize: 12, color: C.slate, marginTop: 6 }}>
                還款 {result.base.months} 期（{(result.base.months / 12).toFixed(0)} 年）</div>
              <div style={{ fontSize: 12, color: C.neg, marginTop: 2 }}>
                總利息 NT$ {fmt(result.base.totalInterest)}</div>
            </div>
            {result.boosted && (
              <div style={{ flex: 1, minWidth: 200, padding: 16, borderRadius: 8,
                background: C.forestSoft, border: `1px solid ${C.forest}22` }}>
                <div style={{ fontSize: 11, color: C.forest, fontWeight: 600, marginBottom: 8 }}>
                  每月多還 {p.extra} 萬後</div>
                <Num value={result.boosted.monthlyPayment} size={22} color={C.forest} />
                <div style={{ fontSize: 12, color: C.forest, marginTop: 6 }}>
                  還款 {result.boosted.months} 期（{(result.boosted.months / 12).toFixed(1)} 年）</div>
                <div style={{ fontSize: 12, color: C.forest, marginTop: 2, fontWeight: 600 }}>
                  省下利息 NT$ {fmt(result.boosted.interestSaved)}</div>
              </div>
            )}
          </div>
          {result.boosted && (
            <div style={{ marginTop: 14, padding: "12px 16px", borderRadius: 6, background: C.patinaSoft,
              fontSize: 13, color: C.patina, lineHeight: 1.7 }}>
              每月多還 NT$ {fmt(p.extra * 10000)}，可以提早 {Math.floor(result.boosted.monthsSaved / 12)} 年
              {result.boosted.monthsSaved % 12 > 0 ? ` ${result.boosted.monthsSaved % 12} 個月` : ""}還清，
              總利息從 {wan(result.base.totalInterest)} 降到 {wan(result.boosted.totalInterest)}。
            </div>
          )}
          {chart.length > 1 && (
            <div style={{ marginTop: 16 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: C.slate, marginBottom: 10 }}>餘額變化對比</div>
              <ResponsiveContainer width="100%" height={200}>
                <AreaChart data={chart} margin={{ top: 5, right: 10, bottom: 5, left: 0 }}>
                  <defs>
                    <linearGradient id="gN" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={C.fog} stopOpacity={0.12} /><stop offset="100%" stopColor={C.fog} stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="gE" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={C.forest} stopOpacity={0.15} /><stop offset="100%" stopColor={C.forest} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="y" tick={{ fontSize: 10, fill: C.fog }} tickFormatter={(y) => `${y}年`} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: C.fog }} axisLine={false} tickLine={false} width={44}
                    tickFormatter={(v) => v >= 10000 ? `${(v / 10000).toFixed(0)}萬` : v} />
                  <Tooltip formatter={(v) => v != null ? `NT$ ${fmt(v)}` : "—"} labelFormatter={(y) => `第 ${y} 年`}
                    contentStyle={{ fontSize: 12, borderRadius: 6, border: `1px solid ${C.border}`, boxShadow: "none" }} />
                  <Area type="monotone" dataKey="normal" name="原始" stroke={C.fog} strokeWidth={1.5} fill="url(#gN)" dot={false} strokeDasharray="4 3" />
                  <Area type="monotone" dataKey="boosted" name="加速還款" stroke={C.forest} strokeWidth={2} fill="url(#gE)" dot={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ─── Tab: 負擔能力 ─── */
function AffordTab() {
  const [income, setIncome] = useState(6);
  const [debt, setDebt] = useState(0);
  const [rate, setRate] = useState(2.2);
  const [years, setYears] = useState(30);
  const result = useMemo(() => {
    const monthly = income * 10000;
    const ratios = [0.3, 0.35, 0.4];
    const r = rate / 100 / 12;
    const n = years * 12;
    return ratios.map((ratio) => {
      const available = monthly * ratio - debt * 10000;
      if (available <= 0) return { ratio, maxPrincipal: 0, monthly: 0 };
      const maxP = r === 0 ? available * n : available * (Math.pow(1 + r, n) - 1) / (r * Math.pow(1 + r, n));
      return { ratio, maxPrincipal: Math.round(maxP), monthly: Math.round(available) };
    });
  }, [income, debt, rate, years]);

  const labels = ["保守", "適中", "積極"];
  const colors = [C.forest, C.patina, C.neg];

  return (
    <div>
      <p style={{ fontSize: 13, color: C.slate, lineHeight: 1.7, marginTop: 0, marginBottom: 16 }}>
        從你的月收入反推安全借款上限。以月收入的 30%（保守）、35%（適中）、40%（積極）作為月付上限。
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10 }}>
        <Field label="月收入" value={income} onChange={setIncome} suffix="萬元" step={0.5} min={0} />
        <Field label="現有月付負債" value={debt} onChange={setDebt} suffix="萬元" step={0.1} min={0} />
        <Field label="預期利率" value={rate} onChange={setRate} suffix="%" step={0.1} min={0} />
        <Field label="貸款年期" value={years} onChange={setYears} suffix="年" min={1} max={40} />
      </div>
      <div style={{ marginTop: 16, display: "flex", gap: 12, flexWrap: "wrap" }}>
        {result.map((r, i) => (
          <div key={i} style={{ flex: 1, minWidth: 180, padding: 16, borderRadius: 8,
            background: i === 0 ? C.forestSoft : i === 1 ? C.patinaSoft : C.negSoft,
            border: `1px solid ${colors[i]}15` }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10 }}>
              <div style={{ width: 6, height: 6, borderRadius: "50%", background: colors[i] }} />
              <span style={{ fontSize: 12, fontWeight: 600, color: colors[i] }}>
                {labels[i]}（月收 {Math.round(r.ratio * 100)}%）</span>
            </div>
            <div style={{ fontSize: 11, color: C.fog, marginBottom: 2 }}>可借額度</div>
            <div style={{ fontSize: 22, fontWeight: 600, color: C.ink, fontVariantNumeric: "tabular-nums" }}>
              {wan(r.maxPrincipal)}</div>
            <div style={{ fontSize: 12, color: C.slate, marginTop: 6, fontVariantNumeric: "tabular-nums" }}>
              月付上限 NT$ {fmt(r.monthly)}</div>
          </div>
        ))}
      </div>
      {result[0].maxPrincipal > 0 && (
        <div style={{ marginTop: 14, padding: "12px 16px", borderRadius: 6,
          border: `1px solid ${C.border}`, fontSize: 13, color: C.slate, lineHeight: 1.7 }}>
          以月收入 {income} 萬、利率 {rate}%、{years} 年期計算。
          保守型建議借款不超過 {wan(result[0].maxPrincipal)}，月付 NT$ {fmt(result[0].monthly)}，
          仍保留 70% 收入用於生活開支和儲蓄。
        </div>
      )}
    </div>
  );
}

/* ─── Tab: 升息測試 ─── */
function StressTab() {
  const [principal, setPrincipal] = useState(500);
  const [rate, setRate] = useState(2.2);
  const [years, setYears] = useState(30);
  const scenarios = [0, 0.5, 1, 1.5, 2];
  const results = useMemo(() => {
    return scenarios.map((bump) => {
      const r = calcLoan({ principal, rate: rate + bump, years });
      return r ? { bump, rate: rate + bump, mp: r.monthlyPayment, ti: r.totalInterest } : null;
    }).filter(Boolean);
  }, [principal, rate, years]);

  const base = results[0];
  const barColors = ["#2c5545", "#5a8a6a", "#c4975a", "#c47040", "#9e3a2a"];

  return (
    <div>
      <p style={{ fontSize: 13, color: C.slate, lineHeight: 1.7, marginTop: 0, marginBottom: 16 }}>
        模擬利率上升對月付金額的影響。台灣正處於利率上升週期，提前了解壓力區間有助於抓安全邊際。
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10 }}>
        <Field label="貸款金額" value={principal} onChange={setPrincipal} suffix="萬元" step={10} />
        <Field label="目前利率" value={rate} onChange={setRate} suffix="%" step={0.1} min={0} />
        <Field label="年期" value={years} onChange={setYears} suffix="年" min={1} max={40} />
      </div>
      {results.length > 0 && base && (
        <div style={{ marginTop: 16 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
            {results.map((r, i) => {
              const diff = r.mp - base.mp;
              const maxMP = results[results.length - 1]?.mp || r.mp;
              const pct = base.mp > 0 ? (r.mp / maxMP) * 100 : 0;
              return (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0",
                  borderBottom: i < results.length - 1 ? `1px solid ${C.borderLight}` : "none" }}>
                  <div style={{ width: 70, fontSize: 13, fontWeight: 600, color: barColors[i],
                    fontVariantNumeric: "tabular-nums", textAlign: "right" }}>
                    {r.rate.toFixed(1)}%</div>
                  <div style={{ flex: 1, position: "relative", height: 28, background: C.borderLight,
                    borderRadius: 4, overflow: "hidden" }}>
                    <div style={{ position: "absolute", left: 0, top: 0, bottom: 0,
                      width: `${Math.max(pct, 20)}%`, background: barColors[i], borderRadius: 4,
                      opacity: 0.15 + i * 0.12, transition: "width 0.3s" }} />
                    <div style={{ position: "absolute", left: 10, top: 0, bottom: 0,
                      display: "flex", alignItems: "center", fontSize: 13, fontWeight: 600,
                      color: C.ink, fontVariantNumeric: "tabular-nums" }}>
                      NT$ {fmt(r.mp)}
                    </div>
                  </div>
                  <div style={{ width: 90, fontSize: 12, color: i === 0 ? C.fog : C.neg,
                    fontVariantNumeric: "tabular-nums", textAlign: "right", fontWeight: i > 0 ? 600 : 400 }}>
                    {i === 0 ? "目前" : `+${fmt(diff)}/月`}
                  </div>
                </div>
              );
            })}
          </div>
          <div style={{ marginTop: 14, padding: "12px 16px", borderRadius: 6,
            background: results.length > 3 ? C.negSoft : C.stone,
            fontSize: 13, color: C.slate, lineHeight: 1.7 }}>
            {(() => {
              const worst = results[results.length - 1];
              const diff = worst.mp - base.mp;
              const tiDiff = worst.ti - base.ti;
              return <>
                若利率從 {base.rate.toFixed(1)}% 升至 {worst.rate.toFixed(1)}%，
                月付增加 NT$ {fmt(diff)}（增幅 {((diff / base.mp) * 100).toFixed(0)}%）。
                整個貸款期間的總利息差距達 NT$ {fmt(tiDiff)}。
              </>;
            })()}
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Main ─── */
const TABS = [
  { key: "compare", label: "方案比較" },
  { key: "extra", label: "提前還款" },
  { key: "afford", label: "負擔能力" },
  { key: "stress", label: "升息測試" },
];

export default function LoanTool() {
  const embed = new URLSearchParams(window.location.search).get("tab");
  const [tab, setTab] = useState(embed || "compare");
  return (
    <div style={{ minHeight: embed ? "auto" : "100vh", background: C.bg,
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' }}>
      <div style={{ maxWidth: 720, margin: "0 auto", padding: embed ? "16px" : "0 16px" }}>
        {!embed && <>
          <div style={{ paddingTop: 36, paddingBottom: 4 }}>
            <h1 style={{ fontSize: 20, fontWeight: 700, color: C.ink, margin: 0,
              letterSpacing: "-0.01em" }}>貸款試算</h1>
          </div>
          <div style={{ display: "flex", gap: 0, borderBottom: `1px solid ${C.border}`, marginBottom: 24 }}>
            {TABS.map((t) => (
              <button key={t.key} onClick={() => setTab(t.key)} style={{
                padding: "12px 16px 10px", fontSize: 13, fontWeight: tab === t.key ? 600 : 400,
                color: tab === t.key ? C.ink : C.fog, background: "none", border: "none",
                borderBottom: tab === t.key ? `2px solid ${C.forest}` : "2px solid transparent",
                cursor: "pointer", transition: "all 0.12s", marginBottom: -1 }}>{t.label}</button>
            ))}
          </div>
        </>}
        <div style={{ paddingBottom: embed ? 16 : 64 }}>
          {tab === "compare" && <CompareTab />}
          {tab === "extra" && <ExtraTab />}
          {tab === "afford" && <AffordTab />}
          {tab === "stress" && <StressTab />}
        </div>
        {!embed && (
          <div style={{ padding: "16px 0 40px", borderTop: `1px solid ${C.border}` }}>
            <div style={{ fontSize: 11, color: C.fog, fontWeight: 600, letterSpacing: "0.04em", marginBottom: 8 }}>
              SEO 內容區（示意）</div>
            <div style={{ fontSize: 12, color: C.fog, lineHeight: 1.8 }}>
              這裡根據使用者操作過的 tab 和輸入的數字範圍，動態產生對應的延伸內容。
              試算完方案比較→帶出年期選擇指南。用過提前還款→帶出提前還款注意事項。
              跑完升息測試→帶出固定利率 vs 浮動利率的比較。每組數字生成不同內容，頁面永遠是活的。
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
