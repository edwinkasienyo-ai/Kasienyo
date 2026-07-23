# rev160 SSD Portal Fix — Browser Verification Checklist

Bundle: **rev160-ssd-portal-fix**  
Assets: `dashboard.js?v=160`, `enterprise-shell.css?v=160`  
See also: [SSD-PORTAL-FIX.md](./SSD-PORTAL-FIX.md)

Hard refresh before testing: **Ctrl+Shift+R** (or Ctrl+F5).

---

## 1. Login & Welcome Header (CRITICAL)

- [ ] Log out completely, then log in as SSD (`952252`)
- [ ] Welcome line shows **real name**, **institution** (e.g. MWENDEGU ENTERPRISE LIMITED), **code**, and **Super System Developer** — NOT `USER-INSTITUTION---`
- [ ] Meta tags show: Institution name, Code, Role (not `-` placeholders)
- [ ] Footer chip reads **rev160-ssd-portal-fix**
- [ ] Scope tag shows **Platform / All Institutions** (not generic Institution)
- [ ] Role tag shows **Super System Developer**
- [ ] If session is invalid, header shows **Re-login required** (not fake placeholders)

---

## 2. Enterprise Dashboard Analytics

Open **Enterprise Control → Enterprise Dashboard** (or sidebar Enterprise Dashboard).

- [ ] KPI tiles visible (Institutions, Users, Learners)
- [ ] **Population** donut: colored Chart.js segments + horizontal legend to the right
- [ ] **Staff** donut: colored segments + legend (cyan/gold/green palette)
- [ ] **Enterprise Matrix** donut: colored segments + legend
- [ ] **Misconduct** panel: 17-cell grade grid with gender meters (♂/♀)
- [ ] **Performance** panel:
  - [ ] Academic year dropdown works
  - [ ] **Mean score trend** line chart with Term 1 / Term 2 / Term 3 (or demo labels)
  - [ ] **By learning area** bar chart with multiple colored bars
  - [ ] Performance donut with legend

---

## 3. Institution Dashboard Analytics

Open **Institution Dashboard**.

- [ ] Same donut panels render with colors + legends
- [ ] Matrix shows attendance grid (not empty shell)
- [ ] Performance charts render (trend + bar)

---

## 4. Submodule Icon Tabs (< 1 cm, one row)

Check compact horizontal icon tabs (not large pill buttons):

- [ ] **Admission** — icon row at top; only one sub-module content panel visible
- [ ] **Examinations** — compact gold nav row
- [ ] **Security** (Enterprise Security hub)
- [ ] **Registration** hub
- [ ] **Staff** / **Communication** / **Archives** / **Finance** / **HR** / **Control Centre**
- [ ] Tab bar height ≈ **≤ 10 mm**; icons ~14px; single horizontal row with scroll if needed

---

## 5. Module Amendments (yesterday)

- [ ] **Admission**: single sub-module only (no stacked panels)
- [ ] **Misconduct hub**: 4 compact tabs (Register, Incidents, Catalogue, Stats)
- [ ] **Examinations**: institution grade filter available where applicable
- [ ] **Roles** match `public/index.html` portal dropdown labels
- [ ] **Performance**: academic year + grade/stream filters on dashboard

---

## 6. Console / Build

- [ ] No red errors in F12 console on dashboard load
- [ ] `node --check public/dashboard.js` passes (CI/local)

---

## Quick SSD Smoke Test (2 min)

1. Login SSD → header filled  
2. Enterprise Dashboard → colored donuts + term chart + bar chart  
3. Admission → tiny icon tabs in one row  
4. Misconduct module → 4 icon tabs  

If any item fails, note the bundle chip text and hard-refresh again before reporting.
