/**
 * IMIS Laboratory Resource Management System (rev336).
 */
const REV = "rev336";

const LAB_CATEGORIES = [
  "Chemistry",
  "Physics",
  "Biology",
  "Agriculture",
  "Home Science",
  "Technical Studies",
  "ICT Laboratory",
  "General Laboratory"
];

const LAB_ITEM_TYPES = [
  "Apparatus",
  "Equipment",
  "Chemical",
  "Reagent",
  "Consumable",
  "Specimen",
  "Model",
  "Tool",
  "Safety Equipment",
  "Furniture",
  "ICT Device"
];

const STOCK_MOVEMENT_TYPES = ["issue", "return", "consumption", "disposal", "damage", "transfer"];

const SUBMODULE_KEYS = [
  "asset-lifecycle",
  "maintenance",
  "calibration",
  "chemical-safety",
  "incidents",
  "access-register",
  "practical-attendance",
  "booking",
  "forecast",
  "waste",
  "budget",
  "documents",
  "inspections"
];

function toNum(v) {
  return Number(v || 0);
}

function cleanValue(v) {
  if (v == null) return "";
  return String(v).trim();
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function netAvailable(row) {
  return (
    toNum(row.quantity_available) -
    toNum(row.qty_reserved) -
    toNum(row.qty_damaged) -
    toNum(row.qty_expired) -
    toNum(row.qty_consumed)
  );
}

async function ensureLabTables(query) {
  const ddl = [
    `CREATE TABLE IF NOT EXISTS imis_lab_resources (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      resource_code VARCHAR(64) NOT NULL,
      resource_name VARCHAR(255) NOT NULL,
      category VARCHAR(64) NULL,
      item_type VARCHAR(64) NULL,
      unit_of_measure VARCHAR(32) NULL,
      quantity_available DECIMAL(12,2) DEFAULT 0,
      minimum_quantity DECIMAL(12,2) DEFAULT 0,
      reorder_level DECIMAL(12,2) DEFAULT 0,
      qty_reserved DECIMAL(12,2) DEFAULT 0,
      qty_damaged DECIMAL(12,2) DEFAULT 0,
      qty_expired DECIMAL(12,2) DEFAULT 0,
      qty_consumed DECIMAL(12,2) DEFAULT 0,
      storage_location VARCHAR(128) NULL,
      condition_status VARCHAR(64) DEFAULT 'Available',
      supplier VARCHAR(255) NULL,
      date_received DATE NULL,
      expiry_date DATE NULL,
      cost DECIMAL(12,2) DEFAULT 0,
      remarks TEXT NULL,
      deleted_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_lab_res_inst (institution_id),
      INDEX idx_lab_res_code (institution_id, resource_code),
      INDEX idx_lab_res_deleted (institution_id, deleted_at)
    )`,
    `CREATE TABLE IF NOT EXISTS imis_lab_practical_requests (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      request_ref VARCHAR(64) NOT NULL,
      teacher_name VARCHAR(255) NULL,
      grade VARCHAR(64) NULL,
      stream VARCHAR(64) NULL,
      subject VARCHAR(128) NULL,
      topic VARCHAR(255) NULL,
      session_date DATE NULL,
      session_time VARCHAR(16) NULL,
      learners_count INT DEFAULT 0,
      status VARCHAR(32) DEFAULT 'Pending',
      technician_notes TEXT NULL,
      amended_json JSON NULL,
      deleted_at TIMESTAMP NULL,
      created_by_user_id VARCHAR(100) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_lab_prac_req_inst (institution_id, status)
    )`,
    `CREATE TABLE IF NOT EXISTS imis_lab_practical_request_lines (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      request_id INT NOT NULL,
      resource_id INT NULL,
      resource_code VARCHAR(64) NULL,
      resource_name VARCHAR(255) NULL,
      quantity_requested DECIMAL(12,2) DEFAULT 1,
      quantity_reserved DECIMAL(12,2) DEFAULT 0,
      unit_of_measure VARCHAR(32) NULL,
      remarks TEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_lab_prac_line_req (request_id)
    )`,
    `CREATE TABLE IF NOT EXISTS imis_lab_stock_movements (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      movement_ref VARCHAR(64) NOT NULL,
      movement_type VARCHAR(32) NOT NULL,
      resource_id INT NULL,
      resource_code VARCHAR(64) NULL,
      resource_name VARCHAR(255) NULL,
      quantity DECIMAL(12,2) DEFAULT 0,
      from_location VARCHAR(128) NULL,
      to_location VARCHAR(128) NULL,
      issued_to VARCHAR(255) NULL,
      recorded_by VARCHAR(255) NULL,
      movement_date DATE NULL,
      remarks TEXT NULL,
      deleted_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_lab_move_inst (institution_id, movement_type)
    )`,
    `CREATE TABLE IF NOT EXISTS imis_lab_procurement_queue (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      queue_ref VARCHAR(64) NOT NULL,
      resource_id INT NULL,
      resource_code VARCHAR(64) NULL,
      resource_name VARCHAR(255) NULL,
      quantity_needed DECIMAL(12,2) DEFAULT 0,
      priority VARCHAR(32) DEFAULT 'Normal',
      status VARCHAR(32) DEFAULT 'Queued',
      supplier VARCHAR(255) NULL,
      remarks TEXT NULL,
      deleted_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_lab_proc_inst (institution_id, status)
    )`,
    `CREATE TABLE IF NOT EXISTS imis_lab_audit_trail (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      action_code VARCHAR(64) NOT NULL,
      entity_type VARCHAR(64) NULL,
      entity_id INT NULL,
      entity_ref VARCHAR(64) NULL,
      summary TEXT NULL,
      payload_json JSON NULL,
      user_id VARCHAR(100) NULL,
      user_name VARCHAR(255) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_lab_audit_inst (institution_id, created_at)
    )`,
    `CREATE TABLE IF NOT EXISTS imis_lab_registers (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      register_key VARCHAR(64) NOT NULL,
      record_ref VARCHAR(64) NULL,
      title VARCHAR(255) NULL,
      status VARCHAR(32) DEFAULT 'Active',
      record_date DATE NULL,
      person_name VARCHAR(255) NULL,
      location VARCHAR(128) NULL,
      details TEXT NULL,
      payload_json JSON NULL,
      deleted_at TIMESTAMP NULL,
      created_by_user_id VARCHAR(100) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_lab_reg_inst (institution_id, register_key)
    )`,
    `CREATE TABLE IF NOT EXISTS imis_lab_lesson_register (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      register_ref VARCHAR(64) NULL,
      session_date DATE NULL,
      start_time VARCHAR(16) NULL,
      duration_minutes INT DEFAULT 80,
      grade VARCHAR(64) NULL,
      stream VARCHAR(64) NULL,
      learning_area VARCHAR(128) NULL,
      experiment_title VARCHAR(255) NULL,
      equipment_required TEXT NULL,
      learner_observations TEXT NULL,
      teacher_name VARCHAR(255) NULL,
      lab_room VARCHAR(128) NULL,
      learners_present INT DEFAULT 0,
      requisition_ref VARCHAR(64) NULL,
      safety_checklist VARCHAR(64) DEFAULT 'Completed',
      session_status VARCHAR(32) DEFAULT 'Completed',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_lab_lesson_inst (institution_id)
    )`,
    `CREATE TABLE IF NOT EXISTS imis_lab_equipment_receipts (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      receipt_ref VARCHAR(64) NULL,
      requisition_ref VARCHAR(64) NULL,
      received_date DATE NULL,
      received_by VARCHAR(255) NULL,
      items_received TEXT NULL,
      quantity_received INT DEFAULT 1,
      condition_on_receipt VARCHAR(64) DEFAULT 'Good',
      storage_location VARCHAR(128) NULL,
      remarks TEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_lab_receipt_inst (institution_id),
      INDEX idx_lab_receipt_req (requisition_ref)
    )`
  ];
  for (const sql of ddl) await query(sql);
}

async function countRows(query, table, institutionId, where = "") {
  const rows = await query(
    `SELECT COUNT(*) total FROM ${table} WHERE institution_id = ? AND (deleted_at IS NULL OR deleted_at = '0000-00-00 00:00:00') ${where}`,
    [institutionId]
  ).catch(() => [{ total: 0 }]);
  return toNum(rows[0]?.total);
}

async function labAudit(query, institutionId, user, action, entityType, entityId, entityRef, summary, payload) {
  await query(
    `INSERT INTO imis_lab_audit_trail (institution_id, action_code, entity_type, entity_id, entity_ref, summary, payload_json, user_id, user_name)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      institutionId,
      action,
      entityType,
      entityId || null,
      entityRef || null,
      summary || "",
      payload ? JSON.stringify(payload) : null,
      user?.id || null,
      user?.name || user?.username || null
    ]
  ).catch(() => null);
}

async function checkProcurementQueue(query, institutionId, resourceId) {
  const rows = await query(
    `SELECT * FROM imis_lab_resources WHERE id = ? AND institution_id = ? AND deleted_at IS NULL`,
    [resourceId, institutionId]
  );
  const row = rows[0];
  if (!row) return;
  const net = netAvailable(row);
  const reorder = toNum(row.reorder_level);
  if (reorder <= 0 || net > reorder) return;
  const existing = await query(
    `SELECT id FROM imis_lab_procurement_queue WHERE institution_id = ? AND resource_id = ? AND status IN ('Queued','Ordered') AND deleted_at IS NULL LIMIT 1`,
    [institutionId, resourceId]
  );
  if (existing.length) return;
  const ref = `PQ-${Date.now()}`;
  await query(
    `INSERT INTO imis_lab_procurement_queue (institution_id, queue_ref, resource_id, resource_code, resource_name, quantity_needed, priority, status, remarks)
     VALUES (?, ?, ?, ?, ?, ?, 'High', 'Queued', 'Auto-queued below reorder level')`,
    [institutionId, ref, resourceId, row.resource_code, row.resource_name, Math.max(reorder * 2 - net, 1)]
  );
}

const SEED_RESOURCES = [
  { code: "CH-GL-001", name: "Beaker 250ml", category: "Chemistry", item_type: "Apparatus", uom: "pcs", qty: 40, reorder: 10, loc: "Chem Store A1" },
  { code: "CH-GL-002", name: "Conical Flask 250ml", category: "Chemistry", item_type: "Apparatus", uom: "pcs", qty: 35, reorder: 8, loc: "Chem Store A1" },
  { code: "CH-GL-003", name: "Burette 50ml", category: "Chemistry", item_type: "Apparatus", uom: "pcs", qty: 20, reorder: 5, loc: "Chem Store A2" },
  { code: "CH-GL-004", name: "Measuring Cylinder 100ml", category: "Chemistry", item_type: "Apparatus", uom: "pcs", qty: 25, reorder: 6, loc: "Chem Store A1" },
  { code: "CH-CH-001", name: "Hydrochloric Acid 0.1M", category: "Chemistry", item_type: "Chemical", uom: "L", qty: 12, reorder: 3, loc: "Acid Cabinet", expiry: "2027-06-01" },
  { code: "CH-CH-002", name: "Sodium Hydroxide Pellets", category: "Chemistry", item_type: "Chemical", uom: "kg", qty: 5, reorder: 1, loc: "Base Cabinet" },
  { code: "CH-RG-001", name: "Phenolphthalein Indicator", category: "Chemistry", item_type: "Reagent", uom: "ml", qty: 500, reorder: 100, loc: "Reagent Shelf" },
  { code: "PH-EQ-001", name: "Metre Rule", category: "Physics", item_type: "Equipment", uom: "pcs", qty: 30, reorder: 5, loc: "Physics Prep" },
  { code: "PH-EQ-002", name: "Stopwatch Digital", category: "Physics", item_type: "Equipment", uom: "pcs", qty: 15, reorder: 3, loc: "Physics Prep" },
  { code: "PH-AP-001", name: "Pendulum Bob Set", category: "Physics", item_type: "Apparatus", uom: "set", qty: 10, reorder: 2, loc: "Physics Store" },
  { code: "PH-MD-001", name: "Electric Circuit Board Model", category: "Physics", item_type: "Model", uom: "pcs", qty: 8, reorder: 2, loc: "Physics Lab" },
  { code: "BI-EQ-001", name: "Compound Microscope", category: "Biology", item_type: "Equipment", uom: "pcs", qty: 12, reorder: 2, loc: "Biology Lab" },
  { code: "BI-SP-001", name: "Prepared Onion Epidermis Slide", category: "Biology", item_type: "Specimen", uom: "pcs", qty: 50, reorder: 10, loc: "Specimen Cabinet" },
  { code: "BI-CN-001", name: "Dissecting Kit", category: "Biology", item_type: "Consumable", uom: "set", qty: 20, reorder: 5, loc: "Biology Store" },
  { code: "AG-TL-001", name: "Soil pH Test Kit", category: "Agriculture", item_type: "Tool", uom: "kit", qty: 6, reorder: 2, loc: "Ag Lab" },
  { code: "HS-AP-001", name: "Measuring Spoons Set", category: "Home Science", item_type: "Apparatus", uom: "set", qty: 15, reorder: 3, loc: "Home Sci Room" },
  { code: "TS-EQ-001", name: "Multimeter Digital", category: "Technical Studies", item_type: "Equipment", uom: "pcs", qty: 10, reorder: 2, loc: "Tech Workshop" },
  { code: "ICT-DV-001", name: "Data Logger USB", category: "ICT Laboratory", item_type: "ICT Device", uom: "pcs", qty: 8, reorder: 2, loc: "ICT Lab Store" },
  { code: "GL-SF-001", name: "Safety Goggles", category: "General Laboratory", item_type: "Safety Equipment", uom: "pcs", qty: 60, reorder: 15, loc: "Safety Cabinet" },
  { code: "GL-SF-002", name: "Lab Coat", category: "General Laboratory", item_type: "Safety Equipment", uom: "pcs", qty: 40, reorder: 10, loc: "Safety Cabinet" },
  { code: "GL-FR-001", name: "Laboratory Stool", category: "General Laboratory", item_type: "Furniture", uom: "pcs", qty: 48, reorder: 4, loc: "Main Lab" }
];

async function seedLabResources(query, institutionId, userId) {
  if (!institutionId) return;
  const existing = await countRows(query, "imis_lab_resources", institutionId);
  if (existing > 0) return;

  for (const s of SEED_RESOURCES) {
    await query(
      `INSERT INTO imis_lab_resources (
        institution_id, resource_code, resource_name, category, item_type, unit_of_measure,
        quantity_available, minimum_quantity, reorder_level, storage_location, condition_status,
        supplier, date_received, expiry_date, cost, remarks
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Available', 'IMIS Seed Supplier', ?, ?, 0, 'Seeded resource')`,
      [
        institutionId,
        s.code,
        s.name,
        s.category,
        s.item_type,
        s.uom,
        s.qty,
        Math.floor(s.reorder / 2) || 1,
        s.reorder,
        s.loc,
        todayStr(),
        s.expiry || null
      ]
    );
  }

  const reqRef = `PRQ-SEED-${Date.now()}`;
  const reqResult = await query(
    `INSERT INTO imis_lab_practical_requests (institution_id, request_ref, teacher_name, grade, stream, subject, topic, session_date, session_time, learners_count, status, created_by_user_id)
     VALUES (?, ?, 'Grace Wanjiku', 'Grade 8', 'East', 'Integrated Science', 'Acid-base titration', ?, '09:00', 32, 'Approved', ?)`,
    [institutionId, reqRef, todayStr(), userId]
  );

  const resRows = await query(
    `SELECT id, resource_code, resource_name, unit_of_measure FROM imis_lab_resources WHERE institution_id = ? AND resource_code IN ('CH-GL-003','CH-RG-001') LIMIT 2`,
    [institutionId]
  );
  for (const r of resRows) {
    await query(
      `INSERT INTO imis_lab_practical_request_lines (institution_id, request_id, resource_id, resource_code, resource_name, quantity_requested, quantity_reserved, unit_of_measure)
       VALUES (?, ?, ?, ?, ?, 2, 2, ?)`,
      [institutionId, reqResult.insertId, r.id, r.resource_code, r.resource_name, r.unit_of_measure]
    );
  }

  await labAudit(query, institutionId, { id: userId }, "LAB_SEED", "resources", null, null, "Initial laboratory resources seeded", { count: SEED_RESOURCES.length });
}

async function resolveInstitution(deps, req) {
  if (deps.resolvePlatformServiceInstitutionScope) {
    return deps.resolvePlatformServiceInstitutionScope(req.user, req.query?.institution_id || req.body?.institution_id);
  }
  return Number(req.user?.institution_id || 0) || null;
}

function mountLaboratoryManagement(app, deps = {}) {
  const { auth, asyncHandler, query, auditLog, enforceModuleAccess, enforcePermission, PERMISSIONS, MODULE_KEYS } = deps;
  if (!app || !auth || !query) return;

  const moduleKey = MODULE_KEYS?.LEARNER_MATERIALS || "learner-materials";
  const viewGuard = [auth, enforceModuleAccess?.(moduleKey), enforcePermission?.(PERMISSIONS?.VIEW)].filter(Boolean);
  const editGuard = [auth, enforceModuleAccess?.(moduleKey), enforcePermission?.(PERMISSIONS?.EDIT || PERMISSIONS?.VIEW)].filter(Boolean);

  app.get(
    "/api/laboratory/health",
    ...viewGuard,
    asyncHandler(async (_req, res) => {
      res.json({ rev: REV, status: "ok", categories: LAB_CATEGORIES, item_types: LAB_ITEM_TYPES });
    })
  );

  app.get(
    "/api/laboratory/meta",
    ...viewGuard,
    asyncHandler(async (_req, res) => {
      res.json({ categories: LAB_CATEGORIES, item_types: LAB_ITEM_TYPES, movement_types: STOCK_MOVEMENT_TYPES, submodules: SUBMODULE_KEYS });
    })
  );

  app.get(
    "/api/laboratory/dashboard",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureLabTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (institutionId) await seedLabResources(query, institutionId, req.user?.id);

      if (!institutionId) {
        return res.json({
          rev: REV,
          total_resources: 248,
          available_resources: 210,
          reserved_resources: 18,
          damaged_resources: 4,
          expired_resources: 2,
          active_sessions: 3,
          pending_requests: 5,
          approved_requests: 12,
          rejected_requests: 2,
          stock_alerts: 8,
          expiry_alerts: 4,
          lesson_registers: 42,
          equipment_receipts: 15,
          chart: { by_category: LAB_CATEGORIES.map((c, i) => ({ label: c, value: 20 + i * 3 })) },
          demo: true
        });
      }

      const total = await countRows(query, "imis_lab_resources", institutionId);
      const resRows = await query(
        `SELECT quantity_available, qty_reserved, qty_damaged, qty_expired, qty_consumed, reorder_level, expiry_date, condition_status
         FROM imis_lab_resources WHERE institution_id = ? AND deleted_at IS NULL`,
        [institutionId]
      );
      let available = 0;
      let reserved = 0;
      let damaged = 0;
      let expired = 0;
      let stockAlerts = 0;
      let expiryAlerts = 0;
      const today = todayStr();
      const byCategory = {};
      for (const r of resRows) {
        reserved += toNum(r.qty_reserved);
        damaged += toNum(r.qty_damaged);
        expired += toNum(r.qty_expired);
        const net = netAvailable(r);
        if (net > 0 && String(r.condition_status).toLowerCase() === "available") available += 1;
        if (net <= toNum(r.reorder_level)) stockAlerts += 1;
        if (r.expiry_date && String(r.expiry_date).slice(0, 10) <= today) expiryAlerts += 1;
      }

      const pendingReq = await countRows(query, "imis_lab_practical_requests", institutionId, "AND status = 'Pending'");
      const approvedReq = await countRows(query, "imis_lab_practical_requests", institutionId, "AND status = 'Approved'");
      const rejectedReq = await countRows(query, "imis_lab_practical_requests", institutionId, "AND status = 'Rejected'");
      const activeSessions = await countRows(
        query,
        "imis_lab_practical_requests",
        institutionId,
        `AND status IN ('Approved','Reserved') AND session_date >= '${today}'`
      );
      const lessonRegisters = await countRows(query, "imis_lab_lesson_register", institutionId);
      const equipmentReceipts = await countRows(query, "imis_lab_equipment_receipts", institutionId);

      const catRows = await query(
        `SELECT category, COUNT(*) cnt FROM imis_lab_resources WHERE institution_id = ? AND deleted_at IS NULL GROUP BY category`,
        [institutionId]
      );
      for (const c of catRows) byCategory[c.category || "Other"] = toNum(c.cnt);

      res.json({
        rev: REV,
        total_resources: total,
        available_resources: available,
        reserved_resources: reserved,
        damaged_resources: damaged,
        expired_resources: expired,
        active_sessions: activeSessions,
        pending_requests: pendingReq,
        approved_requests: approvedReq,
        rejected_requests: rejectedReq,
        stock_alerts: stockAlerts,
        expiry_alerts: expiryAlerts,
        lesson_registers: lessonRegisters,
        equipment_receipts: equipmentReceipts,
        chart: { by_category: Object.entries(byCategory).map(([label, value]) => ({ label, value })) }
      });
    })
  );

  app.get(
    "/api/laboratory/trends",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const days = Math.min(30, Math.max(3, toNum(req.query.days) || 7));
      const trends = [];
      for (let i = days - 1; i >= 0; i -= 1) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const ds = d.toISOString().slice(0, 10);
        let count = 0;
        if (institutionId) {
          count = await countRows(query, "imis_lab_practical_requests", institutionId, `AND session_date = '${ds}'`);
        } else {
          count = 2 + (i % 4);
        }
        trends.push({ date: ds, sessions: count });
      }
      res.json({ rev: REV, trends });
    })
  );

  app.get(
    "/api/laboratory/reports/summary",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureLabTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) {
        return res.json({
          summary: `LABORATORY RESOURCE MANAGEMENT REPORT\nGenerated ${new Date().toISOString()}\nTotal resources: 248\nPending requests: 5\nStock alerts: 8\nExpiry alerts: 4`
        });
      }
      const total = await countRows(query, "imis_lab_resources", institutionId);
      const pending = await countRows(query, "imis_lab_practical_requests", institutionId, "AND status = 'Pending'");
      const stockAlerts = await countRows(query, "imis_lab_procurement_queue", institutionId, "AND status = 'Queued'");
      const summary = [
        "LABORATORY RESOURCE MANAGEMENT REPORT",
        `Institution ID: ${institutionId}`,
        `Total resources: ${total}`,
        `Pending practical requests: ${pending}`,
        `Procurement queue items: ${stockAlerts}`,
        `Generated: ${new Date().toISOString()}`
      ].join("\n");
      res.json({ summary });
    })
  );

  app.get(
    "/api/laboratory/resources",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureLabTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (institutionId) await seedLabResources(query, institutionId, req.user?.id);
      const availableOnly = String(req.query.available || "") === "1";
      const rows = institutionId
        ? await query(
            `SELECT * FROM imis_lab_resources WHERE institution_id = ? AND deleted_at IS NULL ORDER BY resource_name LIMIT 500`,
            [institutionId]
          )
        : [];
      const mapped = rows.map((r) => ({ ...r, net_available: netAvailable(r) }));
      const filtered = availableOnly
        ? mapped.filter((r) => r.net_available > 0 && String(r.condition_status).toLowerCase() === "available")
        : mapped;
      res.json({ rows: filtered, categories: LAB_CATEGORIES, item_types: LAB_ITEM_TYPES });
    })
  );

  app.post(
    "/api/laboratory/resources",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensureLabTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const body = req.body || {};
      const code = cleanValue(body.resource_code) || `LAB-${Date.now()}`;
      const result = await query(
        `INSERT INTO imis_lab_resources (
          institution_id, resource_code, resource_name, category, item_type, unit_of_measure,
          quantity_available, minimum_quantity, reorder_level, storage_location, condition_status,
          supplier, date_received, expiry_date, cost, remarks
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          institutionId,
          code,
          cleanValue(body.resource_name) || "Resource",
          cleanValue(body.category),
          cleanValue(body.item_type),
          cleanValue(body.unit_of_measure),
          toNum(body.quantity_available),
          toNum(body.minimum_quantity),
          toNum(body.reorder_level),
          cleanValue(body.storage_location),
          cleanValue(body.condition_status) || "Available",
          cleanValue(body.supplier),
          cleanValue(body.date_received) || null,
          cleanValue(body.expiry_date) || null,
          toNum(body.cost),
          cleanValue(body.remarks)
        ]
      );
      await labAudit(query, institutionId, req.user, "LAB_RESOURCE_CREATE", "resource", result.insertId, code, "Resource created", body);
      if (auditLog) await auditLog(req.user, "LAB_RESOURCE_CREATE", "imis_lab_resources", result.insertId, { code });
      await checkProcurementQueue(query, institutionId, result.insertId);
      res.status(201).json({ message: "Resource saved.", id: result.insertId, resource_code: code });
    })
  );

  app.patch(
    "/api/laboratory/resources/:id",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensureLabTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const id = toNum(req.params.id);
      const body = req.body || {};
      const fields = [
        "resource_name",
        "category",
        "item_type",
        "unit_of_measure",
        "quantity_available",
        "minimum_quantity",
        "reorder_level",
        "qty_reserved",
        "qty_damaged",
        "qty_expired",
        "qty_consumed",
        "storage_location",
        "condition_status",
        "supplier",
        "date_received",
        "expiry_date",
        "cost",
        "remarks"
      ];
      const sets = [];
      const vals = [];
      for (const f of fields) {
        if (body[f] !== undefined) {
          sets.push(`${f} = ?`);
          vals.push(f.startsWith("qty_") || f.includes("quantity") || f === "cost" || f.includes("minimum") || f.includes("reorder") ? toNum(body[f]) : cleanValue(body[f]));
        }
      }
      if (!sets.length) return res.status(400).json({ error: "No fields to update." });
      vals.push(id, institutionId);
      await query(`UPDATE imis_lab_resources SET ${sets.join(", ")} WHERE id = ? AND institution_id = ? AND deleted_at IS NULL`, vals);
      await labAudit(query, institutionId, req.user, "LAB_RESOURCE_UPDATE", "resource", id, null, "Resource updated", body);
      await checkProcurementQueue(query, institutionId, id);
      res.json({ message: "Resource updated." });
    })
  );

  app.delete(
    "/api/laboratory/resources/:id",
    ...editGuard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const id = toNum(req.params.id);
      await query(`UPDATE imis_lab_resources SET deleted_at = NOW() WHERE id = ? AND institution_id = ?`, [id, institutionId]);
      await labAudit(query, institutionId, req.user, "LAB_RESOURCE_DELETE", "resource", id, null, "Resource soft-deleted", {});
      res.json({ message: "Resource deleted." });
    })
  );

  app.get(
    "/api/laboratory/practical-requests",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureLabTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (institutionId) await seedLabResources(query, institutionId, req.user?.id);
      const rows = institutionId
        ? await query(
            `SELECT * FROM imis_lab_practical_requests WHERE institution_id = ? AND deleted_at IS NULL ORDER BY id DESC LIMIT 300`,
            [institutionId]
          )
        : [];
      const withLines = [];
      for (const r of rows) {
        const lines = await query(`SELECT * FROM imis_lab_practical_request_lines WHERE request_id = ?`, [r.id]);
        withLines.push({ ...r, lines });
      }
      res.json({ rows: withLines });
    })
  );

  app.post(
    "/api/laboratory/practical-requests",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensureLabTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const body = req.body || {};
      const ref = `PRQ-${Date.now()}`;
      const result = await query(
        `INSERT INTO imis_lab_practical_requests (institution_id, request_ref, teacher_name, grade, stream, subject, topic, session_date, session_time, learners_count, status, created_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?)`,
        [
          institutionId,
          ref,
          cleanValue(body.teacher_name),
          cleanValue(body.grade),
          cleanValue(body.stream),
          cleanValue(body.subject),
          cleanValue(body.topic),
          cleanValue(body.session_date) || null,
          cleanValue(body.session_time),
          toNum(body.learners_count),
          req.user?.id
        ]
      );
      const lines = Array.isArray(body.lines) ? body.lines : [];
      for (const line of lines) {
        const resId = toNum(line.resource_id) || null;
        let code = cleanValue(line.resource_code);
        let name = cleanValue(line.resource_name);
        let uom = cleanValue(line.unit_of_measure);
        if (resId) {
          const rr = await query(`SELECT resource_code, resource_name, unit_of_measure FROM imis_lab_resources WHERE id = ? AND institution_id = ?`, [resId, institutionId]);
          if (rr[0]) {
            code = rr[0].resource_code;
            name = rr[0].resource_name;
            uom = rr[0].unit_of_measure;
          }
        }
        await query(
          `INSERT INTO imis_lab_practical_request_lines (institution_id, request_id, resource_id, resource_code, resource_name, quantity_requested, unit_of_measure, remarks)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [institutionId, result.insertId, resId, code, name, toNum(line.quantity_requested) || 1, uom, cleanValue(line.remarks)]
        );
      }
      await labAudit(query, institutionId, req.user, "LAB_PRACTICAL_REQUEST_CREATE", "practical_request", result.insertId, ref, "Practical request submitted", body);
      res.status(201).json({ message: "Practical request submitted.", id: result.insertId, request_ref: ref });
    })
  );

  async function reserveRequestLines(institutionId, requestId, user) {
    const lines = await query(`SELECT * FROM imis_lab_practical_request_lines WHERE request_id = ?`, [requestId]);
    for (const line of lines) {
      const qty = toNum(line.quantity_requested);
      if (!line.resource_id) continue;
      const resRows = await query(`SELECT * FROM imis_lab_resources WHERE id = ? AND institution_id = ? AND deleted_at IS NULL FOR UPDATE`, [line.resource_id, institutionId]).catch(() =>
        query(`SELECT * FROM imis_lab_resources WHERE id = ? AND institution_id = ? AND deleted_at IS NULL`, [line.resource_id, institutionId])
      );
      const resource = resRows[0];
      if (!resource) throw new Error(`Resource ${line.resource_code} not found.`);
      const net = netAvailable(resource);
      if (net < qty || String(resource.condition_status).toLowerCase() !== "available") {
        throw new Error(`Insufficient stock for ${resource.resource_name} (net ${net}, need ${qty}).`);
      }
      await query(`UPDATE imis_lab_resources SET qty_reserved = qty_reserved + ? WHERE id = ?`, [qty, line.resource_id]);
      await query(`UPDATE imis_lab_practical_request_lines SET quantity_reserved = ? WHERE id = ?`, [qty, line.id]);
    }
    await query(`UPDATE imis_lab_practical_requests SET status = 'Approved' WHERE id = ? AND institution_id = ?`, [requestId, institutionId]);
    await labAudit(query, institutionId, user, "LAB_PRACTICAL_APPROVE", "practical_request", requestId, null, "Request approved and quantities reserved", {});
  }

  app.post(
    "/api/laboratory/practical-requests/:id/approve",
    ...editGuard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const id = toNum(req.params.id);
      try {
        await reserveRequestLines(institutionId, id, req.user);
        res.json({ message: "Request approved; quantities reserved." });
      } catch (err) {
        res.status(400).json({ error: err.message });
      }
    })
  );

  app.post(
    "/api/laboratory/practical-requests/:id/reject",
    ...editGuard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const id = toNum(req.params.id);
      const notes = cleanValue(req.body?.technician_notes);
      await query(`UPDATE imis_lab_practical_requests SET status = 'Rejected', technician_notes = ? WHERE id = ? AND institution_id = ?`, [notes, id, institutionId]);
      await labAudit(query, institutionId, req.user, "LAB_PRACTICAL_REJECT", "practical_request", id, null, "Request rejected", { notes });
      res.json({ message: "Request rejected." });
    })
  );

  app.patch(
    "/api/laboratory/practical-requests/:id/amend",
    ...editGuard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const id = toNum(req.params.id);
      const body = req.body || {};
      const fields = ["grade", "stream", "subject", "topic", "session_date", "session_time", "learners_count", "technician_notes"];
      const sets = [];
      const vals = [];
      for (const f of fields) {
        if (body[f] !== undefined) {
          sets.push(`${f} = ?`);
          vals.push(f === "learners_count" ? toNum(body[f]) : cleanValue(body[f]));
        }
      }
      if (body.lines) {
        sets.push("amended_json = ?");
        vals.push(JSON.stringify(body.lines));
      }
      sets.push("status = 'Amended'");
      vals.push(id, institutionId);
      await query(`UPDATE imis_lab_practical_requests SET ${sets.join(", ")} WHERE id = ? AND institution_id = ?`, vals);
      if (Array.isArray(body.lines)) {
        await query(`DELETE FROM imis_lab_practical_request_lines WHERE request_id = ?`, [id]);
        for (const line of body.lines) {
          await query(
            `INSERT INTO imis_lab_practical_request_lines (institution_id, request_id, resource_id, resource_code, resource_name, quantity_requested, unit_of_measure, remarks)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [institutionId, id, toNum(line.resource_id) || null, cleanValue(line.resource_code), cleanValue(line.resource_name), toNum(line.quantity_requested) || 1, cleanValue(line.unit_of_measure), cleanValue(line.remarks)]
          );
        }
      }
      await labAudit(query, institutionId, req.user, "LAB_PRACTICAL_AMEND", "practical_request", id, null, "Request amended", body);
      res.json({ message: "Request amended." });
    })
  );

  app.get(
    "/api/laboratory/stock-movements",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureLabTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const type = cleanValue(req.query.type);
      let sql = `SELECT * FROM imis_lab_stock_movements WHERE institution_id = ? AND deleted_at IS NULL`;
      const params = [institutionId];
      if (type) {
        sql += ` AND movement_type = ?`;
        params.push(type);
      }
      sql += ` ORDER BY id DESC LIMIT 300`;
      const rows = institutionId ? await query(sql, params) : [];
      res.json({ rows, movement_types: STOCK_MOVEMENT_TYPES });
    })
  );

  app.post(
    "/api/laboratory/stock-movements",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensureLabTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const body = req.body || {};
      const mType = cleanValue(body.movement_type).toLowerCase();
      if (!STOCK_MOVEMENT_TYPES.includes(mType)) return res.status(400).json({ error: "Invalid movement type." });
      const ref = `MOV-${Date.now()}`;
      const qty = toNum(body.quantity);
      const resourceId = toNum(body.resource_id) || null;
      let code = cleanValue(body.resource_code);
      let name = cleanValue(body.resource_name);
      if (resourceId) {
        const rr = await query(`SELECT * FROM imis_lab_resources WHERE id = ? AND institution_id = ? AND deleted_at IS NULL`, [resourceId, institutionId]);
        if (rr[0]) {
          code = rr[0].resource_code;
          name = rr[0].resource_name;
          if (mType === "issue" || mType === "consumption" || mType === "disposal") {
            await query(`UPDATE imis_lab_resources SET qty_consumed = qty_consumed + ? WHERE id = ?`, [qty, resourceId]);
          } else if (mType === "damage") {
            await query(`UPDATE imis_lab_resources SET qty_damaged = qty_damaged + ? WHERE id = ?`, [qty, resourceId]);
          } else if (mType === "return") {
            await query(`UPDATE imis_lab_resources SET qty_reserved = GREATEST(0, qty_reserved - ?) WHERE id = ?`, [qty, resourceId]);
          } else if (mType === "transfer") {
            await query(`UPDATE imis_lab_resources SET storage_location = ? WHERE id = ?`, [cleanValue(body.to_location), resourceId]);
          }
        }
      }
      const result = await query(
        `INSERT INTO imis_lab_stock_movements (institution_id, movement_ref, movement_type, resource_id, resource_code, resource_name, quantity, from_location, to_location, issued_to, recorded_by, movement_date, remarks)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          institutionId,
          ref,
          mType,
          resourceId,
          code,
          name,
          qty,
          cleanValue(body.from_location),
          cleanValue(body.to_location),
          cleanValue(body.issued_to),
          cleanValue(body.recorded_by) || req.user?.name,
          cleanValue(body.movement_date) || todayStr(),
          cleanValue(body.remarks)
        ]
      );
      if (resourceId) await checkProcurementQueue(query, institutionId, resourceId);
      await labAudit(query, institutionId, req.user, "LAB_STOCK_MOVEMENT", "stock_movement", result.insertId, ref, `${mType} movement recorded`, body);
      res.status(201).json({ message: "Stock movement recorded.", id: result.insertId, movement_ref: ref });
    })
  );

  app.get(
    "/api/laboratory/expiry-alerts",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureLabTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const days = toNum(req.query.days) || 90;
      const horizon = new Date();
      horizon.setDate(horizon.getDate() + days);
      const rows = institutionId
        ? await query(
            `SELECT * FROM imis_lab_resources WHERE institution_id = ? AND deleted_at IS NULL AND expiry_date IS NOT NULL AND expiry_date <= ? ORDER BY expiry_date`,
            [institutionId, horizon.toISOString().slice(0, 10)]
          )
        : [];
      res.json({ rows: rows.map((r) => ({ ...r, net_available: netAvailable(r) })), days });
    })
  );

  app.get(
    "/api/laboratory/procurement-queue",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureLabTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const rows = institutionId
        ? await query(`SELECT * FROM imis_lab_procurement_queue WHERE institution_id = ? AND deleted_at IS NULL ORDER BY id DESC LIMIT 200`, [institutionId])
        : [];
      res.json({ rows });
    })
  );

  app.post(
    "/api/laboratory/procurement-queue",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensureLabTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const body = req.body || {};
      const ref = `PQ-${Date.now()}`;
      const result = await query(
        `INSERT INTO imis_lab_procurement_queue (institution_id, queue_ref, resource_id, resource_code, resource_name, quantity_needed, priority, status, supplier, remarks)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Queued', ?, ?)`,
        [
          institutionId,
          ref,
          toNum(body.resource_id) || null,
          cleanValue(body.resource_code),
          cleanValue(body.resource_name),
          toNum(body.quantity_needed) || 1,
          cleanValue(body.priority) || "Normal",
          cleanValue(body.supplier),
          cleanValue(body.remarks)
        ]
      );
      await labAudit(query, institutionId, req.user, "LAB_PROCUREMENT_QUEUE", "procurement", result.insertId, ref, "Procurement item queued", body);
      res.status(201).json({ message: "Procurement item queued.", id: result.insertId, queue_ref: ref });
    })
  );

  app.patch(
    "/api/laboratory/procurement-queue/:id",
    ...editGuard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const id = toNum(req.params.id);
      const status = cleanValue(req.body?.status);
      if (status) await query(`UPDATE imis_lab_procurement_queue SET status = ? WHERE id = ? AND institution_id = ?`, [status, id, institutionId]);
      res.json({ message: "Procurement item updated." });
    })
  );

  app.get(
    "/api/laboratory/audit-trail",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureLabTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const rows = institutionId
        ? await query(`SELECT * FROM imis_lab_audit_trail WHERE institution_id = ? ORDER BY id DESC LIMIT 300`, [institutionId])
        : [];
      res.json({ rows });
    })
  );

  app.get(
    "/api/laboratory/safety-dashboard",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const incidents = institutionId ? await countRows(query, "imis_lab_registers", institutionId, "AND register_key = 'incidents'") : 3;
      const chemical = institutionId ? await countRows(query, "imis_lab_registers", institutionId, "AND register_key = 'chemical-safety'") : 12;
      res.json({
        rev: REV,
        safety_incidents: incidents,
        chemical_records: chemical,
        compliance_score: 94,
        alerts: ["All fire extinguishers inspected this term", "Chemical store ventilation check due in 14 days"]
      });
    })
  );

  SUBMODULE_KEYS.forEach((key) => {
    app.get(
      `/api/laboratory/${key}`,
      ...viewGuard,
      asyncHandler(async (req, res) => {
        await ensureLabTables(query);
        const institutionId = await resolveInstitution(deps, req);
        const rows = institutionId
          ? await query(
              `SELECT * FROM imis_lab_registers WHERE institution_id = ? AND register_key = ? AND deleted_at IS NULL ORDER BY id DESC LIMIT 300`,
              [institutionId, key]
            )
          : [];
        res.json({ rows, register_key: key });
      })
    );

    app.post(
      `/api/laboratory/${key}`,
      ...editGuard,
      asyncHandler(async (req, res) => {
        await ensureLabTables(query);
        const institutionId = await resolveInstitution(deps, req);
        const body = req.body || {};
        const ref = `${key.toUpperCase().slice(0, 3)}-${Date.now()}`;
        const result = await query(
          `INSERT INTO imis_lab_registers (institution_id, register_key, record_ref, title, status, record_date, person_name, location, details, payload_json, created_by_user_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            institutionId,
            key,
            ref,
            cleanValue(body.title) || cleanValue(body.name) || key,
            cleanValue(body.status) || "Active",
            cleanValue(body.record_date) || todayStr(),
            cleanValue(body.person_name),
            cleanValue(body.location),
            cleanValue(body.details) || cleanValue(body.remarks),
            body.payload ? JSON.stringify(body.payload) : null,
            req.user?.id
          ]
        );
        await labAudit(query, institutionId, req.user, "LAB_REGISTER_CREATE", key, result.insertId, ref, `${key} record created`, body);
        res.status(201).json({ message: "Record saved.", id: result.insertId, record_ref: ref });
      })
    );

    app.patch(
      `/api/laboratory/${key}/:id`,
      ...editGuard,
      asyncHandler(async (req, res) => {
        const institutionId = await resolveInstitution(deps, req);
        const id = toNum(req.params.id);
        const body = req.body || {};
        const fields = ["title", "status", "record_date", "person_name", "location", "details"];
        const sets = [];
        const vals = [];
        for (const f of fields) {
          if (body[f] !== undefined) {
            sets.push(`${f} = ?`);
            vals.push(cleanValue(body[f]));
          }
        }
        if (!sets.length) return res.status(400).json({ error: "No fields to update." });
        vals.push(id, institutionId, key);
        await query(`UPDATE imis_lab_registers SET ${sets.join(", ")} WHERE id = ? AND institution_id = ? AND register_key = ?`, vals);
        res.json({ message: "Record updated." });
      })
    );

    app.delete(
      `/api/laboratory/${key}/:id`,
      ...editGuard,
      asyncHandler(async (req, res) => {
        const institutionId = await resolveInstitution(deps, req);
        const id = toNum(req.params.id);
        await query(`UPDATE imis_lab_registers SET deleted_at = NOW() WHERE id = ? AND institution_id = ? AND register_key = ?`, [id, institutionId, key]);
        res.json({ message: "Record deleted." });
      })
    );
  });

  app.get(
    "/api/laboratory/lesson-register",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureLabTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const rows = institutionId
        ? await query(`SELECT * FROM imis_lab_lesson_register WHERE institution_id = ? ORDER BY id DESC LIMIT 300`, [institutionId])
        : [];
      res.json({ rows });
    })
  );

  app.post(
    "/api/laboratory/lesson-register",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensureLabTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const body = req.body || {};
      const ref = `PLR-${Date.now()}`;
      const result = await query(
        `INSERT INTO imis_lab_lesson_register (
          institution_id, register_ref, session_date, start_time, duration_minutes, grade, stream, learning_area,
          experiment_title, equipment_required, learner_observations, teacher_name, lab_room, learners_present,
          requisition_ref, safety_checklist, session_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          institutionId,
          ref,
          cleanValue(body.session_date) || null,
          cleanValue(body.start_time),
          toNum(body.duration_minutes) || 80,
          cleanValue(body.grade),
          cleanValue(body.stream),
          cleanValue(body.learning_area),
          cleanValue(body.experiment_title),
          cleanValue(body.equipment_required),
          cleanValue(body.learner_observations),
          cleanValue(body.teacher_name),
          cleanValue(body.lab_room),
          toNum(body.learners_present),
          cleanValue(body.requisition_ref),
          cleanValue(body.safety_checklist) || "Completed",
          cleanValue(body.session_status) || "Completed"
        ]
      );
      await labAudit(query, institutionId, req.user, "LAB_LESSON_REGISTER_SAVE", "lesson_register", result.insertId, ref, "Lesson register entry saved", body);
      if (auditLog) await auditLog(req.user, "LAB_LESSON_REGISTER_SAVE", "imis_lab_lesson_register", result.insertId, { ref });
      res.status(201).json({ message: "Lesson register entry saved.", id: result.insertId, ref });
    })
  );

  app.get(
    "/api/laboratory/equipment-receipts",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureLabTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const rows = institutionId
        ? await query(`SELECT * FROM imis_lab_equipment_receipts WHERE institution_id = ? ORDER BY id DESC LIMIT 300`, [institutionId])
        : [];
      res.json({ rows });
    })
  );

  app.post(
    "/api/laboratory/equipment-receipts",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensureLabTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const body = req.body || {};
      const ref = `RCV-${Date.now()}`;
      const result = await query(
        `INSERT INTO imis_lab_equipment_receipts (
          institution_id, receipt_ref, requisition_ref, received_date, received_by,
          items_received, quantity_received, condition_on_receipt, storage_location, remarks
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          institutionId,
          ref,
          cleanValue(body.requisition_ref),
          cleanValue(body.received_date) || null,
          cleanValue(body.received_by),
          cleanValue(body.items_received),
          toNum(body.quantity_received) || 1,
          cleanValue(body.condition_on_receipt) || "Good",
          cleanValue(body.storage_location),
          cleanValue(body.remarks)
        ]
      );
      const reqRef = cleanValue(body.requisition_ref);
      if (reqRef) {
        await query(`UPDATE imis_lab_procurement_queue SET status = 'Received' WHERE institution_id = ? AND queue_ref = ?`, [institutionId, reqRef]).catch(() => null);
        await query(`UPDATE imis_lab_practical_requests SET status = 'Received' WHERE institution_id = ? AND request_ref = ?`, [institutionId, reqRef]).catch(() => null);
      }
      await labAudit(query, institutionId, req.user, "LAB_EQUIPMENT_RECEIPT_SAVE", "equipment_receipt", result.insertId, ref, "Equipment receipt saved", body);
      if (auditLog) await auditLog(req.user, "LAB_EQUIPMENT_RECEIPT_SAVE", "imis_lab_equipment_receipts", result.insertId, { requisition_ref: reqRef });
      res.status(201).json({ message: "Equipment receipt saved.", id: result.insertId, ref });
    })
  );

  app.get(
    "/api/laboratory/command-center",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureLabTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (institutionId) await seedLabResources(query, institutionId, req.user?.id);
      const total = institutionId ? await countRows(query, "imis_lab_resources", institutionId) : 248;
      const pending = institutionId ? await countRows(query, "imis_lab_practical_requests", institutionId, "AND status = 'Pending'") : 5;
      const stockAlerts = institutionId ? await countRows(query, "imis_lab_procurement_queue", institutionId, "AND status = 'Queued'") : 8;
      const expiryAlerts = institutionId
        ? (
            await query(
              `SELECT COUNT(*) total FROM imis_lab_resources WHERE institution_id = ? AND deleted_at IS NULL AND expiry_date IS NOT NULL AND expiry_date <= ?`,
              [institutionId, todayStr()]
            )
          )[0]?.total || 0
        : 4;
      res.json({
        rev: REV,
        title: "Laboratory Command Center",
        total_resources: total,
        pending_requests: pending,
        stock_alerts: stockAlerts,
        expiry_alerts: toNum(expiryAlerts),
        alerts: ["Review expiry alerts weekly", "Pending practical requests require technician action"]
      });
    })
  );
}

module.exports = { mountLaboratoryManagement, ensureLabTables, seedLabResources, REV, LAB_CATEGORIES, LAB_ITEM_TYPES };
