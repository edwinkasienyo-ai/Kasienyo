"use strict";

const {
  CBC_LEVELS,
  KICD_LEVEL_PAGES,
  MODULE_KEYS,
  PERMISSIONS,
  ROLES,
  archiveRecycleBinItem,
  asyncHandler,
  auditLog,
  auth,
  buildCbcSuggestion,
  buildSuggestionFromMappings,
  cleanOptionalValue,
  cleanValue,
  crypto,
  dayjs,
  enforceAnyModuleAccess,
  enforceModuleAccess,
  enforcePermission,
  enforceRole,
  extractKicdCurriculumFromCatalog,
  fetchKicdCatalog,
  filterRowByTableColumns,
  formatLearnerSerial,
  fs,
  generateExamStemsWithOpenAi,
  getAllCbcLearningAreas,
  getJuniorSecondaryCoreSeedRows,
  getPaginatedRows,
  importLocalCurriculumFromPdfDirectory,
  makeNotes,
  normalizeRole,
  parseStoredJson,
  parseTruthy,
  path,
  pickFields,
  query,
  resolveTenantInstitutionId,
  sendSimpleExcel,
  upload,
  uuidv4
} = require("../shared");

const { getCatalogSummary, paginateCatalogEntries } = require("../../services/cbcCurriculumCatalogService");
const strandsEditorSvc = require("../../services/assessmentAcademic/strandsCurriculumEditorService");
const { validateUploadedFiles } = require("../../middleware/validateUploadedFiles");
const { DOCUMENT_MIME } = require("../../services/uploadValidationService");

function registerExamLegacyRoutes(app) {

  app.get(
    "/api/cbc/curriculum/catalog",
    auth,
    enforceModuleAccess(MODULE_KEYS.CBC_CURRICULUM_EDITOR),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.TEACHER]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const summaryOnly = req.query.summary === "1" || req.query.summary === "true";
      if (summaryOnly) {
        return res.json(getCatalogSummary());
      }
      res.json(paginateCatalogEntries({
        grade: req.query.grade,
        learning_area: req.query.learning_area || req.query.subject,
        strand: req.query.strand,
        level_key: req.query.level_key,
        q: req.query.q,
        page: req.query.page,
        pageSize: req.query.pageSize || req.query.limit
      }));
    })
  );

  app.get(
    "/api/cbc/curriculum",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const rows = await getPaginatedRows({
        table: "cbc_curriculum_entries",
        institutionId: req.user.institution_id,
        searchFields: ["grade", "learning_area", "strand", "sub_strand", "term", "year"],
        q: req.query.q || "",
        limit: req.query.limit || 200,
        offset: req.query.offset || 0
      });
      res.json(rows);
    })
  );

  app.get(
    "/api/cbc/curriculum/:id(\\d+)",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const rows = await query(
        `SELECT *
         FROM cbc_curriculum_entries
         WHERE id = ? AND institution_id = ?
         LIMIT 1`,
        [req.params.id, req.user.institution_id]
      );
      if (!rows.length) return res.status(404).json({ error: "Curriculum entry not found." });
      res.json(rows[0]);
    })
  );

  app.post(
    "/api/cbc/curriculum",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      let data = pickFields(req.body, [
        "grade",
        "form_name",
        "learning_area",
        "strand",
        "sub_strand",
        "specific_learning_outcomes",
        "key_inquiry_questions",
        "suggested_assessment_rubric",
        "learning_experiences",
        "resources_reference",
        "term",
        "year",
        "notes"
      ]);
      if ((!cleanValue(data.grade) && !cleanValue(data.form_name)) || !cleanValue(data.learning_area) || !cleanValue(data.strand)) {
        return res.status(400).json({ error: "grade or form_name, learning_area and strand are required." });
      }
      data.institution_id = req.user.institution_id;
      data.created_by_user_id = req.user.id;
      data = await filterRowByTableColumns("cbc_curriculum_entries", data);
      const columns = Object.keys(data);
      const placeholders = columns.map(() => "?").join(", ");
      const result = await query(
        `INSERT INTO cbc_curriculum_entries (${columns.join(", ")})
         VALUES (${placeholders})`,
        columns.map((column) => data[column])
      );
      await auditLog(req.user, "CREATE_CBC_CURRICULUM_ENTRY", "cbc_curriculum_entries", result.insertId, data);
      res.status(201).json({ id: result.insertId, message: "CBC curriculum entry created." });
    })
  );

  app.put(
    "/api/cbc/curriculum/:id(\\d+)",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.UPDATE),
    asyncHandler(async (req, res) => {
      const entryId = Number(req.params.id);
      if (!entryId) return res.status(400).json({ error: "Valid curriculum entry id is required." });
      let data = pickFields(req.body, [
        "grade",
        "form_name",
        "learning_area",
        "strand",
        "sub_strand",
        "specific_learning_outcomes",
        "key_inquiry_questions",
        "suggested_assessment_rubric",
        "learning_experiences",
        "resources_reference",
        "term",
        "year",
        "notes"
      ]);
      data = await filterRowByTableColumns("cbc_curriculum_entries", data);
      const columns = Object.keys(data);
      if (!columns.length) {
        return res.status(400).json({ error: "No valid curriculum fields provided." });
      }
      await query(
        `UPDATE cbc_curriculum_entries
         SET ${columns.map((column) => `${column} = ?`).join(", ")}, updated_at = NOW()
         WHERE id = ? AND institution_id = ?`,
        [...columns.map((column) => data[column]), entryId, req.user.institution_id]
      );
      await auditLog(req.user, "UPDATE_CBC_CURRICULUM_ENTRY", "cbc_curriculum_entries", entryId, data);
      res.json({ message: "CBC curriculum entry updated." });
    })
  );

  app.delete(
    "/api/cbc/curriculum/:id(\\d+)",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.DELETE),
    asyncHandler(async (req, res) => {
      const entryId = Number(req.params.id);
      if (!entryId) return res.status(400).json({ error: "Valid curriculum entry id is required." });
      const rows = await query(
        `SELECT *
         FROM cbc_curriculum_entries
         WHERE id = ? AND institution_id = ?
         LIMIT 1`,
        [entryId, req.user.institution_id]
      );
      if (!rows.length) {
        return res.status(404).json({ error: "Curriculum entry not found." });
      }
      const target = rows[0];
      await archiveRecycleBinItem({
        institutionId: req.user.institution_id,
        entityName: "cbc_curriculum_entries",
        entityId: target.id,
        payload: target,
        deletedByUserId: req.user.id
      });
      await query(
        `DELETE FROM cbc_curriculum_entries
         WHERE id = ? AND institution_id = ?`,
        [entryId, req.user.institution_id]
      );
      await auditLog(req.user, "DELETE_CBC_CURRICULUM_ENTRY", "cbc_curriculum_entries", entryId);
      res.json({ message: "CBC curriculum entry moved to recycle bin." });
    })
  );

  app.post(
    "/api/cbc/curriculum/ai-suggest-structure",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.SENIOR_TEACHER, ROLES.HEAD_OF_DEPARTMENT, ROLES.TEACHER]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const grade = cleanValue(req.body?.grade);
      const formName = cleanValue(req.body?.form_name);
      const learningArea = cleanValue(req.body?.learning_area);
      if ((!grade && !formName) || !learningArea) {
        return res.status(400).json({ error: "grade or form_name and learning_area are required." });
      }
      const mappingRows = await query(
        `SELECT strand, sub_strand
         FROM cbc_structure_mappings
         WHERE institution_id = ?
           AND learning_area = ?
           AND ((? IS NULL AND grade IS NULL) OR grade = ? OR grade IS NULL OR grade = '')
           AND ((? IS NULL AND form_name IS NULL) OR form_name = ? OR form_name IS NULL OR form_name = '')
         ORDER BY strand, sub_strand`,
        [req.user.institution_id, learningArea, grade || null, grade || null, formName || null, formName || null]
      );
      const suggestion =
        buildSuggestionFromMappings({ grade, formName, learningArea, mappings: mappingRows }) ||
        buildCbcSuggestion({ grade, formName, learningArea });
      await auditLog(req.user, "GENERATE_CBC_AI_STRUCTURE", "cbc_curriculum_entries", null, {
        grade: grade || null,
        form_name: formName || null,
        learning_area: learningArea
      });
      res.json(suggestion);
    })
  );

  // Backward-compatible aliases for older frontend route names.
  app.post(
    "/api/cbc/curriculum/ai-suggest-strands",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.SENIOR_TEACHER, ROLES.HEAD_OF_DEPARTMENT, ROLES.TEACHER]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const grade = cleanValue(req.body?.grade);
      const formName = cleanValue(req.body?.form_name);
      const learningArea = cleanValue(req.body?.learning_area);
      if ((!grade && !formName) || !learningArea) {
        return res.status(400).json({ error: "grade or form_name and learning_area are required." });
      }
      const mappingRows = await query(
        `SELECT strand, sub_strand
         FROM cbc_structure_mappings
         WHERE institution_id = ?
           AND learning_area = ?
           AND ((? IS NULL AND grade IS NULL) OR grade = ? OR grade IS NULL OR grade = '')
           AND ((? IS NULL AND form_name IS NULL) OR form_name = ? OR form_name IS NULL OR form_name = '')
         ORDER BY strand, sub_strand`,
        [req.user.institution_id, learningArea, grade || null, grade || null, formName || null, formName || null]
      );
      const suggestion =
        buildSuggestionFromMappings({ grade, formName, learningArea, mappings: mappingRows }) ||
        buildCbcSuggestion({ grade, formName, learningArea });
      await auditLog(req.user, "GENERATE_CBC_AI_STRUCTURE", "cbc_curriculum_entries", null, {
        grade: grade || null,
        form_name: formName || null,
        learning_area: learningArea,
        endpoint_alias: "ai-suggest-strands"
      });
      res.json(suggestion);
    })
  );

  app.post(
    "/api/cbc/curriculum/ai-suggest-substrands",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.SENIOR_TEACHER, ROLES.HEAD_OF_DEPARTMENT, ROLES.TEACHER]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const grade = cleanValue(req.body?.grade);
      const formName = cleanValue(req.body?.form_name);
      const learningArea = cleanValue(req.body?.learning_area);
      if ((!grade && !formName) || !learningArea) {
        return res.status(400).json({ error: "grade or form_name and learning_area are required." });
      }
      const mappingRows = await query(
        `SELECT strand, sub_strand
         FROM cbc_structure_mappings
         WHERE institution_id = ?
           AND learning_area = ?
           AND ((? IS NULL AND grade IS NULL) OR grade = ? OR grade IS NULL OR grade = '')
           AND ((? IS NULL AND form_name IS NULL) OR form_name = ? OR form_name IS NULL OR form_name = '')
         ORDER BY strand, sub_strand`,
        [req.user.institution_id, learningArea, grade || null, grade || null, formName || null, formName || null]
      );
      const suggestion =
        buildSuggestionFromMappings({ grade, formName, learningArea, mappings: mappingRows }) ||
        buildCbcSuggestion({ grade, formName, learningArea });
      await auditLog(req.user, "GENERATE_CBC_AI_STRUCTURE", "cbc_curriculum_entries", null, {
        grade: grade || null,
        form_name: formName || null,
        learning_area: learningArea,
        endpoint_alias: "ai-suggest-substrands"
      });
      res.json(suggestion);
    })
  );

  app.post(
    "/api/cbc/curriculum/ai-generate-notes",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.SENIOR_TEACHER, ROLES.HEAD_OF_DEPARTMENT, ROLES.TEACHER]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const grade = cleanValue(req.body?.grade);
      const formName = cleanValue(req.body?.form_name);
      const learningArea = cleanValue(req.body?.learning_area);
      const strand = cleanValue(req.body?.strand);
      const subStrand = cleanValue(req.body?.sub_strand);
      if ((!grade && !formName) || !learningArea || !strand) {
        return res.status(400).json({ error: "grade or form_name, learning_area and strand are required." });
      }
      const mappingRows = await query(
        `SELECT strand, sub_strand
         FROM cbc_structure_mappings
         WHERE institution_id = ?
           AND learning_area = ?
           AND ((? IS NULL AND grade IS NULL) OR grade = ? OR grade IS NULL OR grade = '')
           AND ((? IS NULL AND form_name IS NULL) OR form_name = ? OR form_name IS NULL OR form_name = '')
         ORDER BY strand, sub_strand`,
        [req.user.institution_id, learningArea, grade || null, grade || null, formName || null, formName || null]
      );
      const fallbackStructure =
        buildSuggestionFromMappings({ grade, formName, learningArea, mappings: mappingRows }) ||
        buildCbcSuggestion({ grade, formName, learningArea });
      const resolvedSubStrand = subStrand || fallbackStructure.sub_strand;
      const baseGenerated = makeNotes({
        grade,
        formName,
        learningArea,
        strand,
        subStrand: resolvedSubStrand
      });
      const levelCriteria = resolveLevelSelectionCriteria({ grade, formName });
      const curriculumRows = await query(
        `SELECT grade, form_name, strand, sub_strand, specific_learning_outcomes, learning_experiences, notes
         FROM cbc_curriculum_entries
         WHERE institution_id = ?
           AND learning_area = ?
         ORDER BY id DESC
         LIMIT 2400`,
        [req.user.institution_id, learningArea]
      ).catch(() => []);
      const scopedRows = (Array.isArray(curriculumRows) ? curriculumRows : [])
        .filter((row) => rowWithinSelectedLevelRange({ row, criteria: levelCriteria }));
      const scopedByStrand = scopedRows.filter((row) => {
        if (!strand) return true;
        return cleanValue(row.strand || "").toLowerCase() === strand.toLowerCase();
      });
      const strandCoverage = new Map();
      scopedByStrand.forEach((row) => {
        const strandName = cleanValue(row.strand || "");
        if (!strandName) return;
        if (!strandCoverage.has(strandName)) strandCoverage.set(strandName, new Set());
        const sub = cleanValue(row.sub_strand || "");
        if (sub) strandCoverage.get(strandName).add(sub);
      });
      const missingContentRows = scopedByStrand
        .filter((row) => {
          const hasOutcomes = Boolean(cleanOptionalValue(row.specific_learning_outcomes));
          const hasExperiences = Boolean(cleanOptionalValue(row.learning_experiences));
          const hasNotes = Boolean(cleanOptionalValue(row.notes));
          return !(hasOutcomes || hasExperiences || hasNotes);
        })
        .slice(0, 25)
        .map((row) => `${cleanValue(row.strand || "-")} -> ${cleanValue(row.sub_strand || "-")}`);
      const materialRows = await query(
        `SELECT resource_type, title, description, strand, sub_strand, grade, stream AS form_name, created_at
         FROM teacher_resources
         WHERE institution_id = ?
           AND ((? = '' AND ? = '') OR grade = ? OR stream = ?)
         ORDER BY id DESC
         LIMIT 300`,
        [req.user.institution_id, grade, formName, grade, formName]
      ).catch(() => []);
      const scopedMaterials = (Array.isArray(materialRows) ? materialRows : [])
        .filter((row) => {
          const text = `${cleanValue(row.title)} ${cleanValue(row.description)}`.toLowerCase();
          return learningArea ? text.includes(learningArea.toLowerCase()) : true;
        });
      const templateSnippets = scopedMaterials
        .filter((row) => cleanValue(row.resource_type).toLowerCase() === "notes_template")
        .map((row) => cleanValue(row.description))
        .map((text) => {
          const extracted = text.match(/uploaded content extract:\s*([\s\S]*)/i);
          return cleanValue((extracted && extracted[1]) || text).slice(0, 800);
        })
        .filter(Boolean)
        .slice(0, 3);
      const referenceSnippets = scopedMaterials
        .filter((row) => ["notes", "past_papers", "sample_exams"].includes(cleanValue(row.resource_type).toLowerCase()))
        .map((row) => cleanValue(row.description))
        .map((text) => {
          const extracted = text.match(/uploaded content extract:\s*([\s\S]*)/i);
          return cleanValue((extracted && extracted[1]) || text).slice(0, 400);
        })
        .filter(Boolean)
        .slice(0, 5);
      const enrichmentLines = [];
      if (strandCoverage.size) {
        enrichmentLines.push("FULL STRAND/SUB-STRAND COVERAGE IN SCOPE:");
        Array.from(strandCoverage.entries()).forEach(([strandName, subs]) => {
          const subList = Array.from(subs.values());
          enrichmentLines.push(`- ${strandName}: ${subList.length ? subList.join(" | ") : "No sub-strands captured"}`);
        });
      }
      if (missingContentRows.length) {
        enrichmentLines.push("", "MISSING CONTENT AREAS TO COMPLETE:");
        missingContentRows.forEach((item) => enrichmentLines.push(`- ${item}`));
      }
      if (templateSnippets.length) {
        enrichmentLines.push("", "UPLOADED NOTES TEMPLATE BASIS:");
        templateSnippets.forEach((snippet, index) => enrichmentLines.push(`${index + 1}. ${snippet}`));
      }
      if (referenceSnippets.length) {
        enrichmentLines.push("", "UPLOADED NOTES/PAPERS INSIGHTS:");
        referenceSnippets.forEach((snippet, index) => enrichmentLines.push(`${index + 1}. ${snippet}`));
      }
      const generated = [
        baseGenerated,
        "",
        "ADVANCED ENRICHMENT (AUTO-ADDED):",
        enrichmentLines.length ? enrichmentLines.join("\n") : "No additional enrichment data found. Continue uploading scoped notes/templates."
      ]
        .join("\n")
        .slice(0, 24000);
      await auditLog(req.user, "GENERATE_CBC_AI_NOTES", "cbc_curriculum_entries", null, {
        grade: grade || null,
        form_name: formName || null,
        learning_area: learningArea,
        strand,
        sub_strand: resolvedSubStrand
      });
      res.json({
        message: "AI simplified notes generated successfully.",
        generated_notes: generated,
        textbook_references: fallbackStructure.textbook_references
      });
    })
  );

  app.get(
    "/api/cbc/curriculum/materials",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const rows = await query(
        `SELECT id, resource_type, title, description, grade, stream AS form_name, term, strand, sub_strand, file_path, created_at
         FROM teacher_resources
         WHERE institution_id = ?
         ORDER BY id DESC
         LIMIT 300`,
        [req.user.institution_id]
      );
      res.json(rows);
    })
  );

  async function extractUploadedMaterialSnippet(file = null) {
    if (!file?.path) return null;
    const extension = String(path.extname(file.originalname || file.path || "") || "").toLowerCase();
    const textExtensions = new Set([".txt", ".md", ".csv", ".json", ".xml", ".html", ".htm", ".log"]);
    try {
      let sourceText = "";
      if (extension === ".pdf") {
        let parsePdf = null;
        try {
          // Lazy-load to avoid hard startup dependency failures.
          // eslint-disable-next-line global-require
          parsePdf = require("pdf-parse");
        } catch (_) {
          parsePdf = null;
        }
        if (parsePdf) {
          const fileBuffer = await fs.promises.readFile(file.path);
          const parsed = await parsePdf(fileBuffer);
          sourceText = String(parsed?.text || "");
        }
      } else if (textExtensions.has(extension) || String(file.mimetype || "").startsWith("text/")) {
        sourceText = await fs.promises.readFile(file.path, "utf8");
      }
      const compact = String(sourceText || "")
        .replace(/\s+/g, " ")
        .trim();
      if (!compact) return null;
      return compact.slice(0, 2600);
    } catch (_) {
      return null;
    }
  }

  app.post(
    "/api/cbc/curriculum/materials/upload",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.CREATE),
    upload.single("file"),
    validateUploadedFiles({
      allowedMime: DOCUMENT_MIME,
      undetectedMime: "text/plain",
      maxBytes: Number(process.env.GENERAL_UPLOAD_MAX_BYTES || 10 * 1024 * 1024)
    }),
    asyncHandler(async (req, res) => {
      const payload = pickFields(req.body, [
        "resource_type",
        "title",
        "description",
        "grade",
        "form_name",
        "term",
        "strand",
        "sub_strand"
      ]);
      if (!cleanValue(payload.title)) {
        payload.title = req.file?.originalname || "CBC/CBE Material";
      }
      const learningArea = cleanOptionalValue(req.body?.learning_area);
      const uploadedSnippet = await extractUploadedMaterialSnippet(req.file);
      const mergedDescription = [
        cleanOptionalValue(payload.description),
        learningArea ? `Learning Area: ${learningArea}` : null,
        uploadedSnippet ? `Uploaded Content Extract: ${uploadedSnippet}` : null
      ]
        .filter(Boolean)
        .join("\n\n");
      const result = await query(
        `INSERT INTO teacher_resources
         (institution_id, teacher_profile_id, resource_type, title, description, grade, stream, term, strand, sub_strand, file_path, auto_generated, created_by_user_id)
         VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
        [
          req.user.institution_id,
          cleanValue(payload.resource_type) || "CBC_CBE_MATERIAL_UPLOAD",
          cleanValue(payload.title),
          cleanOptionalValue(mergedDescription),
          cleanOptionalValue(payload.grade),
          cleanOptionalValue(payload.form_name),
          cleanOptionalValue(payload.term),
          cleanOptionalValue(payload.strand),
          cleanOptionalValue(payload.sub_strand),
          req.file ? `/uploads/${req.file.filename}` : null,
          req.user.id
        ]
      );
      await auditLog(req.user, "UPLOAD_CBC_CBE_MATERIAL", "teacher_resources", result.insertId, {
        title: cleanValue(payload.title),
        grade: cleanOptionalValue(payload.grade),
        form_name: cleanOptionalValue(payload.form_name),
        learning_area: learningArea
      });
      res.status(201).json({
        id: result.insertId,
        message: "Material uploaded successfully."
      });
    })
  );

  app.patch(
    "/api/cbc/curriculum/materials/:id(\\d+)",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.UPDATE),
    asyncHandler(async (req, res) => {
      const materialId = Number(req.params.id);
      if (!materialId) return res.status(400).json({ error: "Valid material id is required." });
      const data = pickFields(req.body, ["title", "description"]);
      const columns = Object.keys(data).filter((key) => cleanValue(data[key]) || data[key] === "");
      if (!columns.length) {
        return res.status(400).json({ error: "No editable fields provided." });
      }
      await query(
        `UPDATE teacher_resources
         SET ${columns.map((column) => `${column} = ?`).join(", ")}, updated_at = NOW()
         WHERE id = ? AND institution_id = ?`,
        [...columns.map((column) => cleanOptionalValue(data[column])), materialId, req.user.institution_id]
      );
      await auditLog(req.user, "UPDATE_CBC_CBE_MATERIAL", "teacher_resources", materialId, data);
      res.json({ message: "Material updated." });
    })
  );

  app.delete(
    "/api/cbc/curriculum/materials/:id(\\d+)",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.DELETE),
    asyncHandler(async (req, res) => {
      const materialId = Number(req.params.id);
      if (!materialId) return res.status(400).json({ error: "Valid material id is required." });
      const rows = await query(
        `SELECT *
         FROM teacher_resources
         WHERE id = ? AND institution_id = ?
         LIMIT 1`,
        [materialId, req.user.institution_id]
      );
      if (!rows.length) {
        return res.status(404).json({ error: "Material not found." });
      }
      const target = rows[0];
      await archiveRecycleBinItem({
        institutionId: req.user.institution_id,
        entityName: "teacher_resources",
        entityId: target.id,
        payload: target,
        deletedByUserId: req.user.id
      });
      await query(
        `DELETE FROM teacher_resources
         WHERE id = ? AND institution_id = ?`,
        [materialId, req.user.institution_id]
      );
      await auditLog(req.user, "DELETE_CBC_CBE_MATERIAL", "teacher_resources", materialId, {});
      res.json({ message: "Material deleted." });
    })
  );

  app.post(
    "/api/cbc/curriculum/bulk-generate",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const grade = cleanValue(req.body?.grade);
      const formName = cleanValue(req.body?.form_name);
      const term = cleanOptionalValue(req.body?.term) || "Term One";
      const year = Number(req.body?.year || 0) || dayjs().year();
      const overwriteExisting = parseTruthy(req.body?.overwrite_existing);
      if (!grade && !formName) {
        return res.status(400).json({ error: "grade or form_name is required for bulk generation." });
      }

      const learningAreas = getAllCbcLearningAreas();
      let entriesCreated = 0;
      let materialsCreated = 0;
      for (const learningArea of learningAreas) {
        const mappingRows = await query(
          `SELECT strand, sub_strand
           FROM cbc_structure_mappings
           WHERE institution_id = ?
             AND learning_area = ?
             AND ((? IS NULL AND grade IS NULL) OR grade = ? OR grade IS NULL OR grade = '')
             AND ((? IS NULL AND form_name IS NULL) OR form_name = ? OR form_name IS NULL OR form_name = '')
           ORDER BY strand, sub_strand`,
          [req.user.institution_id, learningArea, grade || null, grade || null, formName || null, formName || null]
        );
        const suggestion =
          buildSuggestionFromMappings({ grade, formName, learningArea, mappings: mappingRows }) ||
          buildCbcSuggestion({ grade, formName, learningArea });
        const strands = Array.isArray(suggestion.strand_options) ? suggestion.strand_options : [];
        for (const strand of strands) {
          const subStrands = Array.isArray(suggestion.sub_strand_options_by_strand?.[strand])
            ? suggestion.sub_strand_options_by_strand[strand]
            : [];
          for (const subStrand of subStrands) {
            const existingEntries = await query(
              `SELECT id
               FROM cbc_curriculum_entries
               WHERE institution_id = ?
                 AND learning_area = ?
                 AND strand = ?
                 AND sub_strand = ?
                 AND ((? IS NULL AND grade IS NULL) OR grade = ?)
                 AND ((? IS NULL AND form_name IS NULL) OR form_name = ?)
               LIMIT 1`,
              [
                req.user.institution_id,
                learningArea,
                strand,
                subStrand,
                grade || null,
                grade || null,
                formName || null,
                formName || null
              ]
            );
            const notes = makeNotes({
              grade,
              formName,
              learningArea,
              strand,
              subStrand
            });
            if (existingEntries.length && overwriteExisting) {
              await query(
                `UPDATE cbc_curriculum_entries
                 SET specific_learning_outcomes = ?,
                     suggested_assessment_rubric = ?,
                     resources_reference = ?,
                     term = ?,
                     year = ?,
                     notes = ?,
                     updated_at = NOW()
                 WHERE id = ? AND institution_id = ?`,
                [
                  suggestion.learning_outcomes,
                  suggestion.assessment_rubric,
                  (suggestion.textbook_references || []).join("\n"),
                  term,
                  year,
                  notes,
                  existingEntries[0].id,
                  req.user.institution_id
                ]
              );
            } else if (!existingEntries.length) {
              await query(
                `INSERT INTO cbc_curriculum_entries
                  (institution_id, grade, form_name, learning_area, strand, sub_strand, specific_learning_outcomes, suggested_assessment_rubric, resources_reference, term, year, notes, created_by_user_id)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                  req.user.institution_id,
                  grade || null,
                  formName || null,
                  learningArea,
                  strand,
                  subStrand,
                  suggestion.learning_outcomes,
                  suggestion.assessment_rubric,
                  (suggestion.textbook_references || []).join("\n"),
                  term,
                  year,
                  notes,
                  req.user.id
                ]
              );
              entriesCreated += 1;
            }
            await query(
              `INSERT INTO teacher_resources
                (institution_id, teacher_profile_id, resource_type, title, description, grade, stream, term, strand, sub_strand, auto_generated, created_by_user_id)
               VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
              [
                req.user.institution_id,
                "CBC_AUTO_GENERATED_NOTES",
                `${learningArea} - ${strand} - ${subStrand}`,
                notes,
                grade || null,
                formName || null,
                term,
                strand,
                subStrand,
                req.user.id
              ]
            );
            materialsCreated += 1;
          }
        }
      }

      await auditLog(req.user, "BULK_GENERATE_CBC_LIBRARY", "cbc_curriculum_entries", null, {
        grade: grade || null,
        form_name: formName || null,
        learning_area_count: learningAreas.length,
        entries_created: entriesCreated,
        materials_created: materialsCreated,
        term,
        year
      });

      res.status(201).json({
        message: "CBC/CBE bulk generation completed.",
        learning_areas_processed: learningAreas.length,
        entries_created: entriesCreated,
        materials_created: materialsCreated
      });
    })
  );

  function parseCbcMappingCsv(csvText = "") {
    function splitCsvLine(line = "") {
      const cells = [];
      let current = "";
      let inQuotes = false;
      for (let i = 0; i < line.length; i += 1) {
        const ch = line[i];
        const next = line[i + 1];
        if (ch === "\"" && inQuotes && next === "\"") {
          current += "\"";
          i += 1;
          continue;
        }
        if (ch === "\"") {
          inQuotes = !inQuotes;
          continue;
        }
        if (ch === "," && !inQuotes) {
          cells.push(current.trim());
          current = "";
          continue;
        }
        current += ch;
      }
      cells.push(current.trim());
      return cells;
    }

    function normalizeCsvHeader(value = "") {
      return cleanValue(value || "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");
    }

    const lines = String(csvText || "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length <= 1) return [];
    const headerParts = splitCsvLine(lines[0]).map((item) => normalizeCsvHeader(item));
    const hasNamedColumns = headerParts.includes("learning_area") && headerParts.includes("strand");
    const rows = [];
    for (let index = 1; index < lines.length; index += 1) {
      const line = lines[index];
      const parts = splitCsvLine(line);
      if (!parts.length) continue;
      if (hasNamedColumns) {
        const row = {};
        headerParts.forEach((headerKey, idx) => {
          row[headerKey] = cleanValue(parts[idx] || "");
        });
        rows.push({
          action: cleanValue(row.action || "NEW").toUpperCase(),
          mapping_id: Number(row.mapping_id || 0) || null,
          curriculum_entry_id: Number(row.curriculum_entry_id || 0) || null,
          level_mode: cleanValue(row.level_mode || ""),
          grade: cleanValue(row.grade || ""),
          form_name: cleanValue(row.form_name || ""),
          learning_area: cleanValue(row.learning_area || ""),
          strand: cleanValue(row.strand || ""),
          strand_description: cleanValue(row.strand_description || ""),
          sub_strand: cleanValue(row.sub_strand || ""),
          sub_strand_description: cleanValue(row.sub_strand_description || ""),
          notes: cleanValue(row.notes || ""),
          source_label: cleanValue(row.source_label || "CSV Import")
        });
        continue;
      }
      if (parts.length < 3) continue;
      rows.push({
        action: "NEW",
        mapping_id: null,
        curriculum_entry_id: null,
        level_mode: "",
        learning_area: cleanValue(parts[0] || ""),
        strand: cleanValue(parts[1] || ""),
        sub_strand: cleanValue(parts[2] || ""),
        strand_description: "",
        sub_strand_description: "",
        notes: cleanValue(parts[3] || ""),
        grade: cleanValue(parts[4] || ""),
        form_name: cleanValue(parts[5] || ""),
        source_label: cleanValue(parts[6] || "CSV Import")
      });
    }
    return rows.filter((row) => row.learning_area && row.strand && row.sub_strand);
  }

  function buildMappingNotes({ strand_description, sub_strand_description, notes }) {
    const blocks = [];
    if (cleanValue(strand_description || "")) {
      blocks.push(`Strand Description: ${cleanValue(strand_description || "")}`);
    }
    if (cleanValue(sub_strand_description || "")) {
      blocks.push(`Sub-strand Description: ${cleanValue(sub_strand_description || "")}`);
    }
    if (cleanValue(notes || "")) {
      blocks.push(`Notes: ${cleanValue(notes || "")}`);
    }
    return blocks.join("\n");
  }

  function extractKicdNarrativeSection(notes = "", heading = "") {
    const source = String(notes || "");
    if (!source || !heading) return "";
    const escapedHeading = heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const sectionRegex = new RegExp(`${escapedHeading}:\\s*([\\s\\S]*?)(?:\\n\\n[A-Za-z ]+:|$)`, "i");
    const match = source.match(sectionRegex);
    return cleanOptionalValue(match?.[1] || "");
  }

  function csvCell(value) {
    const raw = String(value ?? "");
    if (!/[",\n]/.test(raw)) return raw;
    return `"${raw.replace(/"/g, "\"\"")}"`;
  }

  app.get(
    "/api/cbc/curriculum/structure-mappings/template",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (_, res) => {
      const levelOrder = [
        "PP2",
        "Grade 1",
        "Grade 2",
        "Grade 3",
        "Grade 4",
        "Grade 5",
        "Grade 6",
        "Grade 7",
        "Grade 8",
        "Grade 9",
        "Grade 10",
        "Grade 11",
        "Grade 12",
        "Form 3",
        "Form 4"
      ];
      const selectedLevels = new Set(levelOrder);
      const previewRows = [];
      for (const level of CBC_LEVELS) {
        const levelLearningAreas = [
          ...(Array.isArray(level.learningAreas) ? level.learningAreas : []),
          ...Object.values(level.pathways || {}).flatMap((areas) => (Array.isArray(areas) ? areas : []))
        ];
        const uniqueAreas = Array.from(new Set(levelLearningAreas.map((area) => cleanValue(area)).filter(Boolean)));
        const gradeList = Array.isArray(level.grades) ? level.grades : [];
        for (const gradeName of gradeList) {
          if (!selectedLevels.has(gradeName)) continue;
          for (const learningArea of uniqueAreas) {
            previewRows.push({
              action: "NEW",
              mapping_id: "",
              curriculum_entry_id: "",
              level_mode: gradeName.startsWith("Form ") ? "form" : "grade",
              grade: gradeName.startsWith("Form ") ? "" : gradeName,
              form_name: gradeName.startsWith("Form ") ? gradeName : "",
              learning_area: learningArea,
              strand: "",
              strand_description: "",
              sub_strand: "",
              sub_strand_description: "",
              notes: "",
              source_label: "KICD-CBC-IMPORT"
            });
          }
        }
      }
      const lines = [
        "action,mapping_id,curriculum_entry_id,level_mode,grade,form_name,learning_area,strand,strand_description,sub_strand,sub_strand_description,notes,source_label",
        "NEW,,,grade,Grade 7,,Social Studies,Human Rights,Main competency area narrative,Meaning of Rights,Sub-topic narrative,Teacher notes/past paper linkage,CSV Import",
        "EDIT,145,3201,grade,Grade 7,,Social Studies,Human Rights Updated,Updated strand details,Meaning of Rights Updated,Updated sub-strand details,Corrective note after review,CSV Import",
        ...previewRows.map((row) => [
          csvCell(row.action),
          csvCell(row.mapping_id),
          csvCell(row.curriculum_entry_id),
          csvCell(row.level_mode),
          csvCell(row.grade),
          csvCell(row.form_name),
          csvCell(row.learning_area),
          csvCell(row.strand),
          csvCell(row.strand_description),
          csvCell(row.sub_strand),
          csvCell(row.sub_strand_description),
          csvCell(row.notes),
          csvCell(row.source_label)
        ].join(","))
      ];
      const csv = lines.join("\n");
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", "attachment; filename=\"cbc-structure-mappings-template.csv\"");
      res.send(csv);
    })
  );

  app.get(
    "/api/cbc/curriculum/structure-mappings/template-doc",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (_, res) => {
      const docText = [
        "CBC/CBE STRAND-SUB-STRAND-NOTES TEMPLATE",
        "",
        "Instructions:",
        "1. Use action NEW for fresh rows and EDIT for correcting existing rows.",
        "2. mapping_id edits cbc_structure_mappings; curriculum_entry_id edits cbc_curriculum_entries.",
        "3. Fill one row per sub-strand per level + learning area.",
        "4. Supported levels in template: PP2, Grade 1-12, Form 3, Form 4.",
        "5. Fill strand_description and sub_strand_description to retain detailed narratives.",
        "",
        "CSV Columns:",
        "action,mapping_id,curriculum_entry_id,level_mode,grade,form_name,learning_area,strand,strand_description,sub_strand,sub_strand_description,notes,source_label",
        "",
        "Example:",
        "NEW,,,grade,Grade 8,,Pre-Technical Studies,Workshop Safety,Foundational safety standards,Safety Rules,Sub-strand scope and lesson aims,Include practical tasks and assessment notes,CSV Import",
        "EDIT,218,4402,form,,Form 4,Mathematics,Algebra,Corrected strand narrative,Quadratic Equations,Corrected sub-strand narrative,Updated after curriculum validation,CSV Import"
      ].join("\r\n");
      res.setHeader("Content-Type", "application/msword; charset=utf-8");
      res.setHeader("Content-Disposition", "attachment; filename=\"cbc-structure-mappings-template.doc\"");
      res.send(docText);
    })
  );

  app.post(
    "/api/cbc/curriculum/structure-mappings/import",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.CREATE),
    upload.single("file"),
    validateUploadedFiles({
      allowedMime: { "text/csv": true, "text/plain": true, "application/csv": true },
      undetectedMime: "text/plain",
      maxBytes: Number(process.env.CSV_IMPORT_MAX_BYTES || 5 * 1024 * 1024)
    }),
    asyncHandler(async (req, res) => {
      if (!req.file) {
        return res.status(400).json({ error: "CSV file is required." });
      }
      const csvText = fs.readFileSync(req.file.path, "utf8");
      const rows = parseCbcMappingCsv(csvText);
      if (!rows.length) {
        return res.status(400).json({ error: "No valid mapping rows found in CSV." });
      }
      let imported = 0;
      let updatedMappings = 0;
      let updatedCurriculum = 0;
      let createdCurriculum = 0;
      let skipped = 0;
      const skippedRows = [];
      for (const row of rows) {
        const action = cleanValue(row.action || "NEW").toUpperCase();
        const grade = cleanOptionalValue(row.grade);
        const formName = cleanOptionalValue(row.form_name);
        const mappingNotes = buildMappingNotes({
          strand_description: row.strand_description,
          sub_strand_description: row.sub_strand_description,
          notes: row.notes
        });
        if (action === "EDIT") {
          if (Number(row.mapping_id || 0) > 0) {
            const result = await query(
              `UPDATE cbc_structure_mappings
               SET learning_area = ?, strand = ?, sub_strand = ?, notes = ?, grade = ?, form_name = ?, source_label = ?, updated_at = NOW()
               WHERE id = ? AND institution_id = ?`,
              [
                cleanValue(row.learning_area),
                cleanValue(row.strand),
                cleanValue(row.sub_strand),
                cleanOptionalValue(mappingNotes),
                grade,
                formName,
                cleanOptionalValue(row.source_label) || "CSV Import",
                Number(row.mapping_id),
                req.user.institution_id
              ]
            );
            if (Number(result?.affectedRows || 0) > 0) {
              updatedMappings += 1;
            } else {
              skipped += 1;
              skippedRows.push({ row: row.mapping_id, reason: "Mapping ID not found for this institution." });
            }
          } else {
            skipped += 1;
            skippedRows.push({ row: "-", reason: "EDIT action requires mapping_id." });
          }
          if (Number(row.curriculum_entry_id || 0) > 0) {
            const result = await query(
              `UPDATE cbc_curriculum_entries
               SET learning_area = ?, strand = ?, sub_strand = ?, notes = ?, specific_learning_outcomes = ?, updated_at = NOW()
               WHERE id = ? AND institution_id = ?`,
              [
                cleanValue(row.learning_area),
                cleanValue(row.strand),
                cleanValue(row.sub_strand),
                cleanOptionalValue(mappingNotes),
                cleanOptionalValue(row.sub_strand_description || row.notes),
                Number(row.curriculum_entry_id),
                req.user.institution_id
              ]
            );
            if (Number(result?.affectedRows || 0) > 0) {
              updatedCurriculum += 1;
            } else {
              skipped += 1;
              skippedRows.push({ row: row.curriculum_entry_id, reason: "Curriculum entry ID not found for this institution." });
            }
          }
          // eslint-disable-next-line no-continue
          continue;
        }
        const mappingInsert = await query(
          `INSERT INTO cbc_structure_mappings
            (institution_id, learning_area, strand, sub_strand, notes, grade, form_name, source_label, created_by_user_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            req.user.institution_id,
            cleanValue(row.learning_area),
            cleanValue(row.strand),
            cleanValue(row.sub_strand),
            cleanOptionalValue(mappingNotes),
            grade,
            formName,
            cleanOptionalValue(row.source_label) || "CSV Import",
            req.user.id
          ]
        );
        if (Number(mappingInsert?.insertId || 0) > 0) imported += 1;
        if (grade || formName) {
          await query(
            `INSERT INTO cbc_curriculum_entries
              (institution_id, grade, form_name, learning_area, strand, sub_strand, specific_learning_outcomes, suggested_assessment_rubric, notes, term, year, created_by_user_id)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              req.user.institution_id,
              grade || formName || "Grade 7",
              formName,
              cleanValue(row.learning_area),
              cleanValue(row.strand),
              cleanValue(row.sub_strand),
              cleanOptionalValue(row.sub_strand_description || row.notes),
              cleanOptionalValue(row.strand_description),
              cleanOptionalValue(mappingNotes),
              "Term One",
              new Date().getFullYear(),
              req.user.id
            ]
          );
          createdCurriculum += 1;
        }
      }
      await auditLog(req.user, "IMPORT_CBC_STRUCTURE_MAPPINGS", "cbc_structure_mappings", null, {
        imported,
        updated_mappings: updatedMappings,
        updated_curriculum_entries: updatedCurriculum,
        created_curriculum_entries: createdCurriculum,
        skipped
      });
      res.status(201).json({
        message: "Structure mappings import processed.",
        imported_new_mappings: imported,
        updated_mappings: updatedMappings,
        updated_curriculum_entries: updatedCurriculum,
        created_curriculum_entries: createdCurriculum,
        skipped,
        skipped_rows: skippedRows.slice(0, 60)
      });
    })
  );

  app.post(
    "/api/cbc/curriculum/structure-mappings",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const learningArea = cleanValue(req.body?.learning_area);
      const strand = cleanValue(req.body?.strand);
      const subStrand = cleanValue(req.body?.sub_strand);
      const notes = cleanOptionalValue(req.body?.notes);
      const grade = cleanOptionalValue(req.body?.grade);
      const formName = cleanOptionalValue(req.body?.form_name);
      const sourceLabel = cleanOptionalValue(req.body?.source_label) || "Manual Correction";
      if (!learningArea || !strand || !subStrand) {
        return res.status(400).json({ error: "learning_area, strand and sub_strand are required." });
      }
      const result = await query(
        `INSERT INTO cbc_structure_mappings
          (institution_id, learning_area, strand, sub_strand, notes, grade, form_name, source_label, created_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [req.user.institution_id, learningArea, strand, subStrand, notes, grade, formName, sourceLabel, req.user.id]
      );
      await auditLog(req.user, "SAVE_CBC_STRUCTURE_MAPPING", "cbc_structure_mappings", result.insertId, {
        learning_area: learningArea,
        strand,
        sub_strand: subStrand,
        notes,
        grade,
        form_name: formName,
        source_label: sourceLabel
      });
      res.status(201).json({ id: result.insertId, message: "Structure mapping saved." });
    })
  );

  app.get(
    "/api/cbc/curriculum/structure-mappings",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.TEACHER]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const learningArea = cleanOptionalValue(req.query?.learning_area);
      const grade = cleanOptionalValue(req.query?.grade);
      const formName = cleanOptionalValue(req.query?.form_name);
      const whereParts = ["institution_id = ?"];
      const params = [req.user.institution_id];
      if (learningArea) {
        whereParts.push("learning_area = ?");
        params.push(learningArea);
      }
      if (grade) {
        whereParts.push("(grade = ? OR grade IS NULL OR grade = '')");
        params.push(grade);
      }
      if (formName) {
        whereParts.push("(form_name = ? OR form_name IS NULL OR form_name = '')");
        params.push(formName);
      }
      const rows = await query(
        `SELECT id, learning_area, strand, sub_strand, notes, grade, form_name, source_label, created_at, updated_at
         FROM cbc_structure_mappings
         WHERE ${whereParts.join(" AND ")}
         ORDER BY learning_area, strand, sub_strand
         LIMIT 1000`,
        params
      );
      res.json(rows);
    })
  );

  app.patch(
    "/api/cbc/curriculum/structure-mappings/:id(\\d+)",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.UPDATE),
    asyncHandler(async (req, res) => {
      const mappingId = Number(req.params.id);
      if (!mappingId) {
        return res.status(400).json({ error: "Valid mapping id is required." });
      }
      const data = pickFields(req.body || {}, ["strand", "sub_strand", "notes", "source_label", "grade", "form_name"]);
      const columns = Object.keys(data).filter((key) => cleanValue(data[key]) || data[key] === "");
      if (!columns.length) {
        return res.status(400).json({ error: "No mapping fields provided." });
      }
      await query(
        `UPDATE cbc_structure_mappings
         SET ${columns.map((column) => `${column} = ?`).join(", ")}, updated_at = NOW()
         WHERE id = ? AND institution_id = ?`,
        [...columns.map((column) => cleanOptionalValue(data[column])), mappingId, req.user.institution_id]
      );
      await auditLog(req.user, "UPDATE_CBC_STRUCTURE_MAPPING", "cbc_structure_mappings", mappingId, data);
      res.json({ message: "Structure mapping updated." });
    })
  );

  app.get(
    "/api/cbc/kicd/catalog",
    auth,
    enforceModuleAccess(MODULE_KEYS.CBC_CURRICULUM_EDITOR),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.TEACHER]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const includeLevels = Array.isArray(req.query?.include_levels)
        ? req.query.include_levels
        : cleanOptionalValue(req.query?.include_levels)
          ? String(req.query.include_levels).split(",")
          : [];
      const catalog = await fetchKicdCatalog({ includeLevels });
      res.json({
        available_levels: KICD_LEVEL_PAGES,
        ...catalog
      });
    })
  );

  app.post(
    "/api/cbc/kicd/import",
    auth,
    enforceModuleAccess(MODULE_KEYS.CBC_CURRICULUM_EDITOR),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const includeLevels = Array.isArray(req.body?.include_levels)
        ? req.body.include_levels
        : cleanOptionalValue(req.body?.include_levels)
          ? String(req.body.include_levels).split(",")
          : [];
      const replaceExisting = parseTruthy(req.body?.replace_existing);
      const maxDocuments = Math.min(Math.max(Number(req.body?.max_documents || 200), 1), 1000);
      const maxPagesPerDocument = Math.min(Math.max(Number(req.body?.max_pages_per_document || 200), 10), 1000);
      const upsertCurriculumEntries = parseTruthy(req.body?.upsert_curriculum_entries ?? true);
      const sourceLabel = "KICD_AUTO";

      const catalog = await fetchKicdCatalog({ includeLevels });
      const extracted = await extractKicdCurriculumFromCatalog(catalog, {
        max_documents: maxDocuments,
        max_pages_per_document: maxPagesPerDocument
      });
      const importedRows = Array.isArray(extracted.rows) ? extracted.rows : [];

      if (replaceExisting) {
        await query(
          `DELETE FROM cbc_structure_mappings
           WHERE institution_id = ? AND source_label = ?`,
          [req.user.institution_id, sourceLabel]
        );
      }

      const existingMappings = await query(
        `SELECT learning_area, strand, sub_strand, COALESCE(grade, '') grade, COALESCE(form_name, '') form_name
         FROM cbc_structure_mappings
         WHERE institution_id = ? AND source_label = ?`,
        [req.user.institution_id, sourceLabel]
      );
      const existingMappingKeys = new Set(
        existingMappings.map((row) => [
          cleanValue(row.learning_area).toLowerCase(),
          cleanValue(row.strand).toLowerCase(),
          cleanValue(row.sub_strand).toLowerCase(),
          cleanValue(row.grade).toLowerCase(),
          cleanValue(row.form_name).toLowerCase()
        ].join("::"))
      );

      let insertedMappings = 0;
      let skippedMappings = 0;
      for (const row of importedRows) {
        const grade = cleanOptionalValue(row.grade_label);
        const formName = null;
        const key = [
          cleanValue(row.learning_area).toLowerCase(),
          cleanValue(row.strand).toLowerCase(),
          cleanValue(row.sub_strand).toLowerCase(),
          cleanValue(grade).toLowerCase(),
          cleanValue(formName).toLowerCase()
        ].join("::");
        if (!replaceExisting && existingMappingKeys.has(key)) {
          skippedMappings += 1;
          // eslint-disable-next-line no-continue
          continue;
        }
        const notes = [
          row.learning_outcomes ? `Learning Outcomes:\n${row.learning_outcomes}` : "",
          row.learning_experiences ? `Learning Experiences:\n${row.learning_experiences}` : "",
          row.source_document ? `Source Document: ${row.source_document}` : "",
          row.source_preview_url ? `Source URL: ${row.source_preview_url}` : ""
        ].filter(Boolean).join("\n\n");
        await query(
          `INSERT INTO cbc_structure_mappings
            (institution_id, learning_area, strand, sub_strand, notes, grade, form_name, source_label, created_by_user_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            req.user.institution_id,
            cleanValue(row.learning_area),
            cleanValue(row.strand),
            cleanValue(row.sub_strand),
            cleanOptionalValue(notes),
            grade,
            formName,
            sourceLabel,
            req.user.id
          ]
        );
        existingMappingKeys.add(key);
        insertedMappings += 1;
      }

      let insertedCurriculumEntries = 0;
      let updatedCurriculumEntries = 0;
      if (upsertCurriculumEntries) {
        const existingEntries = await query(
          `SELECT id, COALESCE(grade, '') grade, COALESCE(form_name, '') form_name, learning_area, strand, sub_strand,
                  specific_learning_outcomes, learning_experiences, resources_reference
           FROM cbc_curriculum_entries
           WHERE institution_id = ?`,
          [req.user.institution_id]
        );
        const existingEntryMap = new Map(
          existingEntries.map((entry) => [
            [
              cleanValue(entry.grade).toLowerCase(),
              cleanValue(entry.form_name).toLowerCase(),
              cleanValue(entry.learning_area).toLowerCase(),
              cleanValue(entry.strand).toLowerCase(),
              cleanValue(entry.sub_strand).toLowerCase()
            ].join("::"),
            entry
          ])
        );

        for (const row of importedRows) {
          const grade = cleanOptionalValue(row.grade_label);
          const formName = null;
          const key = [
            cleanValue(grade).toLowerCase(),
            cleanValue(formName).toLowerCase(),
            cleanValue(row.learning_area).toLowerCase(),
            cleanValue(row.strand).toLowerCase(),
            cleanValue(row.sub_strand).toLowerCase()
          ].join("::");
          const sourceReference = cleanOptionalValue(row.source_preview_url);
          const existing = existingEntryMap.get(key);
          if (existing) {
            const nextOutcomes = replaceExisting
              ? cleanOptionalValue(row.learning_outcomes)
              : cleanOptionalValue(existing.specific_learning_outcomes || row.learning_outcomes);
            const nextExperiences = replaceExisting
              ? cleanOptionalValue(row.learning_experiences)
              : cleanOptionalValue(existing.learning_experiences || row.learning_experiences);
            const nextResources = replaceExisting
              ? sourceReference
              : cleanOptionalValue(existing.resources_reference || sourceReference);
            await query(
              `UPDATE cbc_curriculum_entries
               SET specific_learning_outcomes = COALESCE(?, specific_learning_outcomes),
                   learning_experiences = COALESCE(?, learning_experiences),
                   resources_reference = COALESCE(?, resources_reference),
                   updated_at = NOW()
               WHERE id = ?`,
              [nextOutcomes, nextExperiences, nextResources, existing.id]
            );
            updatedCurriculumEntries += 1;
          } else {
            await query(
              `INSERT INTO cbc_curriculum_entries
                (institution_id, grade, form_name, learning_area, strand, sub_strand, specific_learning_outcomes,
                 learning_experiences, resources_reference, created_by_user_id)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                req.user.institution_id,
                grade,
                formName,
                cleanValue(row.learning_area),
                cleanValue(row.strand),
                cleanValue(row.sub_strand),
                cleanOptionalValue(row.learning_outcomes),
                cleanOptionalValue(row.learning_experiences),
                sourceReference,
                req.user.id
              ]
            );
            insertedCurriculumEntries += 1;
          }
        }
      }

      await auditLog(req.user, "IMPORT_KICD_CURRICULUM", "cbc_structure_mappings", null, {
        include_levels: includeLevels,
        replace_existing: replaceExisting,
        max_documents: maxDocuments,
        max_pages_per_document: maxPagesPerDocument,
        scanned_document_count: extracted.scanned_document_count,
        unique_row_count: extracted.unique_row_count,
        inserted_mappings: insertedMappings,
        skipped_mappings: skippedMappings,
        inserted_curriculum_entries: insertedCurriculumEntries,
        updated_curriculum_entries: updatedCurriculumEntries
      });

      res.json({
        message: "KICD curriculum import completed.",
        include_levels: includeLevels,
        catalog_document_count: catalog.document_count,
        scanned_document_count: extracted.scanned_document_count,
        extracted_row_count: extracted.extracted_row_count,
        unique_row_count: extracted.unique_row_count,
        inserted_mappings: insertedMappings,
        skipped_mappings: skippedMappings,
        inserted_curriculum_entries: insertedCurriculumEntries,
        updated_curriculum_entries: updatedCurriculumEntries,
        document_summaries: extracted.document_summaries,
        level_errors: catalog.level_errors,
        document_errors: extracted.document_errors
      });
    })
  );

  app.post(
    "/api/cbc/curriculum/pretechnical-seed",
    auth,
    enforceModuleAccess(MODULE_KEYS.CBC_CURRICULUM_EDITOR),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const replaceExisting = parseTruthy(req.body?.replace_existing);
      const refreshDescriptions = parseTruthy(req.body?.refresh_descriptions ?? true);
      const sourceLabel = "PHOTO_JSS_CORE";
      const seedRows = getJuniorSecondaryCoreSeedRows();
      if (replaceExisting) {
        await query(
          `DELETE FROM cbc_structure_mappings
           WHERE institution_id = ? AND source_label = ?`,
          [req.user.institution_id, sourceLabel]
        );
      }
      const existingRows = await query(
        `SELECT learning_area, strand, sub_strand, COALESCE(grade, '') grade
         FROM cbc_structure_mappings
         WHERE institution_id = ? AND source_label = ?`,
        [req.user.institution_id, sourceLabel]
      );
      const existingKeys = new Set(
        existingRows.map((row) => [
          cleanValue(row.grade).toLowerCase(),
          cleanValue(row.learning_area).toLowerCase(),
          cleanValue(row.strand).toLowerCase(),
          cleanValue(row.sub_strand).toLowerCase()
        ].join("::"))
      );
      let insertedMappings = 0;
      let skippedMappings = 0;
      for (const row of seedRows) {
        const key = [
          cleanValue(row.grade).toLowerCase(),
          cleanValue(row.learning_area).toLowerCase(),
          cleanValue(row.strand).toLowerCase(),
          cleanValue(row.sub_strand).toLowerCase()
        ].join("::");
        if (!replaceExisting && existingKeys.has(key)) {
          skippedMappings += 1;
          // eslint-disable-next-line no-continue
          continue;
        }
        await query(
          `INSERT INTO cbc_structure_mappings
            (institution_id, learning_area, strand, sub_strand, notes, grade, form_name, source_label, created_by_user_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            req.user.institution_id,
            row.learning_area,
            row.strand,
            row.sub_strand,
            cleanOptionalValue(row.notes),
            cleanOptionalValue(row.grade),
            null,
            sourceLabel,
            req.user.id
          ]
        );
        existingKeys.add(key);
        insertedMappings += 1;
      }

      const existingEntries = await query(
        `SELECT id, COALESCE(grade, '') grade, learning_area, strand, sub_strand
         FROM cbc_curriculum_entries
         WHERE institution_id = ?`,
        [req.user.institution_id]
      );
      const existingEntryKeys = new Set(
        existingEntries.map((entry) => [
          cleanValue(entry.grade).toLowerCase(),
          cleanValue(entry.learning_area).toLowerCase(),
          cleanValue(entry.strand).toLowerCase(),
          cleanValue(entry.sub_strand).toLowerCase()
        ].join("::"))
      );
      let insertedCurriculumEntries = 0;
      let updatedCurriculumEntries = 0;
      let updatedMappings = 0;
      const existingEntryIdByKey = new Map(
        existingEntries.map((entry) => ([
          [
            cleanValue(entry.grade).toLowerCase(),
            cleanValue(entry.learning_area).toLowerCase(),
            cleanValue(entry.strand).toLowerCase(),
            cleanValue(entry.sub_strand).toLowerCase()
          ].join("::"),
          Number(entry.id || 0)
        ]))
      );
      for (const row of seedRows) {
        const key = [
          cleanValue(row.grade).toLowerCase(),
          cleanValue(row.learning_area).toLowerCase(),
          cleanValue(row.strand).toLowerCase(),
          cleanValue(row.sub_strand).toLowerCase()
        ].join("::");
        if (existingEntryKeys.has(key)) {
          if (refreshDescriptions) {
            const existingId = Number(existingEntryIdByKey.get(key) || 0);
            if (existingId) {
              await query(
                `UPDATE cbc_curriculum_entries
                 SET specific_learning_outcomes = COALESCE(NULLIF(?, ''), specific_learning_outcomes),
                     suggested_assessment_rubric = COALESCE(NULLIF(?, ''), suggested_assessment_rubric),
                     learning_experiences = COALESCE(NULLIF(?, ''), learning_experiences),
                     notes = COALESCE(NULLIF(?, ''), notes),
                     updated_at = NOW()
                 WHERE id = ? AND institution_id = ?`,
                [
                  cleanOptionalValue(row.sub_strand_description || row.specific_learning_outcomes),
                  cleanOptionalValue(row.strand_description),
                  cleanOptionalValue(row.learning_experiences),
                  cleanOptionalValue(row.notes),
                  existingId,
                  req.user.institution_id
                ]
              );
              updatedCurriculumEntries += 1;
            }
          }
          // eslint-disable-next-line no-continue
          continue;
        }
        await query(
          `INSERT INTO cbc_curriculum_entries
            (institution_id, grade, form_name, learning_area, strand, sub_strand, specific_learning_outcomes,
             suggested_assessment_rubric, learning_experiences, notes, created_by_user_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            req.user.institution_id,
            cleanOptionalValue(row.grade),
            null,
            row.learning_area,
            row.strand,
            row.sub_strand,
            cleanOptionalValue(row.sub_strand_description || row.specific_learning_outcomes),
            cleanOptionalValue(row.strand_description),
            cleanOptionalValue(row.learning_experiences),
            cleanOptionalValue(row.notes),
            req.user.id
          ]
        );
        existingEntryKeys.add(key);
        insertedCurriculumEntries += 1;
      }
      if (refreshDescriptions) {
        for (const row of seedRows) {
          const updateResult = await query(
            `UPDATE cbc_structure_mappings
             SET notes = COALESCE(NULLIF(?, ''), notes), updated_at = NOW()
             WHERE institution_id = ? AND source_label = ? AND grade = ? AND learning_area = ? AND strand = ? AND sub_strand = ?`,
            [
              cleanOptionalValue(row.notes),
              req.user.institution_id,
              sourceLabel,
              cleanOptionalValue(row.grade),
              row.learning_area,
              row.strand,
              row.sub_strand
            ]
          );
          if (Number(updateResult?.affectedRows || 0) > 0) {
            updatedMappings += 1;
          }
        }
      }

      await auditLog(req.user, "SEED_JSS_PRETECHNICAL_STRANDS", "cbc_structure_mappings", null, {
        source_label: sourceLabel,
        replace_existing: replaceExisting,
        refresh_descriptions: refreshDescriptions,
        inserted_mappings: insertedMappings,
        skipped_mappings: skippedMappings,
        inserted_curriculum_entries: insertedCurriculumEntries,
        updated_curriculum_entries: updatedCurriculumEntries,
        updated_mappings: updatedMappings
      });
      res.json({
        message: "Grade 7-9 Pre-Technical + Social Studies strands/sub-strands seeded successfully.",
        source_label: sourceLabel,
        inserted_mappings: insertedMappings,
        skipped_mappings: skippedMappings,
        inserted_curriculum_entries: insertedCurriculumEntries,
        updated_curriculum_entries: updatedCurriculumEntries,
        updated_mappings: updatedMappings
      });
    })
  );

  app.post(
    "/api/cbc/local-curriculum/import",
    auth,
    enforceModuleAccess(MODULE_KEYS.CBC_CURRICULUM_EDITOR),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const baseDirectory = cleanOptionalValue(req.body?.base_directory) || path.join(process.cwd(), "uploads", "curriculum-design");
      const replaceExisting = parseTruthy(req.body?.replace_existing);
      const upsertCurriculumEntries = parseTruthy(req.body?.upsert_curriculum_entries ?? true);
      const maxFiles = Math.min(Math.max(Number(req.body?.max_files || 500), 1), 5000);
      const sourceLabel = cleanOptionalValue(req.body?.source_label) || "LOCAL_CURRICULUM_PDF";

      const extracted = await importLocalCurriculumFromPdfDirectory({
        base_directory: baseDirectory,
        max_files: maxFiles
      });
      const importedRows = Array.isArray(extracted.rows) ? extracted.rows : [];

      if (replaceExisting) {
        await query(
          `DELETE FROM cbc_structure_mappings
           WHERE institution_id = ? AND source_label = ?`,
          [req.user.institution_id, sourceLabel]
        );
      }

      const existingMappings = await query(
        `SELECT learning_area, strand, sub_strand, COALESCE(grade, '') grade, COALESCE(form_name, '') form_name
         FROM cbc_structure_mappings
         WHERE institution_id = ? AND source_label = ?`,
        [req.user.institution_id, sourceLabel]
      );
      const existingMappingKeys = new Set(
        existingMappings.map((row) => [
          cleanValue(row.learning_area).toLowerCase(),
          cleanValue(row.strand).toLowerCase(),
          cleanValue(row.sub_strand).toLowerCase(),
          cleanValue(row.grade).toLowerCase(),
          cleanValue(row.form_name).toLowerCase()
        ].join("::"))
      );

      let insertedMappings = 0;
      let skippedMappings = 0;
      for (const row of importedRows) {
        const gradeOrForm = cleanValue(row.grade_label);
        const isForm = /^form\s+\d+/i.test(gradeOrForm);
        const grade = isForm ? null : cleanOptionalValue(gradeOrForm);
        const formName = isForm ? cleanOptionalValue(gradeOrForm) : null;
        const learningArea = cleanValue(row.learning_area);
        const strand = cleanValue(row.strand);
        const subStrand = cleanValue(row.sub_strand);
        if (!learningArea || !strand || !subStrand) {
          skippedMappings += 1;
          // eslint-disable-next-line no-continue
          continue;
        }
        const key = [
          learningArea.toLowerCase(),
          strand.toLowerCase(),
          subStrand.toLowerCase(),
          cleanValue(grade).toLowerCase(),
          cleanValue(formName).toLowerCase()
        ].join("::");
        if (!replaceExisting && existingMappingKeys.has(key)) {
          skippedMappings += 1;
          // eslint-disable-next-line no-continue
          continue;
        }
        const notes = [
          row.learning_outcomes ? `Learning Outcomes:\n${row.learning_outcomes}` : "",
          row.learning_experiences ? `Learning Experiences:\n${row.learning_experiences}` : "",
          row.pathway ? `Pathway: ${row.pathway}` : "",
          row.source_document ? `Source Document: ${row.source_document}` : "",
          row.source_file_path ? `Source File Path: ${row.source_file_path}` : ""
        ].filter(Boolean).join("\n\n");
        await query(
          `INSERT INTO cbc_structure_mappings
            (institution_id, learning_area, strand, sub_strand, notes, grade, form_name, source_label, created_by_user_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            req.user.institution_id,
            learningArea,
            strand,
            subStrand,
            cleanOptionalValue(notes),
            grade,
            formName,
            sourceLabel,
            req.user.id
          ]
        );
        existingMappingKeys.add(key);
        insertedMappings += 1;
      }

      let insertedCurriculumEntries = 0;
      let updatedCurriculumEntries = 0;
      if (upsertCurriculumEntries) {
        const existingEntries = await query(
          `SELECT id, COALESCE(grade, '') grade, COALESCE(form_name, '') form_name, learning_area, strand, sub_strand,
                  specific_learning_outcomes, learning_experiences, resources_reference
           FROM cbc_curriculum_entries
           WHERE institution_id = ?`,
          [req.user.institution_id]
        );
        const existingEntryMap = new Map(
          existingEntries.map((entry) => [
            [
              cleanValue(entry.grade).toLowerCase(),
              cleanValue(entry.form_name).toLowerCase(),
              cleanValue(entry.learning_area).toLowerCase(),
              cleanValue(entry.strand).toLowerCase(),
              cleanValue(entry.sub_strand).toLowerCase()
            ].join("::"),
            entry
          ])
        );

        for (const row of importedRows) {
          const gradeOrForm = cleanValue(row.grade_label);
          const isForm = /^form\s+\d+/i.test(gradeOrForm);
          const grade = isForm ? null : cleanOptionalValue(gradeOrForm);
          const formName = isForm ? cleanOptionalValue(gradeOrForm) : null;
          const learningArea = cleanValue(row.learning_area);
          const strand = cleanValue(row.strand);
          const subStrand = cleanValue(row.sub_strand);
          if (!learningArea || !strand || !subStrand) {
            // eslint-disable-next-line no-continue
            continue;
          }
          const key = [
            cleanValue(grade).toLowerCase(),
            cleanValue(formName).toLowerCase(),
            learningArea.toLowerCase(),
            strand.toLowerCase(),
            subStrand.toLowerCase()
          ].join("::");
          const sourceReference = cleanOptionalValue(row.source_file_path || row.source_document);
          const existing = existingEntryMap.get(key);
          if (existing) {
            const nextOutcomes = replaceExisting
              ? cleanOptionalValue(row.learning_outcomes)
              : cleanOptionalValue(existing.specific_learning_outcomes || row.learning_outcomes);
            const nextExperiences = replaceExisting
              ? cleanOptionalValue(row.learning_experiences)
              : cleanOptionalValue(existing.learning_experiences || row.learning_experiences);
            const nextResources = replaceExisting
              ? sourceReference
              : cleanOptionalValue(existing.resources_reference || sourceReference);
            await query(
              `UPDATE cbc_curriculum_entries
               SET specific_learning_outcomes = COALESCE(?, specific_learning_outcomes),
                   learning_experiences = COALESCE(?, learning_experiences),
                   resources_reference = COALESCE(?, resources_reference),
                   updated_at = NOW()
               WHERE id = ?`,
              [nextOutcomes, nextExperiences, nextResources, existing.id]
            );
            updatedCurriculumEntries += 1;
          } else {
            await query(
              `INSERT INTO cbc_curriculum_entries
                (institution_id, grade, form_name, learning_area, strand, sub_strand, specific_learning_outcomes,
                 learning_experiences, resources_reference, created_by_user_id)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                req.user.institution_id,
                grade,
                formName,
                learningArea,
                strand,
                subStrand,
                cleanOptionalValue(row.learning_outcomes),
                cleanOptionalValue(row.learning_experiences),
                sourceReference,
                req.user.id
              ]
            );
            insertedCurriculumEntries += 1;
          }
        }
      }

      await auditLog(req.user, "IMPORT_LOCAL_CURRICULUM_PDF", "cbc_structure_mappings", null, {
        base_directory: extracted.base_directory,
        replace_existing: replaceExisting,
        source_label: sourceLabel,
        max_files: maxFiles,
        scanned_file_count: extracted.scanned_file_count,
        parsed_file_count: extracted.parsed_file_count,
        unique_row_count: extracted.unique_row_count,
        inserted_mappings: insertedMappings,
        skipped_mappings: skippedMappings,
        inserted_curriculum_entries: insertedCurriculumEntries,
        updated_curriculum_entries: updatedCurriculumEntries
      });

      res.json({
        message: "Local curriculum PDF import completed.",
        base_directory: extracted.base_directory,
        source_label: sourceLabel,
        scanned_file_count: extracted.scanned_file_count,
        parsed_file_count: extracted.parsed_file_count,
        extracted_row_count: extracted.extracted_row_count,
        unique_row_count: extracted.unique_row_count,
        inserted_mappings: insertedMappings,
        skipped_mappings: skippedMappings,
        inserted_curriculum_entries: insertedCurriculumEntries,
        updated_curriculum_entries: updatedCurriculumEntries,
        file_summaries: extracted.file_summaries,
        file_errors: extracted.file_errors
      });
    })
  );

  app.get(
    "/api/cbc/kicd/export/csv",
    auth,
    enforceModuleAccess(MODULE_KEYS.CBC_CURRICULUM_EDITOR),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.TEACHER]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const sourceLabel = cleanOptionalValue(req.query?.source_label) || "KICD_AUTO";
      const rows = await query(
        `SELECT learning_area, strand, sub_strand, notes, COALESCE(grade, '') grade, COALESCE(form_name, '') form_name,
                source_label, created_at, updated_at
         FROM cbc_structure_mappings
         WHERE institution_id = ?
           AND (? = '*' OR source_label = ?)
         ORDER BY learning_area, strand, sub_strand`,
        [req.user.institution_id, sourceLabel, sourceLabel]
      );
      const header = [
        "grade",
        "form_name",
        "learning_area",
        "strand",
        "sub_strand",
        "learning_outcomes",
        "learning_experiences",
        "notes",
        "source_label",
        "created_at",
        "updated_at"
      ];
      const csv = [
        header.join(","),
        ...rows.map((row) =>
          [
            row.grade || "",
            row.form_name || "",
            row.learning_area || "",
            row.strand || "",
            row.sub_strand || "",
            extractKicdNarrativeSection(row.notes, "Learning Outcomes"),
            extractKicdNarrativeSection(row.notes, "Learning Experiences"),
            row.notes || "",
            row.source_label || "",
            row.created_at ? new Date(row.created_at).toISOString() : "",
            row.updated_at ? new Date(row.updated_at).toISOString() : ""
          ].map(csvCell).join(",")
        )
      ].join("\n");
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", "attachment; filename=\"kicd-curriculum-structure.csv\"");
      res.send(csv);
    })
  );

  app.get(
    "/api/cbc/kicd/export/excel",
    auth,
    enforceModuleAccess(MODULE_KEYS.CBC_CURRICULUM_EDITOR),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.TEACHER]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const sourceLabel = cleanOptionalValue(req.query?.source_label) || "KICD_AUTO";
      const rows = await query(
        `SELECT learning_area, strand, sub_strand, notes, COALESCE(grade, '') grade, COALESCE(form_name, '') form_name,
                source_label, created_at, updated_at
         FROM cbc_structure_mappings
         WHERE institution_id = ?
           AND (? = '*' OR source_label = ?)
         ORDER BY learning_area, strand, sub_strand`,
        [req.user.institution_id, sourceLabel, sourceLabel]
      );
      const headers = [
        "Grade",
        "Form",
        "Learning Area",
        "Strand",
        "Sub-Strand",
        "Learning Outcomes",
        "Learning Experiences",
        "Notes",
        "Source Label",
        "Created At",
        "Updated At"
      ];
      const dataRows = rows.map((row) => [
        row.grade || "",
        row.form_name || "",
        row.learning_area || "",
        row.strand || "",
        row.sub_strand || "",
        extractKicdNarrativeSection(row.notes, "Learning Outcomes"),
        extractKicdNarrativeSection(row.notes, "Learning Experiences"),
        row.notes || "",
        row.source_label || "",
        row.created_at ? new Date(row.created_at).toISOString() : "",
        row.updated_at ? new Date(row.updated_at).toISOString() : ""
      ]);
      await sendSimpleExcel(res, "kicd-curriculum-structure", headers, dataRows);
    })
  );

  function extractNumericToken(rawValue = "") {
    const match = String(rawValue || "").match(/(\d+(?:\.\d+)?)/);
    if (!match) return null;
    const parsed = Number(match[1]);
    return Number.isFinite(parsed) ? parsed : null;
  }

  function extractLevelNumber(rawLevel = "") {
    const match = String(rawLevel || "").match(/(?:grade|form)\s*(\d+)/i);
    if (match) return Number(match[1]);
    const direct = String(rawLevel || "").match(/(\d+)/);
    if (!direct) return null;
    const parsed = Number(direct[1]);
    return Number.isFinite(parsed) ? parsed : null;
  }

  function classifyLevelTrack(rawLevel = "") {
    const normalized = cleanValue(rawLevel || "").toLowerCase();
    if (!normalized) return "unknown";
    if (normalized.startsWith("pp")) return "pre-primary";
    if (normalized.startsWith("form")) return "senior-secondary";
    if (normalized.startsWith("grade")) {
      const num = extractLevelNumber(normalized);
      if (!Number.isFinite(num)) return "unknown";
      if (num <= 3) return "lower-primary";
      if (num <= 6) return "upper-primary";
      if (num <= 9) return "junior-secondary";
      return "senior-secondary";
    }
    return "unknown";
  }

  function baseLevelByTrack(track = "unknown") {
    if (track === "pre-primary") return 1;
    if (track === "lower-primary") return 1;
    if (track === "upper-primary") return 4;
    if (track === "junior-secondary") return 7;
    if (track === "senior-secondary") return 3;
    return null;
  }

  function resolveLevelSelectionCriteria({ grade = "", formName = "" } = {}) {
    const selectedLabel = cleanValue(grade || formName || "");
    const track = classifyLevelTrack(selectedLabel);
    const levelNumber = extractLevelNumber(selectedLabel);
    const baseLevel = baseLevelByTrack(track);
    return {
      selected_label: selectedLabel,
      track,
      level_number: Number.isFinite(levelNumber) ? levelNumber : null,
      base_level: Number.isFinite(baseLevel) ? baseLevel : null
    };
  }

  function rowWithinSelectedLevelRange({ row, criteria }) {
    if (!criteria || !criteria.selected_label) return true;
    const rowLabel = cleanValue(row?.grade || row?.form_name || "");
    if (!rowLabel) return true;
    const rowTrack = classifyLevelTrack(rowLabel);
    if (criteria.track !== "unknown" && rowTrack !== "unknown" && rowTrack !== criteria.track) {
      return false;
    }
    const rowLevel = extractLevelNumber(rowLabel);
    if (criteria.level_number === null || rowLevel === null) {
      return cleanValue(rowLabel) === criteria.selected_label;
    }
    if (criteria.base_level !== null) {
      return rowLevel >= criteria.base_level && rowLevel <= criteria.level_number;
    }
    return rowLevel <= criteria.level_number;
  }

  function rowWithinExamCoverage({ row, selectedStrands = [], selectedSubStrands = [] }) {
    if (!strandsEditorSvc.rowMatchesSelectedStrands(row?.strand, selectedStrands)) return false;
    if (!strandsEditorSvc.rowMatchesSelectedSubStrands(row?.sub_strand, selectedSubStrands)) return false;
    return true;
  }

  function examPaperHash32(str) {
    let h = 2166136261 >>> 0;
    const s = String(str || "");
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function examPaperMulberry32(a) {
    return function exMul() {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function examPaperShuffle(items, rng) {
    const arr = Array.isArray(items) ? items.slice() : [];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function examPaperSplitSentences(text) {
    return String(text || "")
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 18);
  }

  /** Labels used only for curriculum tagging â€” must not leak into learner-facing questions */
  function examPaperRefNeedles(ref = {}) {
    const out = [];
    [ref?.strand, ref?.sub_strand].forEach((x) => {
      const v = cleanOptionalValue(x);
      if (v.length > 2) out.push(v);
    });
    return out;
  }

  function examPaperSentenceLooksLikeCatalogHeading(s) {
    const t = String(s || "").trim();
    if (!t) return true;
    if (/^strand\s*[:.]?$/i.test(t) || /^sub[-\s]?strand\s*[:.]?$/i.test(t)) return true;
    if (/^strand\s+description\b/i.test(t) || /^sub[-\s]?strand\s+description\b/i.test(t)) return true;
    if (/^description\s*[:(]/i.test(t)) return true;
    if (/^learning\s+outcomes?\b/i.test(t) && t.length < 100) return true;
    const headNum = /^\s*\d+(?:\.\d+)+\s+/.exec(t);
    if (headNum && t.length < 95) return true;
    return false;
  }

  function examPaperStripStrandNoise(text, ref = {}) {
    let t = String(text || "").replace(/\s+/g, " ").trim();
    if (!t) return "";
    examPaperRefNeedles(ref).forEach((needle) => {
      if (needle.length < 3) return;
      const esc = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      t = t.replace(new RegExp(esc, "gi"), " ").replace(/\s{2,}/g, " ").trim();
    });
    t = t.replace(/^\s*(?:strand|sub[-\s]?strand)\s*(?:description)?\s*[:.\-]\s*/i, "").trim();
    t = t.replace(/^\s*\d+(?:\.\d+)+\s+/, "").trim();
    return t.replace(/^[,;:)Â»"'â€œâ€]+/, "").trim();
  }

  /** Stem source: teaching notes / experiences only â€” avoids pasting sub-strand description lines */
  function examPaperStemContentPool(ref) {
    const merged = `${cleanOptionalValue(ref?.notes)} ${cleanOptionalValue(ref?.learning_experiences)}`;
    return examPaperSplitSentences(merged)
      .map((s) => examPaperStripStrandNoise(s, ref))
      .filter((s) => s.length > 24 && !examPaperSentenceLooksLikeCatalogHeading(s));
  }

  function examPaperSubjectKind(learningArea = "") {
    const s = cleanValue(learningArea).toLowerCase();
    if (s.includes("pre-technical")) return "pretechnical";
    if (s.includes("social studies")) return "social";
    return "general";
  }

  function examPaperDistractorBank(kind) {
    if (kind === "social") {
      return [
        "It narrows the idea to unrelated entertainment examples only.",
        "It ignores how environment and human activities influence each other.",
        "It assumes every community had identical historical experiences.",
        "It claims geography is only about naming places without processes.",
        "It suggests resources have no link to settlement or livelihoods."
      ];
    }
    if (kind === "pretechnical") {
      return [
        "It confuses workshop measurement with decorating finished work only.",
        "It suggests tools may be used without standard safety procedures.",
        "It mixes up marking-out tools with driving/fastening tools.",
        "It assumes material choice can ignore strength and task demands.",
        "It implies maintenance is unnecessary if the tool looks clean."
      ];
    }
    return [
      "It misstates a key relationship required by the CBC learning outcome.",
      "It selects an idea that contradicts basic definitions in the learning area.",
      "It applies a concept from an unrelated context.",
      "It overgeneralises one example to all cases."
    ];
  }

  function examPaperBuildDistractors({ kind, correctText, rng }) {
    const c = String(correctText || "").toLowerCase();
    const bank = examPaperShuffle(examPaperDistractorBank(kind), rng);
    const out = [];
    for (const line of bank) {
      if (!line) continue;
      if (line.toLowerCase() === c) continue;
      if (out.includes(line)) continue;
      out.push(line);
      if (out.length >= 3) break;
    }
    while (out.length < 3) {
      out.push(`It incorrectly states a core fact about the topic (${out.length + 1}).`);
    }
    return out.slice(0, 3);
  }

  function examPaperCorrectFromRef(ref, rng) {
    const merged = `${cleanOptionalValue(ref?.notes)} ${cleanOptionalValue(ref?.specific_learning_outcomes)}`;
    const pool = examPaperSplitSentences(merged)
      .map((s) => examPaperStripStrandNoise(s, ref))
      .filter((s) => s.length > 14 && !examPaperSentenceLooksLikeCatalogHeading(s));
    if (pool.length) {
      return pool[Math.floor(rng() * pool.length)].slice(0, 150);
    }
    return "It demonstrates accurate knowledge, correct reasoning, and CBC-aligned application for this topic.".slice(0, 150);
  }

  function examPaperStemSocialStudies(ref, snippet, learningArea, rng) {
    const pool = examPaperStemContentPool(ref);
    const area = cleanValue(learningArea);
    const leads = [
      "Which statement is most accurate?",
      "Choose the best answer from the alternatives given.",
      "Which option reflects sound reasoning for this topic?",
      "Identify the alternative that completes the idea correctly.",
      "Select the option that best fits the Citizenship / Social Studies context."
    ];
    if (pool.length && rng() > 0.12) {
      const pick = pool[Math.floor(rng() * pool.length)].replace(/\s+/g, " ").trim().slice(0, 210);
      const head = leads[Math.floor(rng() * leads.length)];
      return `${head}\nSupporting text: ${pick}`;
    }
    if (snippet && rng() > 0.28) {
      const s = examPaperStripStrandNoise(String(snippet).replace(/\s+/g, " ").trim().slice(0, 210), ref);
      if (s.length > 40) {
        return `${leads[Math.floor(rng() * leads.length)]}\nSituation: ${s}`;
      }
    }
    const fillers = [
      `Which alternative best describes learners' civic responsibility linked to themes in ${area}?`,
      `Which response shows careful use of geography and environment concepts in ${area}?`,
      `Identify the statement that respects rights, culture, and participation in society.`,
      `Choose the conclusion that fits historical or community evidence as taught in ${area}.`,
      `Which answer shows the safest way to handle a resource or conflict scenario?`
    ];
    return fillers[Math.floor(rng() * fillers.length)];
  }

  function examPaperStemFromRef(ref, snippet, learningArea, qn, rng, kind) {
    if (kind === "social") {
      return examPaperStemSocialStudies(ref, snippet, learningArea, rng);
    }
    const pool = examPaperStemContentPool(ref);
    const area = cleanValue(learningArea);
    if (pool.length && rng() > 0.22) {
      const pick = pool[Math.floor(rng() * pool.length)].slice(0, 220);
      return `Read the statement below and choose the most accurate option.\n"${pick}"`;
    }
    if (snippet && rng() > 0.35) {
      const s = examPaperStripStrandNoise(String(snippet).replace(/\s+/g, " ").trim().slice(0, 220), ref);
      if (s.length > 35) {
        return `Study the scenario and choose the best answer.\nScenario: ${s}`;
      }
    }
    if (kind === "pretechnical") {
      return `Choose the option that demonstrates correct understanding for safe workshop practice and materials use.`;
    }
    return `Which statement aligns best with the ideas covered in ${area}?`;
  }

  function normalizeQuestionBankMcqForExam(mcqPayload) {
    let payload = mcqPayload;
    if (payload === null || payload === undefined || payload === "") {
      return null;
    }
    if (typeof payload === "string") {
      try {
        payload = JSON.parse(payload);
      } catch (_) {
        return null;
      }
    }
    if (!payload || typeof payload !== "object") {
      return null;
    }
    const letters = ["A", "B", "C", "D"];
    const answerGuess = cleanValue(payload.answer ?? payload.correct_answer ?? payload.key ?? "");
    let answerLetter = letters.includes(answerGuess.slice(0, 1).toUpperCase())
      ? answerGuess.slice(0, 1).toUpperCase()
      : "";

    let rawItems = [];
    if (Array.isArray(payload.options)) rawItems = payload.options;
    else if (Array.isArray(payload.choices)) rawItems = payload.choices;
    const tuples = [];
    rawItems.forEach((entry) => {
      if (typeof entry === "string") {
        const textLine = cleanValue(entry);
        if (textLine) {
          tuples.push({ letter: "", text: textLine });
        }
        return;
      }
      if (!entry || typeof entry !== "object") return;
      const labelRaw = entry.label ?? entry.Letter ?? entry.letter ?? entry.key ?? "";
      const labelLetter = letters.includes(String(labelRaw).trim().toUpperCase().slice(0, 1))
        ? String(labelRaw).trim().toUpperCase().slice(0, 1)
        : "";
      const text = cleanValue(
        entry.text ?? entry.body ?? entry.value ?? entry.choice ?? entry.answer ?? entry.answer_text ?? ""
      );
      if (!text) return;
      tuples.push({ letter: labelLetter || "", text });
    });

    if (tuples.length >= 4 && tuples.every((item) => item.text && !item.letter)) {
      tuples.splice(4);
      tuples.forEach((item, idx) => {
        item.letter = letters[idx];
      });
    }

    if (tuples.length < 4 && rawItems.length >= 4) {
      tuples.length = 0;
      rawItems.slice(0, 8).forEach((entry, idx) => {
        if (idx > 3) return;
        const text =
          typeof entry === "string"
            ? cleanValue(entry)
            : cleanValue(
                entry?.text ?? entry?.body ?? entry?.value ?? entry?.choice ?? entry?.answer ?? entry?.answer_text ?? ""
              );
        if (!text) return;
        tuples.push({ letter: letters[idx], text });
      });
    }

    if (tuples.length < 4) {
      return null;
    }

    tuples.splice(4);
    const normalized = tuples.map((item, idx) => ({
      letter: letters.includes(item.letter) ? item.letter : letters[idx],
      text: cleanValue(item.text).slice(0, 780)
    }));
    const labelSet = new Set(normalized.map((t) => t.letter));
    if (labelSet.size !== 4) {
      normalized.forEach((item, idx) => {
        item.letter = letters[idx];
      });
    }

    if (!answerLetter && Number.isFinite(Number(payload.correct_index))) {
      const idx = Math.floor(Number(payload.correct_index));
      if (idx >= 0 && idx <= 3) {
        answerLetter = letters[idx];
      }
    }

    if (!answerLetter) {
      return null;
    }
    const hasAnswer = normalized.some((item) => item.letter === answerLetter && item.text);
    if (!hasAnswer) {
      return null;
    }

    return {
      tuples: normalized,
      answerLetter
    };
  }

  function examPaperQuestionBankGradeMatchesRow(row, grade, form) {
    const value = cleanOptionalValue(row?.grade_or_form || "");
    if (!value) return true;
    if (grade && value === grade) return true;
    if (form && value === form) return true;
    return false;
  }

  function examPaperQuestionBankCoverageMatchesRow(row, selectedStrands, selectedSubStrands) {
    if (!Array.isArray(selectedStrands) || !selectedStrands.length) {
      return true;
    }
    const strandVal = cleanValue(row?.strand || "");
    if (!strandVal) {
      return true;
    }
    if (!selectedStrands.includes(strandVal)) {
      return false;
    }
    if (!Array.isArray(selectedSubStrands) || !selectedSubStrands.length) {
      return true;
    }
    const subVal = cleanValue(row?.sub_strand || "");
    if (!subVal) {
      return true;
    }
    return selectedSubStrands.includes(subVal);
  }

  function examPaperQuestionBankStatusAllowed(statusRaw) {
    const normalized = cleanValue(statusRaw || "DRAFT").toUpperCase();
    const blocked = new Set(["ARCHIVED", "VOID", "DISABLED"]);
    return !blocked.has(normalized);
  }

  function examPaperEmitBankMcqCandidate({
    bankRow,
    stemOverrideText,
    ref,
    learningArea,
    startNumber,
    oneMarkEach,
    indentOptions,
    kind,
    rng,
    onConsumed,
    snippet
  }) {
    const normalized = normalizeQuestionBankMcqForExam(bankRow?.mcq_json);
    if (!normalized) return null;

    let stemSeed = "";
    if (stemOverrideText && String(stemOverrideText).trim().length > 12) {
      stemSeed = String(stemOverrideText).replace(/\s+/g, " ").trim();
    } else if (cleanValue(bankRow?.stem_text || "")) {
      stemSeed = String(bankRow.stem_text).replace(/\s+/g, " ").trim();
    } else if (snippet) {
      stemSeed = snippet.slice(0, 240);
    } else {
      stemSeed = `Using ${cleanValue(learningArea)} curriculum ideas, evaluate the prompts below carefully.`;
    }

    let stemCore = examPaperStripStrandNoise(stemSeed, ref || {}).trim();
    if (!stemCore || stemCore.length < 6) {
      return null;
    }
    void kind;

    const choices = normalized.tuples.map((item) => ({
      txt: item.text,
      ok: item.letter === normalized.answerLetter
    }));
    if (choices.filter((choice) => choice.ok).length !== 1) {
      return null;
    }

    const shuffled = examPaperShuffle(choices, rng).slice(0, 4);
    const letters = ["A", "B", "C", "D"];
    const labeled = shuffled.map((choice, idx) => ({ ...choice, L: letters[idx] }));

    const answer = labeled.find((choice) => choice.ok)?.L || "A";
    const lines = [];

    const markNote = oneMarkEach ? " (1 mark)" : "";
    if (oneMarkEach) {
      const stemParts = String(stemCore || "")
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
      const opening = stemParts.length ? stemParts[0] : stemCore || "Select the most accurate option.";
      lines.push(`${startNumber}.${markNote} ${opening}`.trim());
      for (let pi = 1; pi < stemParts.length; pi += 1) {
        lines.push(`         ${stemParts[pi]}`);
      }
    } else {
      lines.push(`${startNumber}. ${stemCore}`);
    }

    const optPad = oneMarkEach ? "         " : indentOptions;
    labeled.forEach((option) => {
      lines.push(`${optPad}${option.L}. ${option.txt}`);
    });
    lines.push("");

    if (typeof onConsumed === "function") {
      try {
        onConsumed();
      } catch (_) {}
    }

    return { linesFragment: lines, answerKeyFragment: `${startNumber}:${answer}` };
  }

  function examPaperBuildMcqBlock({
    count,
    startNumber,
    referenceRows,
    learningArea,
    materialSnippets,
    seedKey,
    kind,
    oneMarkEach = false,
    indentOptions = "   ",
    stemOverrides,
    examBankConsume = null
  }) {
    const refs =
      Array.isArray(referenceRows) && referenceRows.length
        ? referenceRows
        : [{ strand: learningArea, sub_strand: "", notes: "", specific_learning_outcomes: "" }];
    const snippets = Array.isArray(materialSnippets) ? materialSnippets.filter(Boolean) : [];
    const seed = examPaperHash32(`${seedKey}|mcq|${cleanValue(learningArea)}|${count}|${startNumber}`);
    const rng = examPaperMulberry32(seed);
    const lines = [];
    const keyLines = [];
    const consumeBankCandidate =
      examBankConsume && typeof examBankConsume.next === "function" ? examBankConsume.next.bind(examBankConsume) : null;
    const acknowledgeConsumed =
      examBankConsume && typeof examBankConsume.onConsumed === "function"
        ? examBankConsume.onConsumed.bind(examBankConsume)
        : () => {};
    let probeBudget = Math.max(count * 6, 30);
    for (let i = 0; i < count; i++) {
      const ref = refs[i % refs.length];
      const snip = snippets.length
        ? examPaperStripStrandNoise(String(snippets[i % snippets.length] || "").replace(/\s+/g, " "), ref).trim()
        : "";
      const stemOverrideSeed =
        Array.isArray(stemOverrides) && stemOverrides[i] && String(stemOverrides[i]).trim().length > 12
          ? String(stemOverrides[i]).trim()
          : "";

      let bankEmitted = false;
      while (!bankEmitted && consumeBankCandidate && probeBudget > 0) {
        probeBudget -= 1;
        const bankRowCandidate = consumeBankCandidate();
        if (!bankRowCandidate) {
          break;
        }
        const bankBundle = examPaperEmitBankMcqCandidate({
          bankRow: bankRowCandidate,
          stemOverrideText: stemOverrideSeed,
          ref,
          learningArea,
          startNumber: startNumber + i,
          oneMarkEach,
          indentOptions,
          kind,
          rng,
          onConsumed: acknowledgeConsumed,
          snippet: snip
        });
        if (bankBundle?.linesFragment?.length && bankBundle.answerKeyFragment) {
          lines.push(...bankBundle.linesFragment);
          keyLines.push(bankBundle.answerKeyFragment);
          bankEmitted = true;
          break;
        }
      }

      if (bankEmitted) {
        continue;
      }

      const stem =
        stemOverrideSeed && stemOverrideSeed.length > 12
          ? examPaperStripStrandNoise(stemOverrideSeed.replace(/\s+/g, " ").trim(), ref).trim()
          : examPaperStemFromRef(ref, snip, learningArea, startNumber + i, rng, kind);
      const correct = examPaperCorrectFromRef(ref, rng);
      const wrong = examPaperBuildDistractors({ kind, correctText: correct, rng });
      const options = examPaperShuffle(
        [{ txt: correct, ok: true }, ...wrong.map((txt) => ({ txt, ok: false }))],
        rng
      );
      const letters = ["A", "B", "C", "D"];
      const labeled = options.slice(0, 4).map((o, idx) => ({ ...o, L: letters[idx] }));
      const answer = labeled.find((x) => x.ok)?.L || "A";
      keyLines.push(`${startNumber + i}:${answer}`);
      const markNote = oneMarkEach ? " (1 mark)" : "";
      if (oneMarkEach) {
        const stemParts = String(stem || "").split("\n").map((s) => s.trim()).filter(Boolean);
        const opening = stemParts.length ? stemParts[0] : "Select the most accurate option.";
        lines.push(`${startNumber + i}.${markNote} ${opening}`.trim());
        for (let pi = 1; pi < stemParts.length; pi += 1) {
          lines.push(`         ${stemParts[pi]}`);
        }
      } else {
        lines.push(`${startNumber + i}. ${stem}`);
      }
      const optPad = oneMarkEach ? "         " : indentOptions;
      labeled.forEach((o) => {
        lines.push(`${optPad}${o.L}. ${o.txt}`);
      });
      lines.push("");
    }
    return { lines, keyLines };
  }

  function examPaperDistributeMarks(total, parts, rng) {
    const n = Math.max(1, Number(parts) || 1);
    const t = Math.max(Number(total) || 0, 1);
    const base = Math.floor(t / n);
    let rem = t - base * n;
    const marks = Array(n).fill(base);
    let i = 0;
    while (rem > 0) {
      marks[i % n] += 1;
      rem -= 1;
      i += 1;
    }
    return examPaperShuffle(marks.map((m) => Math.max(1, m)), rng);
  }

  function examPaperStructuredSectionLines({
    startNumber,
    totalMarks,
    questionCount,
    referenceRows,
    learningArea,
    seedKey,
    examBankConsumeStructured = null
  }) {
    const refs =
      Array.isArray(referenceRows) && referenceRows.length
        ? referenceRows
        : [{ strand: learningArea, sub_strand: "", notes: "", specific_learning_outcomes: "" }];
    const rng = examPaperMulberry32(examPaperHash32(`${seedKey}|struct|${totalMarks}|${questionCount}`));
    const marksEach = examPaperDistributeMarks(totalMarks, questionCount, rng);
    const verbs = ["Explain", "Outline", "Describe", "Analyze", "Evaluate", "Justify"];
    const lines = ["*Answer ALL questions in this section.*", ""];
    const area = cleanValue(learningArea);
    const promptBank = [
      (v, n, m) =>
        `${n}. ${v} how the lesson ideas can be demonstrated in your school or a nearby community. (${m} marks)`,
      (v, n, m) => `${n}. ${v} one practical hazard that could arise and safe ways to minimise it. (${m} marks)`,
      (v, n, m) =>
        `${n}. ${v} how responsible choices support better learning outcomes in everyday activities. (${m} marks)`,
      (v, n, m) => `${n}. ${v} a short plan learners could follow when solving a realistic problem tied to ${area}. (${m} marks)`
    ];
    const nextBankCandidate =
      examBankConsumeStructured && typeof examBankConsumeStructured.next === "function"
        ? examBankConsumeStructured.next.bind(examBankConsumeStructured)
        : null;
    const acknowledgeStructuredConsumed =
      examBankConsumeStructured && typeof examBankConsumeStructured.onConsumed === "function"
        ? examBankConsumeStructured.onConsumed.bind(examBankConsumeStructured)
        : () => {};
    let probeBudget = Math.max(questionCount * 6, 28);
    for (let i = 0; i < questionCount; i++) {
      const ref = refs[i % refs.length];
      const m = marksEach[i] || 5;
      const n = startNumber + i;

      let usedBankStem = false;
      while (!usedBankStem && nextBankCandidate && probeBudget > 0) {
        probeBudget -= 1;
        const row = nextBankCandidate();
        if (!row) {
          break;
        }
        const rawStem = String(row.stem_text || "")
          .replace(/\s+/g, " ")
          .trim();
        if (!rawStem || rawStem.length < 12) {
          continue;
        }
        const stem = examPaperStripStrandNoise(rawStem, ref).trim();
        if (!stem || stem.length < 12) {
          continue;
        }
        lines.push(`${n}. ${stem} (${m} marks)`);
        lines.push("_______________________________________________________________________________________");
        lines.push("");
        acknowledgeStructuredConsumed();
        usedBankStem = true;
        break;
      }

      if (usedBankStem) {
        continue;
      }

      const v = verbs[Math.floor(rng() * verbs.length)];
      const pick = promptBank[Math.floor(rng() * promptBank.length)](v, n, m);
      lines.push(pick);
      lines.push("_______________________________________________________________________________________");
      lines.push("");
    }
    return lines;
  }

  const EXAM_CARDINAL_NAMES = [
    "zero",
    "one",
    "two",
    "three",
    "four",
    "five",
    "six",
    "seven",
    "eight",
    "nine",
    "ten",
    "eleven",
    "twelve",
    "thirteen",
    "fourteen",
    "fifteen",
    "sixteen",
    "seventeen",
    "eighteen",
    "nineteen"
  ];

  function examPaperCardinalLt100(value) {
    const n = Math.floor(Math.abs(Number(value) || 0));
    if (n < EXAM_CARDINAL_NAMES.length) return EXAM_CARDINAL_NAMES[n];
    if (n < 100) {
      const tens = Math.floor(n / 10);
      const ones = n % 10;
      const tensWords =
        tens === 2
          ? "twenty"
          : tens === 3
            ? "thirty"
            : tens === 4
              ? "forty"
              : tens === 5
                ? "fifty"
                : tens === 6
                  ? "sixty"
                  : tens === 7
                    ? "seventy"
                    : tens === 8
                      ? "eighty"
                      : tens === 9
                        ? "ninety"
                        : EXAM_CARDINAL_NAMES[n];
      if (tens < 2 || tens > 9) return EXAM_CARDINAL_NAMES[n] || `${n}`;
      return ones ? `${tensWords}-${EXAM_CARDINAL_NAMES[ones]}` : tensWords;
    }
    return `${Math.min(n, 99)}`;
  }

  function examPaperSpelledHourMinuteChunk(count, singular, plural) {
    const n = Math.floor(Math.max(0, Number(count) || 0));
    if (!n) return "";
    const w = examPaperCardinalLt100(n);
    return `${w} ${n === 1 ? singular : plural}`;
  }

  /** Written-out duration (legacy / optional). */
  function examPaperSpelledExamDuration(hours, minutes) {
    const h = Math.floor(Math.max(0, Math.min(8, Number(hours) || 0)));
    const m = Math.floor(Math.max(0, Math.min(59, Number(minutes) || 0)));
    const parts = [examPaperSpelledHourMinuteChunk(h, "hour", "hours"), examPaperSpelledHourMinuteChunk(m, "minute", "minutes")].filter(
      Boolean
    );
    if (!parts.length) return "Time allowed will be announced by the invigilator.";
    const sentence = parts.join(" and ");
    return sentence.charAt(0).toUpperCase() + sentence.slice(1);
  }

  /** Compact duration for headers e.g. 1hr 45 Min */
  function examPaperCompactDurationLabel(hours, minutes) {
    const h = Math.floor(Math.max(0, Math.min(24, Number(hours) || 0)));
    const m = Math.floor(Math.max(0, Math.min(59, Number(minutes) || 0)));
    const parts = [];
    if (h > 0) parts.push(`${h}hr`);
    if (m > 0) parts.push(`${m} Min`);
    if (!parts.length) return "â€”";
    return parts.join(" ");
  }

  function examPaperResolveDurationParts(body = {}) {
    const rawH = body.exam_duration_hours;
    const rawM = body.exam_duration_minutes;
    const hasH = rawH !== undefined && rawH !== null && String(rawH).trim() !== "";
    const hasM = rawM !== undefined && rawM !== null && String(rawM).trim() !== "";
    let h = 0;
    let m = 0;
    if (hasH || hasM) {
      h = hasH ? Math.floor(Math.max(0, Number(rawH) || 0)) : 0;
      m = hasM ? Math.floor(Math.max(0, Number(rawM) || 0)) : 0;
      if (!hasH && m > 59) {
        const tot = m;
        h = Math.floor(tot / 60);
        m = tot % 60;
      }
    } else {
      const totalFallback = Number(body.exam_duration_minutes_total);
      if (Number.isFinite(totalFallback) && totalFallback > 0) {
        h = Math.floor(totalFallback / 60);
        m = Math.floor(totalFallback % 60);
      } else {
        h = 1;
        m = 30;
      }
    }
    h = Math.min(8, Math.max(0, h));
    m = Math.min(59, Math.max(0, m));
    if (h === 0 && m === 0) {
      h = 1;
      m = 30;
    }
    const labelOverride = cleanOptionalValue(body.exam_duration_label || body.time_allowed_label);
    const label = labelOverride || examPaperCompactDurationLabel(h, m);
    return { hours: h, minutes: m, label };
  }

  function examPaperPaginateAfterHeader(headerLines, contentLines, linesPerPage = 52) {
    const header = Array.isArray(headerLines) ? headerLines : [];
    const content = Array.isArray(contentLines) ? contentLines : [];
    const per = Math.min(72, Math.max(26, Number(linesPerPage) || 52));
    while (content.length && !String(content[content.length - 1] || "").trim()) content.pop();
    const linesMain = content.length ? content : [""];
    const pageCount = Math.max(1, Math.ceil(linesMain.length / per));
    const published = [...header];
    for (let p = 0; p < pageCount; p += 1) {
      published.push("", "................................................................................");
      published.push(`Page ${p + 1} of ${pageCount}`);
      published.push("................................................................................");
      published.push("", ...linesMain.slice(p * per, (p + 1) * per));
    }
    published.push("", "END", "");
    return published;
  }

  function buildTeacherExamSupplementBlocks({ mcqKeys, templateSampleText }) {
    const lines = [
      "",
      "===== TEACHER / EXAMINER MATERIAL â€” DO NOT DISTRIBUTE TO LEARNERS =====",
      ""
    ];
    if (mcqKeys && mcqKeys.length) {
      lines.push("IMIS_MCQ_KEY", ...mcqKeys, "IMIS_MCQ_KEY_END", "");
    }
    if (cleanOptionalValue(templateSampleText)) {
      lines.push("ANNEX (OPTIONAL STRUCTURE TEMPLATE BASIS FOR TEACHERS)", cleanOptionalValue(templateSampleText), "");
    }
    lines.push("PRINT / LAYOUT FOOTER GUIDE:", "LEFT â€” learner details   CENTRE â€” page markers   RIGHT â€” subject / level", "");
    return lines.join("\n");
  }

  function buildCbcKenyaHeaderBlock({
    institutionName,
    letterheadHint,
    title,
    learningArea,
    levelLabel,
    stream,
    academicYear,
    term,
    examSession,
    examDurationLabel,
    structureLabel,
    sectionAllocationText
  }) {
    const examTitleLine = cleanValue(title || "SCHOOL BASED ASSESSMENT");
    const area = cleanValue(learningArea || "");
    const titleCoversSubject = Boolean(area && examTitleLine.toLowerCase().includes(area.toLowerCase()));
    const timeCompact = cleanValue(examDurationLabel) || "1hr 30 Min";
    const lines = [
      "================================================================================",
      "THE KENYA JUNIOR SCHOOL EXAMINATION",
      `SCHOOL / INSTITUTION: ${institutionName || "_____________________________"}`,
      letterheadHint
        ? `BRANDING / LOGO FILE: ${letterheadHint}`
        : "BRANDING / LOGO: Upload letterhead in Institution settings (used for official papers and dashboard preview).",
      "",
      examTitleLine
    ];
    if (!titleCoversSubject && area) {
      lines.push(String(area).toUpperCase());
    }
    lines.push(
      `LEVEL / CLASS: ${levelLabel || "-"}     STREAM: ${stream || "N/A"}`,
      `TIME: ${timeCompact}`,
      `SESSION: ${examSession || "-"}     ACADEMIC YEAR: ${academicYear || "-"}     TERM: ${term || "-"}`,
      `STRUCTURE: ${structureLabel || "unified"}    ALLOCATION: ${sectionAllocationText || "-"}`,
      "",
      "+-----------------------------+-----------------------------+",
      "| LEARNER DETAILS             | FOR OFFICIAL USE ONLY       |",
      "| NAME: _____________________ | SECTION A MARKS: __________ |",
      "| Assessment / UPI No: ______ | SECTION B MARKS: __________ |",
      "| DATE: _____________________ | TOTAL: ____________________ |",
      "| LEARNER SIGNATURE: _________ | PERCENTAGE: _______________ |",
      "|                             | EXAMINER NAME: ____________ |",
      "|                             | EXAMINER SIGNATURE: ________ |",
      "+-----------------------------+-----------------------------+",
      "",
      "INSTRUCTIONS",
      "1) Follow all directions on this paper.",
      "2) Section A: one letter (Aâ€“D) per question unless otherwise stated.",
      "3) Section B: write clearly; show working where needed.",
      "4) Mobile phones and unauthorised materials are not allowed.",
      ""
    );
    return lines;
  }

  function buildAdvancedExamText({
    title,
    institutionName,
    letterheadHint,
    learningArea,
    levelLabel,
    stream,
    term,
    academicYear,
    examSession,
    examDurationLabel,
    seedKey,
    structure,
    structureDetail,
    percentageText,
    sectionAllocationText,
    outputMode,
    templateSampleText,
    referenceRows,
    supplementalMaterialNotes,
    materialSnippets,
    socialStudiesSectionBMarks,
    socialStudiesSectionBQuestions,
    aiStemOverrides,
    examBankConsume = null,
    examBankConsumeStructured = null
  }) {
    const kind = examPaperSubjectKind(learningArea);
    const refsRaw = Array.isArray(referenceRows) ? referenceRows : [];
    const orderRng = examPaperMulberry32(examPaperHash32(`${seedKey}|ref-order`));
    const refs = refsRaw.length ? examPaperShuffle(refsRaw.slice(), orderRng) : [];
    const snippets = Array.isArray(materialSnippets) ? materialSnippets : [];
    const stemOv = Array.isArray(aiStemOverrides) ? aiStemOverrides : [];
    if (supplementalMaterialNotes) {
      supplementalMaterialNotes
        .split(/\n+/)
        .map((line) => line.trim())
        .filter((line) => line.length > 40)
        .slice(0, 6)
        .forEach((line) => snippets.push(line));
    }
    const structureLabel = `${structure || "unified"}${structureDetail ? ` (${structureDetail})` : ""}`;
    const unifiedTotal = Math.min(100, Math.max(10, Number(percentageText) || 100));

    let resolvedHeaderAllocation = sectionAllocationText;
    let socialPaperLayout = null;
    if (kind === "social") {
      const sectionAMarksFixed = 20;
      let sectionBMarks = Math.max(unifiedTotal - sectionAMarksFixed, 20);
      const custB = Number(socialStudiesSectionBMarks);
      if (Number.isFinite(custB) && custB >= 10) {
        sectionBMarks = Math.min(100, Math.round(custB));
      }
      let bQuestionCount = Math.min(16, Math.max(3, Math.round(sectionBMarks / 8)));
      const custQ = Number(socialStudiesSectionBQuestions);
      if (Number.isFinite(custQ) && custQ >= 3) {
        bQuestionCount = Math.min(20, Math.round(custQ));
      }
      socialPaperLayout = { sectionAMarksFixed, sectionBMarks, bQuestionCount };
      resolvedHeaderAllocation = `A: ${sectionAMarksFixed} | B: ${sectionBMarks} | TOTAL: ${sectionAMarksFixed + sectionBMarks}`;
    }

    const header = buildCbcKenyaHeaderBlock({
      institutionName,
      letterheadHint,
      title,
      learningArea,
      levelLabel,
      stream,
      academicYear,
      term,
      examSession,
      examDurationLabel,
      structureLabel,
      sectionAllocationText: resolvedHeaderAllocation
    });
    const body = [];
    const mcqKeys = [];
    let qCursor = 1;

    if (kind === "social") {
      const sectionAMarks = socialPaperLayout.sectionAMarksFixed;
      const sectionBMarks = socialPaperLayout.sectionBMarks;
      const bCount = socialPaperLayout.bQuestionCount;
      const mcq = examPaperBuildMcqBlock({
        count: 20,
        startNumber: qCursor,
        referenceRows: refs,
        learningArea,
        materialSnippets: snippets,
        seedKey: `${seedKey}|SOC`,
        kind: "social",
        oneMarkEach: true,
        indentOptions: "         ",
        stemOverrides: stemOv,
        examBankConsume
      });
      body.push(`SECTION A (${sectionAMarks} MARKS)`, "*Answer all questions in this section.*", "");
      body.push(...mcq.lines);
      mcqKeys.push(...mcq.keyLines);
      qCursor += 20;
      body.push(`SECTION B (${sectionBMarks} MARKS)`, "");
      body.push(
        ...examPaperStructuredSectionLines({
          startNumber: qCursor,
          totalMarks: sectionBMarks,
          questionCount: bCount,
          referenceRows: refs,
          learningArea,
          seedKey: `${seedKey}|SOC-B`,
          examBankConsumeStructured
        })
      );
      qCursor += bCount;
      body.push("", `TOTAL MARKS FOR THIS PAPER: ${sectionAMarks + sectionBMarks}`);
    } else if (kind === "pretechnical") {
      const totalPaper = 80;
      const sectionAMarks = 20;
      const sectionBMarks = 60;
      const mcq = examPaperBuildMcqBlock({
        count: 30,
        startNumber: qCursor,
        referenceRows: refs,
        learningArea,
        materialSnippets: snippets,
        seedKey: `${seedKey}|PT`,
        kind: "pretechnical",
        stemOverrides: stemOv,
        examBankConsume
      });
      body.push(`SECTION A (${sectionAMarks} MARKS AMONG ${30} ITEMS)`, "*Answer ALL questions in this section.*", "");
      body.push("(Each item carries equal weight within Section A; total Section A = 20 marks.)", "");
      body.push(...mcq.lines);
      mcqKeys.push(...mcq.keyLines);
      qCursor += 30;
      const bCount = 12;
      body.push(`SECTION B (${sectionBMarks} MARKS)`, "");
      body.push(
        ...examPaperStructuredSectionLines({
          startNumber: qCursor,
          totalMarks: sectionBMarks,
          questionCount: bCount,
          referenceRows: refs,
          learningArea,
          seedKey: `${seedKey}|PT-B`,
          examBankConsumeStructured
        })
      );
      qCursor += bCount;
      body.push(`TOTAL MARKS FOR THIS PAPER: ${totalPaper}`);
    } else if (String(structure || "unified") === "structured") {
      const detail = cleanValue(structureDetail);
      const parts =
        detail === "A_B_C" ? ["SECTION A", "SECTION B", "SECTION C"] : ["SECTION A", "SECTION B"];
      const numbers = String(sectionAllocationText || "").match(/\d+/g);
      const aMarks = numbers && numbers[0] ? Number(numbers[0]) : 40;
      const bMarks = numbers && numbers[1] ? Number(numbers[1]) : 35;
      const cMarks = numbers && numbers[2] ? Number(numbers[2]) : 25;
      const mcqCountA = Math.min(20, Math.max(8, Math.round(aMarks / 2)));
      const mcqA = examPaperBuildMcqBlock({
        count: mcqCountA,
        startNumber: qCursor,
        referenceRows: refs,
        learningArea,
        materialSnippets: snippets,
        seedKey: `${seedKey}|ST-A`,
        kind: "general",
        stemOverrides: stemOv,
        examBankConsume
      });
      body.push(`${parts[0]} (${aMarks} MARKS) [OBJECTIVE]`, "", ...mcqA.lines);
      mcqKeys.push(...mcqA.keyLines);
      qCursor += mcqA.keyLines.length;
      const bQ = Math.min(10, Math.max(3, Math.round(bMarks / 10)));
      body.push("", `${parts[1]} (${bMarks} MARKS) [STRUCTURED]`, "");
      body.push(
        ...examPaperStructuredSectionLines({
          startNumber: qCursor,
          totalMarks: bMarks,
          questionCount: bQ,
          referenceRows: refs,
          learningArea,
          seedKey: `${seedKey}|ST-B`,
          examBankConsumeStructured
        })
      );
      qCursor += bQ;
      if (parts[2]) {
        const mcqCountC = Math.min(15, Math.max(6, Math.round(cMarks / 2)));
        body.push("", `${parts[2]} (${cMarks} MARKS) [APPLICATION]`, "");
        const mcqC = examPaperBuildMcqBlock({
          count: mcqCountC,
          startNumber: qCursor,
          referenceRows: refs,
          learningArea,
          materialSnippets: snippets,
          seedKey: `${seedKey}|ST-C`,
          kind: "general",
          stemOverrides: stemOv,
          examBankConsume
        });
        body.push(...mcqC.lines);
        mcqKeys.push(...mcqC.keyLines);
        qCursor += mcqC.keyLines.length;
      }
    } else if (String(structure || "unified") === "multi-section") {
      const detail = cleanValue(structureDetail);
      const numbers = String(sectionAllocationText || "").match(/\d+/g);
      const p1 = numbers && numbers[0] ? Number(numbers[0]) : 40;
      const p2 = numbers && numbers[1] ? Number(numbers[1]) : 35;
      const p3 = detail === "PAPER_1_2_3" && numbers && numbers[2] ? Number(numbers[2]) : 0;
      const p1q = Math.min(8, Math.max(3, Math.round(p1 / 12)));
      body.push(`PAPER 1 (${p1} MARKS) [STRUCTURED]`, "");
      body.push(
        ...examPaperStructuredSectionLines({
          startNumber: qCursor,
          totalMarks: p1,
          questionCount: p1q,
          referenceRows: refs,
          learningArea,
          seedKey: `${seedKey}|MS-1`,
          examBankConsumeStructured
        })
      );
      qCursor += p1q;
      const mcq2 = examPaperBuildMcqBlock({
        count: Math.min(20, Math.max(8, Math.round(p2 / 2))),
        startNumber: qCursor,
        referenceRows: refs,
        learningArea,
        materialSnippets: snippets,
        seedKey: `${seedKey}|MS-2`,
        kind: "general",
        stemOverrides: stemOv,
        examBankConsume
      });
      body.push("", `PAPER 2 (${p2} MARKS) [OBJECTIVE]`, "", ...mcq2.lines);
      mcqKeys.push(...mcq2.keyLines);
      qCursor += mcq2.keyLines.length;
      if (detail === "PAPER_1_2_3" && p3 > 0) {
        const p3q = Math.min(10, Math.max(2, Math.round(p3 / 10)));
        body.push("", `PAPER 3 (${p3} MARKS) [STRUCTURED]`, "");
        body.push(
          ...examPaperStructuredSectionLines({
            startNumber: qCursor,
            totalMarks: p3,
            questionCount: p3q,
            referenceRows: refs,
            learningArea,
            seedKey: `${seedKey}|MS-3`,
            examBankConsumeStructured
          })
        );
        qCursor += p3q;
      }
    } else {
      const sectionAObjectiveMarks = Math.min(40, Math.max(10, Math.round(unifiedTotal * 0.35)));
      const sectionBMarks = Math.max(5, unifiedTotal - sectionAObjectiveMarks);
      const mcqCount = Math.min(25, Math.max(10, sectionAObjectiveMarks));
      const mcq = examPaperBuildMcqBlock({
        count: mcqCount,
        startNumber: qCursor,
        referenceRows: refs,
        learningArea,
        materialSnippets: snippets,
        seedKey: `${seedKey}|UN`,
        kind: "general",
        stemOverrides: stemOv,
        examBankConsume
      });
      body.push(`SECTION A (${sectionAObjectiveMarks} MARKS) [OBJECTIVE]`, "", ...mcq.lines);
      mcqKeys.push(...mcq.keyLines);
      qCursor += mcq.keyLines.length;
      const bQ = Math.min(10, Math.max(3, Math.round(sectionBMarks / 10)));
      body.push("", `SECTION B (${sectionBMarks} MARKS) [STRUCTURED]`, "");
      body.push(
        ...examPaperStructuredSectionLines({
          startNumber: qCursor,
          totalMarks: sectionBMarks,
          questionCount: bQ,
          referenceRows: refs,
          learningArea,
          seedKey: `${seedKey}|UN-B`,
          examBankConsumeStructured
        })
      );
      qCursor += bQ;
      body.push("", `TOTAL TARGET MARKS (UNIFIED MODE): ${unifiedTotal}`);
    }

    const learnerContentLines = ["EXAM CONTENT", "", ...body];
    const learnerLines = examPaperPaginateAfterHeader(header, learnerContentLines);
    const learnerText = learnerLines.join("\n");
    const teacherSupplement = buildTeacherExamSupplementBlocks({
      mcqKeys,
      templateSampleText
    });
    const mcqAnswerKey = mcqKeys.length ? ["IMIS_MCQ_KEY", ...mcqKeys, "IMIS_MCQ_KEY_END"].join("\n") : "";
    return { learnerText, teacherSupplement, mcqAnswerKey };
  }

  const QUESTION_BANK_ROLES = [
    ROLES.SUPER_SYSTEM_DEVELOPER,
    ROLES.SYSTEM_DEVELOPER,
    ROLES.ADMIN,
    ROLES.HEAD_OF_INSTITUTION,
    ROLES.DIRECTOR_OF_STUDIES,
    ROLES.EXAMINATION_OFFICER,
    ROLES.SYSTEM_ADMINISTRATOR,
    ROLES.TEACHER,
    ROLES.SENIOR_TEACHER,
    ROLES.HEAD_OF_DEPARTMENT
  ];

  const EXAM_ASSESSMENT_FULL_ACCESS_ROLES = [
    ROLES.SUPER_SYSTEM_DEVELOPER,
    ROLES.SYSTEM_DEVELOPER,
    ROLES.ADMIN,
    ROLES.HEAD_OF_INSTITUTION,
    ROLES.HEAD_OF_INSTITUTION_2,
    ROLES.DIRECTOR_OF_STUDIES,
    ROLES.EXAMINATION_OFFICER,
    ROLES.TEACHER,
    ROLES.SENIOR_TEACHER,
    ROLES.HEAD_OF_DEPARTMENT
  ];

  app.get(
    "/api/academic/question-bank",
    auth,
    enforceAnyModuleAccess([MODULE_KEYS.ACADEMIC_EXAMS, MODULE_KEYS.CBC_CURRICULUM_EDITOR]),
    enforceRole(QUESTION_BANK_ROLES),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const institutionId = resolveTenantInstitutionId(req);
      if (!institutionId) {
        return res.status(403).json({ error: "No institution scope attached to this account." });
      }
      const gradeOrForm = cleanOptionalValue(req.query.grade_or_form || req.query.grade || req.query.form);
      const learningArea = cleanOptionalValue(req.query.learning_area || req.query.subject);
      const questionType = cleanOptionalValue(req.query.question_type)?.toUpperCase();
      const statusFilter = cleanOptionalValue(req.query.status)?.toUpperCase();
      let limit = Number(req.query.limit || 120);
      if (!Number.isFinite(limit) || limit < 1) limit = 120;
      limit = Math.min(400, limit);
      let offset = Number(req.query.offset || 0);
      if (!Number.isFinite(offset) || offset < 0) offset = 0;
      let sql = `SELECT id, institution_id, grade_or_form, learning_area, strand, sub_strand, slo_reference,
           competency_tag, bloom_level, difficulty, question_type, stem_text, mcq_json, status, source,
           reviewed_at, reviewed_by_user_id, created_at, updated_at
         FROM exam_question_bank
         WHERE institution_id = ? AND deleted_at IS NULL`;
      const params = [institutionId];
      if (gradeOrForm) {
        sql += ` AND grade_or_form = ?`;
        params.push(gradeOrForm);
      }
      if (learningArea) {
        sql += ` AND learning_area = ?`;
        params.push(cleanValue(learningArea));
      }
      const strandContains = cleanOptionalValue(req.query.strand || req.query.strand_contains);
      const subStrandContains = cleanOptionalValue(req.query.sub_strand || req.query.sub_strand_contains);
      if (strandContains) {
        sql += ` AND strand LIKE ?`;
        params.push(`%${cleanValue(strandContains)}%`);
      }
      if (subStrandContains) {
        sql += ` AND sub_strand LIKE ?`;
        params.push(`%${cleanValue(subStrandContains)}%`);
      }
      const stemContains = cleanOptionalValue(req.query.stem_q || req.query.stem || req.query.q);
      if (stemContains) {
        sql += ` AND stem_text LIKE ?`;
        params.push(`%${cleanValue(stemContains)}%`);
      }
      if (questionType) {
        sql += ` AND UPPER(question_type) = ?`;
        params.push(questionType.slice(0, 40));
      }
      if (statusFilter) {
        sql += ` AND UPPER(status) = ?`;
        params.push(statusFilter.slice(0, 40));
      }
      const safeLimitInt = Math.min(400, Math.max(1, Math.floor(Number(limit))));
      const safeOffsetInt = Math.max(0, Math.floor(Number(offset)));
      sql += ` ORDER BY id DESC LIMIT ${safeLimitInt} OFFSET ${safeOffsetInt}`;
      const rows = await query(sql, params);
      res.json({ items: rows });
    })
  );

  app.post(
    "/api/academic/question-bank",
    auth,
    enforceAnyModuleAccess([MODULE_KEYS.ACADEMIC_EXAMS, MODULE_KEYS.CBC_CURRICULUM_EDITOR]),
    enforceRole(QUESTION_BANK_ROLES),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const institutionId = resolveTenantInstitutionId(req);
      if (!institutionId) {
        return res.status(403).json({ error: "No institution scope attached to this account." });
      }
      const exists = await query("SELECT id FROM institutions WHERE id = ? LIMIT 1", [institutionId]);
      if (!exists.length) {
        return res.status(404).json({ error: "Institution not found for this scope." });
      }
      const learningArea = cleanValue(req.body?.learning_area || req.body?.subject || "");
      const stemRaw = req.body?.stem_text ?? req.body?.stem ?? "";
      const stem =
        typeof stemRaw === "string"
          ? stemRaw.slice(0, 62000).trim()
          : String(stemRaw || "").slice(0, 62000).trim();
      if (!learningArea || !stem) {
        return res.status(400).json({ error: "learning_area and stem_text are required." });
      }
      const questionTypeUpper = cleanValue(req.body?.question_type || "STRUCTURED").toUpperCase().slice(0, 40) || "STRUCTURED";
      const gradeOrForm = cleanOptionalValue(req.body?.grade_or_form || req.body?.grade || req.body?.form_name);
      const strand = cleanOptionalValue(req.body?.strand);
      const subStrand = cleanOptionalValue(req.body?.sub_strand);
      const sloRef = cleanOptionalValue(req.body?.slo_reference);
      const competencyTag = cleanOptionalValue(req.body?.competency_tag);
      const bloomLevel = cleanOptionalValue(req.body?.bloom_level);
      const difficulty = cleanOptionalValue(req.body?.difficulty);
      const statusUpper = cleanValue(req.body?.status || "DRAFT").toUpperCase().slice(0, 40) || "DRAFT";
      const sourceUpper = cleanValue(req.body?.source || "MANUAL").toUpperCase().slice(0, 40) || "MANUAL";

      let mcqJsonPayload = req.body?.mcq_json ?? null;
      if (mcqJsonPayload === null && typeof req.body?.mcq_payload === "object") {
        mcqJsonPayload = req.body?.mcq_payload;
      }
      if (questionTypeUpper === "MCQ" && !mcqJsonPayload) {
        return res.status(400).json({ error: "mcq_json (or mcq_payload) is required for MCQ rows." });
      }
      let mcqJsonSerialized = null;
      if (mcqJsonPayload !== null && mcqJsonPayload !== undefined && mcqJsonPayload !== "") {
        try {
          const parsed =
            typeof mcqJsonPayload === "string" ? JSON.parse(mcqJsonPayload) : mcqJsonPayload;
          mcqJsonSerialized = JSON.stringify(parsed);
        } catch (_) {
          return res.status(400).json({ error: "mcq_json must be valid JSON." });
        }
      }

      const result = await query(
        `INSERT INTO exam_question_bank
          (institution_id, grade_or_form, learning_area, strand, sub_strand, slo_reference,
           competency_tag, bloom_level, difficulty, question_type, stem_text, mcq_json, status, source,
           created_by_user_id)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          institutionId,
          gradeOrForm || null,
          learningArea,
          strand || null,
          subStrand || null,
          sloRef || null,
          competencyTag || null,
          bloomLevel || null,
          difficulty || null,
          questionTypeUpper,
          stem,
          mcqJsonSerialized,
          statusUpper,
          sourceUpper,
          String(Number(req.user.id || 0) || "") || null
        ]
      );
      const insertId = result.insertId;
      await auditLog(req.user, "EXAM_QUESTION_BANK_CREATE", "exam_question_bank", insertId, {
        institution_id: institutionId,
        learning_area: learningArea,
        question_type: questionTypeUpper
      });
      res.status(201).json({
        message: "Question bank item captured.",
        id: insertId
      });
    })
  );

  app.patch(
    "/api/academic/question-bank/:id",
    auth,
    enforceAnyModuleAccess([MODULE_KEYS.ACADEMIC_EXAMS, MODULE_KEYS.CBC_CURRICULUM_EDITOR]),
    enforceRole(QUESTION_BANK_ROLES),
    enforcePermission(PERMISSIONS.UPDATE),
    asyncHandler(async (req, res) => {
      const institutionId = resolveTenantInstitutionId(req);
      if (!institutionId) {
        return res.status(403).json({ error: "No institution scope attached to this account." });
      }
      const bankId = Number(req.params.id || 0);
      if (!bankId) {
        return res.status(400).json({ error: "Valid question bank id is required." });
      }
      const existing = await query(
        `SELECT id FROM exam_question_bank WHERE id = ? AND institution_id = ? AND deleted_at IS NULL LIMIT 1`,
        [bankId, institutionId]
      );
      if (!existing.length) {
        return res.status(404).json({ error: "Question bank item not found." });
      }

      const wantsSoftDelete =
        req.body?.soft_delete === true ||
        req.body?.soft_delete === 1 ||
        String(req.body?.soft_delete || "").toLowerCase() === "true";

      const sets = [];
      const vals = [];

      if (req.body?.status !== undefined && req.body.status !== null && String(req.body.status).trim() !== "") {
        const st = cleanValue(req.body.status).toUpperCase().slice(0, 40);
        if (!["DRAFT", "READY", "RETIRED"].includes(st)) {
          return res.status(400).json({ error: "status must be DRAFT, READY, or RETIRED." });
        }
        sets.push("status = ?");
        vals.push(st);
        if (st === "READY") {
          sets.push("reviewed_at = NOW()", "reviewed_by_user_id = ?");
          vals.push(req.user.id);
        }
      }

      if (req.body?.strand !== undefined) {
        sets.push("strand = ?");
        vals.push(cleanOptionalValue(req.body.strand));
      }
      if (req.body?.sub_strand !== undefined) {
        sets.push("sub_strand = ?");
        vals.push(cleanOptionalValue(req.body.sub_strand));
      }

      if (wantsSoftDelete) {
        sets.push("deleted_at = NOW()");
      }

      if (!sets.length) {
        return res.status(400).json({ error: "No recognised updates supplied." });
      }

      vals.push(bankId, institutionId);
      await query(
        `UPDATE exam_question_bank SET ${sets.join(", ")}, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND institution_id = ?`,
        vals
      );

      await auditLog(req.user, "EXAM_QUESTION_BANK_PATCH", "exam_question_bank", bankId, {
        institution_id: institutionId,
        soft_delete: wantsSoftDelete,
        fields: sets.map((s) => s.split(" ")[0])
      });

      res.json({ message: "Question bank item updated.", id: bankId });
    })
  );

  app.post(
    "/api/academic/exams/auto-generate",
    auth,
    enforceAnyModuleAccess([MODULE_KEYS.ACADEMIC_EXAMS, MODULE_KEYS.CBC_CURRICULUM_EDITOR]),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.TEACHER]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const body = req.body || {};
      const selectedGrade = cleanOptionalValue(body.grade);
      const selectedForm = cleanOptionalValue(body.form_name);
      const selectedLearningArea = cleanValue(body.learning_area || body.subject || "");
      const selectedTerm = cleanOptionalValue(body.term);
      const selectedYear = Number(body.year || 0) || new Date().getFullYear();
      const selectedSession = cleanOptionalValue(body.exam_type);
      const selectedStream = cleanOptionalValue(body.stream) || "N/A";
      const selectedStructureRaw = cleanValue(body.structure || "unified").toLowerCase();
      const selectedStructure = ["structured", "multi-section"].includes(selectedStructureRaw)
        ? selectedStructureRaw
        : "unified";
      const selectedStructureDetail = selectedStructure !== "unified"
        ? cleanOptionalValue(body.structure_detail)
        : null;
      const selectedOutputMode = cleanValue(body.output_mode || "per_learner").toLowerCase();
      const selectedAllocationMode = cleanValue(body.allocation_mode || "manual").toLowerCase();
      const MAX_SELECTION_ITEMS = 120;
      const MAX_SELECTION_ITEM_LENGTH = 180;
      const normalizeStringArray = (value) => {
        if (Array.isArray(value)) {
          return Array.from(
            new Set(
              value
                .map((item) => cleanValue(item).slice(0, MAX_SELECTION_ITEM_LENGTH))
                .filter(Boolean)
                .slice(0, MAX_SELECTION_ITEMS)
            )
          );
        }
        if (typeof value === "string") {
          return Array.from(
            new Set(
              value
                .split(",")
                .map((item) => cleanValue(item).slice(0, MAX_SELECTION_ITEM_LENGTH))
                .filter(Boolean)
                .slice(0, MAX_SELECTION_ITEMS)
            )
          );
        }
        return [];
      };
      const selectedStrands = normalizeStringArray(body.selected_strands || body.strand);
      const selectedSubStrands = normalizeStringArray(body.selected_sub_strands || body.sub_strand);
      const strandCoverageRequired = strandsEditorSvc.learningAreaRequiresStrands(
        selectedLearningArea,
        selectedGrade || selectedForm
      );
      if ((!selectedGrade && !selectedForm) || !selectedLearningArea || !selectedSession) {
        return res.status(400).json({
          error: "exam_type, grade/form_name and learning_area are required for AI exam generation."
        });
      }
      if (strandCoverageRequired && (!selectedStrands.length || !selectedSubStrands.length)) {
        return res.status(400).json({
          error: "Select at least one strand and one sub-strand for Pre-Technical Studies or Social Studies (Grade 7–9)."
        });
      }
      if (selectedStrands.length > MAX_SELECTION_ITEMS || selectedSubStrands.length > MAX_SELECTION_ITEMS) {
        return res.status(400).json({ error: "Selection is too large. Reduce selected strands/sub-strands and retry." });
      }
      const levelCriteria = resolveLevelSelectionCriteria({ grade: selectedGrade, formName: selectedForm });
      if (levelCriteria.track === "unknown") {
        return res.status(400).json({ error: "Selected level is invalid or unsupported for exam generation." });
      }
      const institutionId = resolveTenantInstitutionId(req);
      if (!institutionId) {
        return res.status(400).json({
          error:
            "Select an institution before generating exams. Enterprise users: choose the target school from the institution selector first."
        });
      }
      const parseMark = (value, fallback = 0) => {
        const parsed = Number(value);
        if (!Number.isFinite(parsed)) return fallback;
        return Math.max(0, Math.round(parsed));
      };
      let sectionAllocationText = "";
      let percentageText = "";
      if (selectedStructure === "unified") {
        let totalMarks = 100;
        if (selectedAllocationMode === "automated") {
          const automated = parseMark(body.automated_percentage || body.total_percentage || 100, 100);
          const allowed = new Set([100, 90, 80, 70, 60, 50, 40, 30, 20, 10]);
          if (!allowed.has(automated)) {
            return res.status(400).json({ error: "Automated percentage must be one of 100,90,80,70,60,50,40,30,20,10." });
          }
          totalMarks = automated;
        } else {
          totalMarks = parseMark(body.manual_percentage || body.total_percentage || body.percentage_allocation || 100, 100);
        }
        if (totalMarks < 10 || totalMarks > 100) {
          return res.status(400).json({ error: "Unified structure total percentage/marks must be between 10 and 100." });
        }
        percentageText = String(totalMarks);
        sectionAllocationText = `UNIFIED TOTAL: ${totalMarks}`;
      } else {
        const normalizedDetail = cleanValue(selectedStructureDetail);
        const validDetails = selectedStructure === "structured"
          ? ["A_B", "A_B_C"]
          : ["PAPER_1_2", "PAPER_1_2_3"];
        if (!validDetails.includes(normalizedDetail)) {
          return res.status(400).json({
            error: selectedStructure === "structured"
              ? "Structured exams require structure_detail as A_B or A_B_C."
              : "Multi-section exams require structure_detail as PAPER_1_2 or PAPER_1_2_3."
          });
        }
        const sectionAlloc = body.section_allocations && typeof body.section_allocations === "object"
          ? body.section_allocations
          : {};
        const aMarks = parseMark(sectionAlloc.A ?? body.section_a_marks, 0);
        const bMarks = parseMark(sectionAlloc.B ?? body.section_b_marks, 0);
        const cMarks = ["A_B_C", "PAPER_1_2_3"].includes(normalizedDetail)
          ? parseMark(sectionAlloc.C ?? body.section_c_marks, 0)
          : 0;
        if (aMarks <= 0 || bMarks <= 0 || (["A_B_C", "PAPER_1_2_3"].includes(normalizedDetail) && cMarks <= 0)) {
          return res.status(400).json({ error: "Structured section marks must be greater than zero for required sections." });
        }
        const total = aMarks + bMarks + cMarks;
        if (total > 100) {
          return res.status(400).json({ error: "Structured section marks total cannot exceed 100." });
        }
        percentageText = String(total);
        if (selectedStructure === "multi-section") {
          sectionAllocationText = normalizedDetail === "PAPER_1_2_3"
            ? `Paper 1:${aMarks}, Paper 2:${bMarks}, Paper 3:${cMarks} (Total ${total})`
            : `Paper 1:${aMarks}, Paper 2:${bMarks} (Total ${total})`;
        } else {
          sectionAllocationText = normalizedDetail === "A_B_C"
            ? `A:${aMarks}, B:${bMarks}, C:${cMarks} (Total ${total})`
            : `A:${aMarks}, B:${bMarks} (Total ${total})`;
        }
      }

      // rev56 fix: case-insensitive, whitespace-tolerant comparison so
      // "Pre-Technical Studies" / "pre-technical studies" / "Pre Technical Studies"
      // / "Social Studies" / "Social studies" all match the saved row.
      const curriculumRowsRaw = await query(
        `SELECT id, grade, form_name, learning_area, strand, sub_strand,
                specific_learning_outcomes, learning_experiences, notes
         FROM cbc_curriculum_entries
         WHERE institution_id = ?
           AND LOWER(REPLACE(REPLACE(learning_area, '-', ' '), '  ', ' '))
               = LOWER(REPLACE(REPLACE(?, '-', ' '), '  ', ' '))
         ORDER BY id ASC
         LIMIT 4000`,
        [institutionId, selectedLearningArea]
      );
      const scopedCurriculumRows = curriculumRowsRaw.filter((row) =>
        rowWithinSelectedLevelRange({ row, criteria: levelCriteria })
        && rowWithinExamCoverage({
          row,
          selectedStrands,
          selectedSubStrands
        })
      );

      let referenceRows = scopedCurriculumRows;
      if (!referenceRows.length) {
        const mappingRows = await query(
          `SELECT learning_area, strand, sub_strand, notes, grade, form_name
           FROM cbc_structure_mappings
           WHERE institution_id = ?
             AND LOWER(REPLACE(REPLACE(learning_area, '-', ' '), '  ', ' '))
                 = LOWER(REPLACE(REPLACE(?, '-', ' '), '  ', ' '))
           ORDER BY id ASC
           LIMIT 3000`,
          [institutionId, selectedLearningArea]
        );
        referenceRows = mappingRows
          .filter((row) =>
            rowWithinSelectedLevelRange({ row, criteria: levelCriteria })
            && rowWithinExamCoverage({
              row,
              selectedStrands,
              selectedSubStrands
            })
          )
          .map((row) => ({
            ...row,
            specific_learning_outcomes: "",
            learning_experiences: ""
          }));
      }
      if (!referenceRows.length) {
        referenceRows = strandsEditorSvc.buildReferenceRowsFromLibrary({
          learningArea: selectedLearningArea,
          levelCriteria,
          selectedStrands,
          selectedSubStrands
        }).filter((row) =>
          rowWithinSelectedLevelRange({ row, criteria: levelCriteria })
          && rowWithinExamCoverage({
            row,
            selectedStrands,
            selectedSubStrands
          })
        );
      }
      if (!referenceRows.length && !strandCoverageRequired) {
        referenceRows = [
          {
            grade: selectedGrade || "",
            form_name: selectedForm || "",
            learning_area: selectedLearningArea,
            strand: selectedStrands[0] || "General coverage",
            sub_strand: selectedSubStrands[0] || "Whole learning area",
            specific_learning_outcomes: "",
            learning_experiences: "",
            notes: "Unified exam — no strand catalogue required"
          }
        ];
      }
      if (!referenceRows.length) {
        return res.status(400).json({
          error:
            "No curriculum coverage for the chosen level, learning area, strands and sub-strands. Add curriculum rows or adjust your selection.",
          hint:
            "Open Assessment & Academic → Examination Planning → Strands & Sub-strands to add or edit strands, then try again."
        });
      }

      const materialRows = await query(
        `SELECT resource_type, title, description, strand, sub_strand, grade, stream, term
         FROM teacher_resources
         WHERE institution_id = ?
           AND (grade = ? OR ? = '' OR grade IS NULL OR grade = '')
           AND (term = ? OR ? = '' OR term IS NULL OR term = '')
         ORDER BY id DESC
         LIMIT 160`,
        [institutionId, selectedGrade || selectedForm || "", selectedGrade || selectedForm || "", selectedTerm || "", selectedTerm || ""]
      );
      const filteredMaterialRows = materialRows.filter((row) => {
        const areaText = `${cleanValue(row.title)} ${cleanValue(row.description)}`.toLowerCase();
        if (selectedLearningArea && areaText && !areaText.includes(selectedLearningArea.toLowerCase())) return false;
        if (selectedStrands.length && cleanValue(row.strand) && !selectedStrands.includes(cleanValue(row.strand))) return false;
        if (selectedSubStrands.length && cleanValue(row.sub_strand) && !selectedSubStrands.includes(cleanValue(row.sub_strand))) return false;
        return true;
      });
      const supplementalMaterialNotes = filteredMaterialRows
        .slice(0, 12)
        .map((row) => [cleanValue(row.resource_type), cleanValue(row.title), cleanOptionalValue(row.description)].filter(Boolean).join(": "))
        .filter(Boolean)
        .join("\n");
      const materialSnippets = filteredMaterialRows
        .flatMap((row) => {
          const line = [cleanValue(row.title), cleanOptionalValue(row.description)].filter(Boolean).join(" ΓÇö ");
          return line.length > 40 ? [line.replace(/\s+/g, " ").trim().slice(0, 2200)] : [];
        })
        .slice(0, 20);

      const primaryStrand = selectedStrands[0] || "";
      const primarySubStrand = selectedSubStrands[0] || "";
      const toTemplateToken = (value = "") =>
        cleanValue(value || "")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "");
      const structureToken = toTemplateToken(selectedStructure) || "unified";
      const detailToken = selectedStructure !== "unified"
        ? (toTemplateToken(selectedStructureDetail || "default") || "default")
        : "default";
      const levelToken = toTemplateToken(selectedGrade || selectedForm || "general") || "general";
      const areaToken = toTemplateToken(selectedLearningArea || "general") || "general";
      const candidateTemplateKeys = Array.from(new Set([
        `exam-structure-${structureToken}-${detailToken}-${levelToken}-${areaToken}`,
        `exam-structure-${structureToken}-${detailToken}-${areaToken}`,
        `exam-structure-${structureToken}-${detailToken}-${levelToken}`,
        `exam-structure-${structureToken}-${detailToken}`
      ]));
      const placeholders = candidateTemplateKeys.map(() => "?").join(", ");
      const templateRows = candidateTemplateKeys.length
        ? await query(
          `SELECT template_key, content
           FROM exam_templates
           WHERE institution_id = ?
             AND template_key IN (${placeholders})
             AND is_active = 1
           ORDER BY updated_at DESC`,
          [institutionId, ...candidateTemplateKeys]
        )
        : [];
      const templatesByKey = new Map((Array.isArray(templateRows) ? templateRows : []).map((row) => [cleanValue(row.template_key), row.content]));
      const matchedTemplateKey = candidateTemplateKeys.find((key) => templatesByKey.has(key)) || "";
      const templateSampleText = cleanOptionalValue(templatesByKey.get(matchedTemplateKey) || "") || "";
      const instRows = await query(
        `SELECT institution_name, letterhead_file_path
         FROM institutions
         WHERE id = ?
         LIMIT 1`,
        [institutionId]
      ).catch(() => []);
      const institutionName = cleanValue(instRows[0]?.institution_name || "");
      const letterheadHint = cleanOptionalValue(instRows[0]?.letterhead_file_path || "");
      const { hours: resolvedDurH, minutes: resolvedDurM, label: examDurationLabel } = examPaperResolveDurationParts(body);
      const seedEntropy = `${Date.now()}|${crypto.randomBytes(10).toString("hex")}|${uuidv4()}`;
      const seedKey = `${institutionId}|${selectedLearningArea}|${selectedSession}|${selectedYear}|${seedEntropy}`;
      let examBankConsume = null;
      let questionBankMcqPoolLoaded = 0;
      const examBankDisableMcqIntegration = ["1", "true", "yes", "on"].includes(
        String(process.env.EXAM_DISABLE_QUESTION_BANK_MCQ || "").trim().toLowerCase()
      );
      if (!examBankDisableMcqIntegration && institutionId) {
        try {
          const qbRowsAll = await query(
            `SELECT id, stem_text, mcq_json, strand, sub_strand, grade_or_form, status
             FROM exam_question_bank
             WHERE institution_id = ?
               AND learning_area = ?
               AND deleted_at IS NULL
               AND UPPER(IFNULL(question_type, '')) = 'MCQ'
               AND mcq_json IS NOT NULL
             ORDER BY updated_at DESC, id DESC
             LIMIT 900`,
            [institutionId, selectedLearningArea]
          );
          const qbCandidates = (Array.isArray(qbRowsAll) ? qbRowsAll : []).filter((row) => {
            if (!examPaperQuestionBankStatusAllowed(row?.status)) {
              return false;
            }
            if (!examPaperQuestionBankGradeMatchesRow(row, selectedGrade, selectedForm)) {
              return false;
            }
            if (!examPaperQuestionBankCoverageMatchesRow(row, selectedStrands, selectedSubStrands)) {
              return false;
            }
            if (!normalizeQuestionBankMcqForExam(row.mcq_json)) {
              return false;
            }
            const stemProbe = String(row.stem_text || "")
              .replace(/\s+/g, " ")
              .trim();
            return stemProbe.length >= 6;
          });
          questionBankMcqPoolLoaded = qbCandidates.length;
          if (questionBankMcqPoolLoaded) {
            const queue = examPaperShuffle(
              qbCandidates,
              examPaperMulberry32(examPaperHash32(`${seedKey}|exam-qbank-order`))
            );
            examBankConsume = {
              queue,
              consumed: 0,
              next() {
                return this.queue.length ? this.queue.shift() : null;
              },
              onConsumed() {
                this.consumed += 1;
              }
            };
          }
        } catch (_) {
          examBankConsume = null;
          questionBankMcqPoolLoaded = 0;
        }
      }
      let examBankConsumeStructured = null;
      let questionBankStructuredPoolLoaded = 0;
      const examBankDisableStructuredIntegration = ["1", "true", "yes", "on"].includes(
        String(process.env.EXAM_DISABLE_QUESTION_BANK_STRUCTURED || "").trim().toLowerCase()
      );
      if (!examBankDisableStructuredIntegration && institutionId) {
        try {
          const qbStructAll = await query(
            `SELECT id, stem_text, mcq_json, strand, sub_strand, grade_or_form, status, question_type
             FROM exam_question_bank
             WHERE institution_id = ?
               AND learning_area = ?
               AND deleted_at IS NULL
               AND UPPER(IFNULL(question_type, '')) <> 'MCQ'
             ORDER BY updated_at DESC, id DESC
             LIMIT 600`,
            [institutionId, selectedLearningArea]
          );
          const qbStructCandidates = (Array.isArray(qbStructAll) ? qbStructAll : []).filter((row) => {
            if (!examPaperQuestionBankStatusAllowed(row?.status)) {
              return false;
            }
            if (!examPaperQuestionBankGradeMatchesRow(row, selectedGrade, selectedForm)) {
              return false;
            }
            if (!examPaperQuestionBankCoverageMatchesRow(row, selectedStrands, selectedSubStrands)) {
              return false;
            }
            if (normalizeQuestionBankMcqForExam(row.mcq_json)) {
              return false;
            }
            const probe = String(row.stem_text || "")
              .replace(/\s+/g, " ")
              .trim();
            return probe.length >= 12;
          });
          questionBankStructuredPoolLoaded = qbStructCandidates.length;
          if (questionBankStructuredPoolLoaded) {
            const sq = examPaperShuffle(
              qbStructCandidates,
              examPaperMulberry32(examPaperHash32(`${seedKey}|exam-qbank-structured-order`))
            );
            examBankConsumeStructured = {
              queue: sq,
              consumed: 0,
              next() {
                return this.queue.length ? this.queue.shift() : null;
              },
              onConsumed() {
                this.consumed += 1;
              }
            };
          }
        } catch (_) {
          examBankConsumeStructured = null;
          questionBankStructuredPoolLoaded = 0;
        }
      }
      let aiStemOverrides = [];
      if (String(process.env.OPENAI_API_KEY || "").trim()) {
        try {
          aiStemOverrides = await generateExamStemsWithOpenAi({
            institutionId,
            learningArea: selectedLearningArea,
            gradeOrForm: selectedGrade || selectedForm || "",
            referenceRows,
            maxStems: 42
          });
        } catch (aiErr) {
          // eslint-disable-next-line no-console
          console.warn("[exam-ai] OpenAI stem pass skipped:", aiErr?.message || aiErr);
        }
      }
      const rawSocial = body.social_studies && typeof body.social_studies === "object" ? body.social_studies : {};
      const socialBM = Number(rawSocial.section_b_marks);
      const socialBQ = Number(rawSocial.section_b_questions);
      const examBundle = buildAdvancedExamText({
        title: cleanOptionalValue(body.title) || `${selectedSession || "Exam"} - ${selectedLearningArea}`,
        institutionName,
        letterheadHint,
        learningArea: selectedLearningArea,
        levelLabel: selectedGrade || selectedForm,
        stream: selectedStream,
        term: selectedTerm,
        academicYear: cleanOptionalValue(body.academic_year) || `${selectedYear}/${selectedYear + 1}`,
        examSession: selectedSession || "Exam",
        examDurationLabel,
        seedKey,
        structure: selectedStructure,
        structureDetail: cleanOptionalValue(selectedStructureDetail),
        percentageText,
        sectionAllocationText,
        outputMode: selectedOutputMode,
        templateSampleText,
        referenceRows,
        supplementalMaterialNotes,
        materialSnippets,
        socialStudiesSectionBMarks: Number.isFinite(socialBM) && socialBM >= 10 ? socialBM : null,
        socialStudiesSectionBQuestions: Number.isFinite(socialBQ) && socialBQ >= 3 ? socialBQ : null,
        aiStemOverrides,
        examBankConsume,
        examBankConsumeStructured
      });
      const learnerExamText = examBundle.learnerText;
      const teacherExamSupplement = examBundle.teacherSupplement || "";

      const result = await query(
        `INSERT INTO academic_exams
          (institution_id, title, grade, stream, subject, strand, sub_strand, notes_file_path, generated_exam_text, teacher_exam_supplement, term, year, created_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          institutionId,
          cleanOptionalValue(body.title) || `${selectedSession || "Auto Generated Exam"} - ${selectedLearningArea}`,
          selectedGrade || selectedForm || null,
          selectedStream || null,
          selectedLearningArea || null,
          primaryStrand || null,
          primarySubStrand || null,
          cleanOptionalValue(body.notes_file_path) || null,
          learnerExamText,
          teacherExamSupplement || null,
          selectedTerm || null,
          selectedYear || null,
          req.user.id
        ]
      );

      await auditLog(req.user, "AUTO_GENERATE_EXAM", "academic_exams", result.insertId);
      res.status(201).json({
        id: result.insertId,
        examText: learnerExamText,
        mcq_answer_key: examBundle.mcqAnswerKey || "",
        teacher_exam_supplement: teacherExamSupplement,
        exam_duration_hours: resolvedDurH,
        exam_duration_minutes: resolvedDurM,
        duration_label_compact: examDurationLabel,
        duration_label_spelled: examDurationLabel,
        notes_required: false,
        structure: selectedStructure,
        structure_detail: selectedStructureDetail || null,
        selected_strands: selectedStrands,
        selected_sub_strands: selectedSubStrands,
        output_mode: selectedOutputMode,
        percentage_allocation: percentageText,
        section_allocation: sectionAllocationText,
        used_curriculum_rows: referenceRows.length,
        used_material_rows: supplementalMaterialNotes ? supplementalMaterialNotes.split("\n").length : 0,
        ai_stems_used: aiStemOverrides.length,
        ai_stems_source: aiStemOverrides.length ? "openai" : "curriculum_template",
        question_bank_mcq_pool: questionBankMcqPoolLoaded,
        question_bank_mcqs_used: examBankConsume ? Number(examBankConsume.consumed) || 0 : 0,
        question_bank_mcqs_env_disabled: examBankDisableMcqIntegration,
        question_bank_structured_pool: questionBankStructuredPoolLoaded,
        question_bank_structured_used: examBankConsumeStructured ? Number(examBankConsumeStructured.consumed) || 0 : 0,
        question_bank_structured_env_disabled: examBankDisableStructuredIntegration
      });
    })
  );

  app.get(
    "/api/academic/performance/class-summary",
    auth,
    enforceModuleAccess(MODULE_KEYS.ACADEMIC_MARKS),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const summary = await query(
        `SELECT grade, stream, subject,
                ROUND(AVG(marks), 2) mean_score,
                ROUND(AVG(percentage), 2) mean_percentage
         FROM academic_marks
         WHERE institution_id = ?
         GROUP BY grade, stream, subject
         ORDER BY grade, stream, subject`,
        [req.user.institution_id]
      );
      res.json(summary);
    })
  );

  app.get(
    "/api/academic/performance/positions",
    auth,
    enforceModuleAccess(MODULE_KEYS.ACADEMIC_MARKS),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const rows = await query(
        `SELECT learner_id, learner_name, grade, stream, SUM(marks) total_score,
                ROUND(AVG(percentage), 2) mean_percentage
         FROM academic_marks
         WHERE institution_id = ?
         GROUP BY learner_id, learner_name, grade, stream
         ORDER BY grade, stream, total_score DESC`,
        [req.user.institution_id]
      );
      res.json(rows);
    })
  );

  // === rev43: Examination Management ΓÇö exam serial, result scripts, assessment report ===
  function buildExamSerialSegment({
    grade,
    form,
    learningArea,
    examType,
    term,
    year,
    stream,
    learnerSerialNumber
  }) {
    const bits = [
      String(grade || form || "GRADE").slice(0, 8).toUpperCase(),
      String(learningArea || "LA").slice(0, 3).toUpperCase(),
      String(examType || "EXM").slice(0, 3).toUpperCase(),
      String(term || "T").replace(/[^A-Z0-9]/gi, "").slice(0, 2).toUpperCase(),
      String(year || new Date().getFullYear()),
      stream ? String(stream).slice(0, 2).toUpperCase() : "XX",
      learnerSerialNumber ? `L${formatLearnerSerial(learnerSerialNumber)}` : "BULK"
    ];
    return bits.join("-");
  }

  function buildExamQrPayload({
    institutionId,
    institutionCode,
    learnerId,
    learnerName,
    admissionNumber,
    grade,
    form,
    learningArea,
    examType,
    term,
    year,
    stream,
    serial
  }) {
    const payload = {
      schema: "IMIS_EXAM_QR_V1",
      institution_id: Number(institutionId || 0) || null,
      institution_code: cleanOptionalValue(institutionCode),
      learner_id: learnerId ? Number(learnerId) : null,
      learner_name: cleanOptionalValue(learnerName),
      admission_number: cleanOptionalValue(admissionNumber),
      grade: cleanOptionalValue(grade || form),
      form_name: cleanOptionalValue(form),
      learning_area: cleanOptionalValue(learningArea),
      exam_type: cleanOptionalValue(examType),
      exam_session: cleanOptionalValue(examType),
      term: cleanOptionalValue(term),
      year: Number(year || 0) || null,
      stream: cleanOptionalValue(stream),
      serial: cleanOptionalValue(serial)
    };
    return `IMIS_EXAM_QR_V1|${JSON.stringify(payload)}`;
  }

  app.post(
    "/api/academic/exams/allocate-serials",
    auth,
    enforceAnyModuleAccess([MODULE_KEYS.ACADEMIC_EXAMS, MODULE_KEYS.CBC_CURRICULUM_EDITOR]),
    enforceRole(EXAM_ASSESSMENT_FULL_ACCESS_ROLES),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const body = req.body || {};
      const examId = Number(body.exam_id || body.academic_exam_id || 0) || 0;
      const grade = cleanValue(body.grade || "");
      const form = cleanValue(body.form_name || "");
      const learningArea = cleanValue(body.learning_area || body.subject || "");
      const examType = cleanValue(body.exam_type || "");
      const term = cleanValue(body.term || "");
      const year = Number(body.year || new Date().getFullYear());
      const stream = cleanValue(body.stream || "");
      const modeRaw = (cleanValue(body.mode || "per_learner") || "per_learner").toLowerCase();
      const mode = modeRaw === "per_stream" || modeRaw === "per_class" || modeRaw === "per_learner"
        ? modeRaw
        : "per_learner";
      if (!(grade || form) || !learningArea || !examType) {
        return res.status(400).json({ error: "grade/form, learning_area/subject and exam_type are required." });
      }
      if (examId > 0) {
        const examCols = await getExistingColumns("academic_exams", ["serials_processed_at"]);
        if (examCols.includes("serials_processed_at")) {
          const examRows = await query(
            `SELECT id, serials_processed_at FROM academic_exams WHERE id = ? AND institution_id = ? LIMIT 1`,
            [examId, institutionId]
          );
          if (!examRows.length) {
            return res.status(404).json({ error: "Exam record not found." });
          }
          if (examRows[0].serials_processed_at) {
            return res.status(409).json({
              error:
                "This exam has already been processed for serial numbers and QR payloads. Click Generate to create a new exam, then Process once."
            });
          }
        }
      }
      const learnerSerialColumns = await getExistingColumns("learners", ["learner_serial_number"]);
      const hasLearnerSerialColumn = learnerSerialColumns.includes("learner_serial_number");
      const learners = mode === "per_learner" || mode === "per_stream"
        ? await query(
            `SELECT id, full_name, admission_number, grade, stream${
              hasLearnerSerialColumn ? ", learner_serial_number" : ""
            }
             FROM learners
             WHERE institution_id = ?
               AND (grade = ? OR grade = ? OR ? = '')
               AND (stream = ? OR ? = '')
             ORDER BY full_name ASC`,
            [institutionId, grade || "", form || "", grade || form || "", stream || "", stream || ""]
          )
        : [{ id: null, full_name: "BULK", admission_number: "BULK", learner_serial_number: null }];
      const institutionRows = await query(
        `SELECT institution_code
         FROM institutions
         WHERE id = ?
         LIMIT 1`,
        [institutionId]
      ).catch(() => []);
      const institutionCode = cleanValue(institutionRows[0]?.institution_code || "");
      let serials = [];
      if (mode === "per_learner") {
        serials = learners.map((learner) => ({
          learner_id: learner.id,
          learner_serial_number: learner.learner_serial_number || null,
          learner_name: learner.full_name,
          admission_number: learner.admission_number,
          institution_id: institutionId,
          institution_code: institutionCode || null,
          grade: learner.grade || grade || form,
          learning_area: learningArea || null,
          stream: learner.stream || stream || null,
          serial: buildExamSerialSegment({
            grade, form, learningArea, examType, term, year, stream,
            learnerSerialNumber: learner.learner_serial_number || learner.id
          }),
          qr_payload: buildExamQrPayload({
            institutionId,
            institutionCode,
            learnerId: learner.id,
            learnerName: learner.full_name,
            admissionNumber: learner.admission_number,
            grade: learner.grade || grade,
            form,
            learningArea,
            examType,
            term,
            year,
            stream: learner.stream || stream,
            serial: buildExamSerialSegment({
              grade, form, learningArea, examType, term, year, stream,
              learnerSerialNumber: learner.learner_serial_number || learner.id
            })
          })
        }));
      } else if (mode === "per_stream") {
        const streams = Array.from(
          new Set(
            learners
              .map((learner) => cleanValue(learner.stream || "N/A"))
              .filter(Boolean)
          )
        );
        serials = streams.map((streamName, index) => ({
          learner_id: null,
          learner_serial_number: null,
          learner_name: `STREAM ${streamName}`,
          admission_number: "STREAM",
          institution_id: institutionId,
          institution_code: institutionCode || null,
          grade: grade || form,
          learning_area: learningArea || null,
          stream: streamName,
          serial: buildExamSerialSegment({
            grade, form, learningArea, examType, term, year, stream: streamName,
            learnerSerialNumber: index + 1
          }),
          qr_payload: buildExamQrPayload({
            institutionId,
            institutionCode,
            learnerId: null,
            learnerName: `STREAM ${streamName}`,
            admissionNumber: "STREAM",
            grade,
            form,
            learningArea,
            examType,
            term,
            year,
            stream: streamName,
            serial: buildExamSerialSegment({
              grade, form, learningArea, examType, term, year, stream: streamName,
              learnerSerialNumber: index + 1
            })
          })
        }));
      } else {
        serials = [{
          learner_id: null,
          learner_serial_number: null,
          learner_name: "CLASS",
          admission_number: "CLASS",
          institution_id: institutionId,
          institution_code: institutionCode || null,
          grade: grade || form,
          learning_area: learningArea || null,
          stream: stream || "N/A",
          serial: buildExamSerialSegment({
            grade, form, learningArea, examType, term, year, stream: stream || "N/A",
            learnerSerialNumber: null
          }),
          qr_payload: buildExamQrPayload({
            institutionId,
            institutionCode,
            learnerId: null,
            learnerName: "CLASS",
            admissionNumber: "CLASS",
            grade,
            form,
            learningArea,
            examType,
            term,
            year,
            stream: stream || "N/A",
            serial: buildExamSerialSegment({
              grade, form, learningArea, examType, term, year, stream: stream || "N/A",
              learnerSerialNumber: null
            })
          })
        }];
      }
      if (examId > 0) {
        const examCols = await getExistingColumns("academic_exams", ["serials_processed_at"]);
        if (examCols.includes("serials_processed_at")) {
          await query(
            `UPDATE academic_exams SET serials_processed_at = UTC_TIMESTAMP() WHERE id = ? AND institution_id = ?`,
            [examId, institutionId]
          );
        }
      }
      res.json({ count: serials.length, mode, serials });
    })
  );

  app.post(
    "/api/academic/exams/resolve-serial",
    auth,
    enforceAnyModuleAccess([MODULE_KEYS.ACADEMIC_EXAMS, MODULE_KEYS.CBC_CURRICULUM_EDITOR, MODULE_KEYS.ACADEMIC_MARKS]),
    enforceRole(EXAM_ASSESSMENT_FULL_ACCESS_ROLES),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const body = req.body || {};
      const targetSerial = cleanValue(body.serial || body.serial_number || "");
      const grade = cleanValue(body.grade || "");
      const form = cleanValue(body.form_name || "");
      const learningArea = cleanValue(body.learning_area || body.subject || "");
      const examType = cleanValue(body.exam_type || "");
      const term = cleanValue(body.term || "");
      const year = Number(body.year || 0);
      const stream = cleanValue(body.stream || "");
      if (!targetSerial) {
        return res.status(400).json({ error: "serial is required." });
      }
      if (!(grade || form) || !learningArea || !examType || !Number.isFinite(year) || year < 2000) {
        return res.status(400).json({
          error: "grade/form_name, learning_area, exam_type and a valid academic year are required to resolve a serial."
        });
      }
      const institutionId = Number(req.user.institution_id);
      const learnerSerialColumns = await getExistingColumns("learners", ["learner_serial_number"]);
      const hasLearnerSerialColumn = learnerSerialColumns.includes("learner_serial_number");
      const learners = await query(
        `SELECT id, full_name, admission_number, grade, stream${hasLearnerSerialColumn ? ", learner_serial_number" : ""}
         FROM learners
         WHERE institution_id = ?
           AND (grade = ? OR grade = ? OR ? = '')
           AND (stream = ? OR ? = '')
         ORDER BY full_name ASC`,
        [institutionId, grade || "", form || "", grade || form || "", stream || "", stream || ""]
      );
      const institutionRows = await query(
        `SELECT institution_code
         FROM institutions
         WHERE id = ?
         LIMIT 1`,
        [institutionId]
      ).catch(() => []);
      const institutionCode = cleanValue(institutionRows[0]?.institution_code || "");
      for (const learner of learners) {
        const computed = buildExamSerialSegment({
          grade,
          form,
          learningArea,
          examType,
          term,
          year,
          stream: learner.stream || stream || "",
          learnerSerialNumber: learner.learner_serial_number || learner.id
        });
        if (computed === targetSerial) {
          return res.json({
            match: true,
            learner: {
              id: learner.id,
              full_name: learner.full_name,
              admission_number: learner.admission_number,
              grade: learner.grade,
              stream: learner.stream
            },
            serial: computed,
            qr_payload: buildExamQrPayload({
              institutionId,
              institutionCode,
              learnerId: learner.id,
              learnerName: learner.full_name,
              admissionNumber: learner.admission_number,
              grade: learner.grade || grade,
              form,
              learningArea,
              examType,
              term,
              year,
              stream: learner.stream || stream,
              serial: computed
            })
          });
        }
      }
      res.status(404).json({ match: false, error: "No learner matched this serial for the provided exam filters." });
    })
  );

  app.post(
    "/api/academic/exams/serials/qr.png",
    auth,
    enforceAnyModuleAccess([MODULE_KEYS.ACADEMIC_EXAMS, MODULE_KEYS.CBC_CURRICULUM_EDITOR, MODULE_KEYS.ACADEMIC_MARKS]),
    enforceRole(EXAM_ASSESSMENT_FULL_ACCESS_ROLES),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const payload = cleanValue(req.body?.payload || "");
      if (!payload) return res.status(400).json({ error: "payload is required." });
      if (payload.length > 2400) return res.status(400).json({ error: "QR payload is too long." });
      try {
        const QRCode = require("qrcode");
        const pngBuffer = await QRCode.toBuffer(payload, {
          type: "png",
          margin: 1,
          width: 260,
          errorCorrectionLevel: "M"
        });
        res.setHeader("Content-Type", "image/png");
        res.setHeader("Cache-Control", "no-store");
        return res.send(pngBuffer);
      } catch (error) {
        return res.status(500).json({ error: `Unable to generate exam QR code: ${error?.message || "Unknown error"}` });
      }
    })
  );

  app.get(
    "/api/academic/results/ranked",
    auth,
    enforceAnyModuleAccess([MODULE_KEYS.ACADEMIC_MARKS, MODULE_KEYS.CBC_CURRICULUM_EDITOR]),
    enforceRole([ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.TEACHER]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const grade = cleanValue(req.query?.grade || "");
      const stream = cleanValue(req.query?.stream || "");
      const term = cleanValue(req.query?.term || "");
      const year = Number(req.query?.year || new Date().getFullYear());
      const rows = await query(
        `SELECT learner_id, learner_name, grade, stream,
                AVG(percentage) AS avg_pct,
                SUM(marks) AS total_marks
         FROM academic_marks
         WHERE institution_id = ?
           AND (? = '' OR grade = ?)
           AND (? = '' OR stream = ?)
           AND (? = '' OR term = ?)
           AND (? = 0 OR year = ?)
         GROUP BY learner_id, learner_name, grade, stream
         ORDER BY avg_pct DESC, total_marks DESC`,
        [institutionId, grade, grade, stream, stream, term, term, year, year]
      );
      const ranked = rows.map((r, idx) => ({
        position: idx + 1,
        ...r,
        avg_pct: r.avg_pct == null ? 0 : Number(r.avg_pct).toFixed(2)
      }));
      res.json({ filters: { grade, stream, term, year }, ranked });
    })
  );

  app.get(
    "/api/academic/assessment-report/:learnerId",
    auth,
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.SYSTEM_ADMINISTRATOR,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.SENIOR_TEACHER,
      ROLES.HEAD_OF_DEPARTMENT,
      ROLES.TEACHER,
      ROLES.PARENT,
      ROLES.LEARNER
    ]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const learnerId = Number(req.params.learnerId || 0);
      if (!learnerId) return res.status(400).json({ error: "learner id required." });
      const role = normalizeRole(req.user.role);
      if (role === ROLES.PARENT || role === ROLES.LEARNER) {
        if (Number(req.user.learner_id) !== learnerId) {
          return res.status(403).json({ error: "You can only view your linked learner's assessment report." });
        }
      }
      const learnerRows = await query(
        `SELECT l.*, i.institution_name, i.institution_code, i.login_hero_image_path
         FROM learners l
         LEFT JOIN institutions i ON i.id = l.institution_id
         WHERE l.id = ? AND l.institution_id = ? LIMIT 1`,
        [learnerId, institutionId]
      );
      if (!learnerRows.length) return res.status(404).json({ error: "Learner not found." });
      const learner = learnerRows[0];
      const marks = await query(
        `SELECT exam_type, subject, marks, percentage, cbc_grade_band, term, year
         FROM academic_marks
         WHERE institution_id = ? AND learner_id = ?
         ORDER BY year ASC, term ASC`,
        [institutionId, learnerId]
      );
      const byPeriod = {};
      marks.forEach((m) => {
        const key = `${m.year || ""}-${m.term || ""}`;
        if (!byPeriod[key]) byPeriod[key] = { year: m.year, term: m.term, subjects: [] };
        byPeriod[key].subjects.push(m);
      });
      const trend = Object.values(byPeriod)
        .sort((a, b) => `${a.year}-${a.term}`.localeCompare(`${b.year}-${b.term}`))
        .map((p) => {
          const sum = p.subjects.reduce((acc, m) => acc + Number(m.percentage || 0), 0);
          const avg = p.subjects.length ? Number((sum / p.subjects.length).toFixed(2)) : 0;
          return { year: p.year, term: p.term, avg, count: p.subjects.length };
        });
      res.json({
        learner: {
          id: learner.id,
          full_name: learner.full_name,
          grade: learner.grade,
          stream: learner.stream,
          admission_number: learner.admission_number
        },
        institution: {
          name: learner.institution_name,
          code: learner.institution_code,
          logo_url: learner.login_hero_image_path || null
        },
        marks,
        performance_trend: trend
      });
    })
  );

  const EXAM_TEMPLATE_KEY_ALLOWLIST = new Set([
    "exam-paper",
    "mark-sheet",
    "assessment-report",
    "progress-report",
    "teacher-notes"
  ]);

  const EXAM_SETTINGS_DEFAULTS = {
    auto_save_enabled: true,
    auto_save_interval_sec: 90,
    strict_cbc_validation: true,
    background_processing_enabled: true,
    realtime_sync_enabled: false,
    offline_cache_enabled: true
  };
  const MAX_EXAM_TEMPLATE_NAME_LENGTH = 180;
  const MAX_EXAM_TEMPLATE_CONTENT_LENGTH = 200000;

  function normalizeExamTemplateKey(value = "") {
    const key = cleanValue(value || "").toLowerCase();
    if (EXAM_TEMPLATE_KEY_ALLOWLIST.has(key)) return key;
    if (/^exam-structure-[a-z0-9_-]+$/.test(key)) return key;
    return "exam-paper";
  }

  function normalizeArchiveStatus(value = "") {
    const normalized = cleanValue(value || "").toUpperCase();
    return normalized === "ACTIVE" || normalized === "ARCHIVED" ? normalized : "ARCHIVED";
  }

  function readExamFilterInputs(queryParams = {}) {
    const grade = cleanValue(queryParams?.grade || "");
    const formName = cleanValue(queryParams?.form_name || "");
    const stream = cleanValue(queryParams?.stream || "");
    const term = cleanValue(queryParams?.term || "");
    const yearRaw = Number(queryParams?.year || 0);
    return {
      classFilter: grade || formName,
      stream,
      term,
      year: Number.isFinite(yearRaw) && yearRaw > 0 ? yearRaw : null
    };
  }

  app.get(
    "/api/examinations/analytics/overview",
    auth,
    enforceModuleAccess(MODULE_KEYS.CBC_CURRICULUM_EDITOR),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const [curriculumCountRows, materialCountRows, examCountRows, marksCountRows, learnerCountRows, meanRows] = await Promise.all([
        query("SELECT COUNT(*) AS total FROM cbc_curriculum_entries WHERE institution_id = ?", [institutionId]),
        query("SELECT COUNT(*) AS total FROM teacher_resources WHERE institution_id = ?", [institutionId]),
        query("SELECT COUNT(*) AS total FROM academic_exams WHERE institution_id = ?", [institutionId]),
        query("SELECT COUNT(*) AS total FROM academic_marks WHERE institution_id = ?", [institutionId]),
        query("SELECT COUNT(DISTINCT learner_id) AS total FROM academic_marks WHERE institution_id = ?", [institutionId]),
        query("SELECT ROUND(AVG(marks), 2) AS mean_marks FROM academic_marks WHERE institution_id = ?", [institutionId])
      ]);
      const [curriculumByAreaRows, marksByAreaRows] = await Promise.all([
        query(
          `SELECT learning_area, COUNT(*) AS entry_count
           FROM cbc_curriculum_entries
           WHERE institution_id = ?
           GROUP BY learning_area
           ORDER BY learning_area ASC`,
          [institutionId]
        ),
        query(
          `SELECT subject AS learning_area, ROUND(AVG(marks), 2) AS avg_marks, ROUND(AVG(percentage), 2) AS avg_percentage
           FROM academic_marks
           WHERE institution_id = ?
           GROUP BY subject
           ORDER BY subject ASC`,
          [institutionId]
        )
      ]);
      const marksByAreaMap = new Map(marksByAreaRows.map((row) => [cleanValue(row.learning_area), row]));
      const allAreas = Array.from(
        new Set([
          ...curriculumByAreaRows.map((row) => cleanValue(row.learning_area)),
          ...marksByAreaRows.map((row) => cleanValue(row.learning_area))
        ].filter(Boolean))
      ).sort((a, b) => a.localeCompare(b));
      const byLearningArea = allAreas.map((learningArea) => {
        const curriculum = curriculumByAreaRows.find((row) => cleanValue(row.learning_area) === learningArea);
        const marks = marksByAreaMap.get(learningArea);
        return {
          learning_area: learningArea,
          entry_count: Number(curriculum?.entry_count || 0),
          avg_marks: Number(marks?.avg_marks || 0).toFixed(2),
          avg_percentage: Number(marks?.avg_percentage || 0).toFixed(2)
        };
      });
      res.json({
        counters: {
          curriculum_rows: Number(curriculumCountRows[0]?.total || 0),
          learning_materials: Number(materialCountRows[0]?.total || 0),
          generated_exams: Number(examCountRows[0]?.total || 0),
          marks_records: Number(marksCountRows[0]?.total || 0),
          assessed_learners: Number(learnerCountRows[0]?.total || 0),
          mean_marks: Number(meanRows[0]?.mean_marks || 0).toFixed(2)
        },
        by_learning_area: byLearningArea
      });
    })
  );

  app.post(
    "/api/examinations/ai-copilot/recommendations",
    auth,
    enforceModuleAccess(MODULE_KEYS.CBC_CURRICULUM_EDITOR),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const grade = cleanOptionalValue(req.body?.grade);
      const formName = cleanOptionalValue(req.body?.form_name);
      const learningArea = cleanOptionalValue(req.body?.learning_area);
      const scopedLevel = cleanValue(grade || formName || "");
      const [curriculumRows, examRows, marksRows, lowBandRows] = await Promise.all([
        query(
          `SELECT COUNT(*) AS total
           FROM cbc_curriculum_entries
           WHERE institution_id = ?
             AND (? = '' OR grade = ?)
             AND (? = '' OR form_name = ?)
             AND (? = '' OR learning_area = ?)`,
          [institutionId, cleanValue(grade), cleanValue(grade), cleanValue(formName), cleanValue(formName), cleanValue(learningArea), cleanValue(learningArea)]
        ),
        query(
          `SELECT COUNT(*) AS total
           FROM academic_exams
           WHERE institution_id = ?
             AND (? = '' OR grade = ?)
             AND (? = '' OR subject = ?)`,
          [institutionId, scopedLevel, scopedLevel, cleanValue(learningArea), cleanValue(learningArea)]
        ),
        query(
          `SELECT COUNT(*) AS total, ROUND(AVG(percentage), 2) AS avg_percentage
           FROM academic_marks
           WHERE institution_id = ?
             AND (? = '' OR grade = ?)
             AND (? = '' OR subject = ?)`,
          [institutionId, scopedLevel, scopedLevel, cleanValue(learningArea), cleanValue(learningArea)]
        ),
        query(
          `SELECT subject, COUNT(*) AS total
           FROM academic_marks
           WHERE institution_id = ?
             AND cbc_grade_band IN ('BE', 'ABSENT')
             AND (? = '' OR grade = ?)
           GROUP BY subject
           ORDER BY total DESC
           LIMIT 8`,
          [institutionId, scopedLevel, scopedLevel]
        )
      ]);
      const curriculumCount = Number(curriculumRows[0]?.total || 0);
      const generatedExamCount = Number(examRows[0]?.total || 0);
      const marksCount = Number(marksRows[0]?.total || 0);
      const avgPct = Number(marksRows[0]?.avg_percentage || 0);
      const actions = [];
      if (curriculumCount < 20) {
        actions.push("Curriculum coverage is low for selected scope. Import strands/sub-strands first.");
      }
      if (generatedExamCount === 0) {
        actions.push("No generated exams found. Use Exam Generation to create at least one structured paper.");
      }
      if (marksCount === 0) {
        actions.push("No marks records found. Use Exam Entry to unlock scripts and progression analytics.");
      }
      if (marksCount > 0 && avgPct < 45) {
        actions.push("Average performance is below 45%. Prioritize remediation plans and targeted revision papers.");
      }
      if (Array.isArray(lowBandRows) && lowBandRows.length) {
        actions.push(`Focus intervention learning areas: ${lowBandRows.map((row) => cleanValue(row.subject)).filter(Boolean).join(", ")}.`);
      }
      if (!actions.length) {
        actions.push("Data quality and performance posture look stable. Proceed with archive + compliance reporting cycle.");
      }
      res.json({
        scope: {
          grade: grade || null,
          form_name: formName || null,
          learning_area: learningArea || null
        },
        metrics: {
          curriculum_rows: curriculumCount,
          generated_exams: generatedExamCount,
          marks_rows: marksCount,
          avg_percentage: avgPct
        },
        ai_actions: actions,
        intervention_subjects: lowBandRows
      });
    })
  );

  app.get(
    "/api/examinations/gradebook/overview",
    auth,
    enforceModuleAccess(MODULE_KEYS.CBC_CURRICULUM_EDITOR),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const filters = readExamFilterInputs(req.query);
      const baseParams = [
        institutionId,
        filters.classFilter,
        filters.classFilter,
        filters.stream,
        filters.stream,
        filters.term,
        filters.term,
        filters.year,
        filters.year
      ];
      const [summaryRows, learnerRows, bandRows, detailedRows] = await Promise.all([
        query(
          `SELECT subject,
                  COUNT(*) AS total_entries,
                  ROUND(AVG(marks), 2) AS avg_marks,
                  ROUND(AVG(percentage), 2) AS avg_percentage
           FROM academic_marks
           WHERE institution_id = ?
             AND (? = '' OR grade = ?)
             AND (? = '' OR stream = ?)
             AND (? = '' OR term = ?)
             AND (? IS NULL OR year = ?)
           GROUP BY subject
           ORDER BY subject ASC`,
          baseParams
        ),
        query(
          `SELECT learner_id,
                  learner_name,
                  grade,
                  stream,
                  ROUND(AVG(percentage), 2) AS mean_percentage,
                  ROUND(SUM(marks), 2) AS total_marks,
                  COUNT(*) AS subject_count
           FROM academic_marks
           WHERE institution_id = ?
             AND (? = '' OR grade = ?)
             AND (? = '' OR stream = ?)
             AND (? = '' OR term = ?)
             AND (? IS NULL OR year = ?)
           GROUP BY learner_id, learner_name, grade, stream
           ORDER BY mean_percentage DESC, learner_name ASC
           LIMIT 600`,
          baseParams
        ),
        query(
          `SELECT cbc_grade_band,
                  COUNT(*) AS total
           FROM academic_marks
           WHERE institution_id = ?
             AND (? = '' OR grade = ?)
             AND (? = '' OR stream = ?)
             AND (? = '' OR term = ?)
             AND (? IS NULL OR year = ?)
           GROUP BY cbc_grade_band
           ORDER BY total DESC`,
          baseParams
        ),
        query(
          `SELECT learner_id,
                  learner_name,
                  grade,
                  stream,
                  exam_type,
                  subject,
                  marks,
                  percentage,
                  cbc_grade_band,
                  term,
                  year,
                  updated_at
           FROM academic_marks
           WHERE institution_id = ?
             AND (? = '' OR grade = ?)
             AND (? = '' OR stream = ?)
             AND (? = '' OR term = ?)
             AND (? IS NULL OR year = ?)
           ORDER BY updated_at DESC
           LIMIT 1200`,
          baseParams
        )
      ]);
      res.json({
        filters,
        totals: {
          subjects: summaryRows.length,
          learners: learnerRows.length,
          marks_rows: detailedRows.length
        },
        by_subject: summaryRows.map((row) => ({
          subject: cleanValue(row.subject),
          total_entries: Number(row.total_entries || 0),
          avg_marks: Number(row.avg_marks || 0),
          avg_percentage: Number(row.avg_percentage || 0)
        })),
        learner_gradebook: learnerRows.map((row) => ({
          learner_id: Number(row.learner_id || 0),
          learner_name: cleanValue(row.learner_name),
          grade: cleanValue(row.grade),
          stream: cleanValue(row.stream),
          mean_percentage: Number(row.mean_percentage || 0),
          total_marks: Number(row.total_marks || 0),
          subject_count: Number(row.subject_count || 0)
        })),
        competency_distribution: bandRows.map((row) => ({
          cbc_grade_band: cleanValue(row.cbc_grade_band || "UNSET"),
          total: Number(row.total || 0)
        })),
        rows: detailedRows
      });
    })
  );

  app.get(
    "/api/examinations/assessment-tracking/overview",
    auth,
    enforceModuleAccess(MODULE_KEYS.CBC_CURRICULUM_EDITOR),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const filters = readExamFilterInputs(req.query);
      const params = [
        institutionId,
        filters.classFilter,
        filters.classFilter,
        filters.stream,
        filters.stream,
        filters.term,
        filters.term,
        filters.year,
        filters.year
      ];
      const [learnerTrackingRows, subjectTrackingRows, atRiskRows, examTypeRows] = await Promise.all([
        query(
          `SELECT learner_id,
                  learner_name,
                  grade,
                  stream,
                  COUNT(*) AS assessments_done,
                  ROUND(AVG(percentage), 2) AS avg_percentage,
                  ROUND(MAX(percentage), 2) AS best_percentage,
                  ROUND(MIN(percentage), 2) AS lowest_percentage,
                  SUM(CASE WHEN cbc_grade_band = 'ABSENT' THEN 1 ELSE 0 END) AS absent_count
           FROM academic_marks
           WHERE institution_id = ?
             AND (? = '' OR grade = ?)
             AND (? = '' OR stream = ?)
             AND (? = '' OR term = ?)
             AND (? IS NULL OR year = ?)
           GROUP BY learner_id, learner_name, grade, stream
           ORDER BY avg_percentage DESC, learner_name ASC
           LIMIT 800`,
          params
        ),
        query(
          `SELECT subject,
                  COUNT(*) AS total_assessments,
                  ROUND(AVG(percentage), 2) AS avg_percentage,
                  SUM(CASE WHEN cbc_grade_band IN ('EE', 'ME') THEN 1 ELSE 0 END) AS proficient_count,
                  SUM(CASE WHEN cbc_grade_band IN ('BE', 'ABSENT') THEN 1 ELSE 0 END) AS intervention_count
           FROM academic_marks
           WHERE institution_id = ?
             AND (? = '' OR grade = ?)
             AND (? = '' OR stream = ?)
             AND (? = '' OR term = ?)
             AND (? IS NULL OR year = ?)
           GROUP BY subject
           ORDER BY subject ASC`,
          params
        ),
        query(
          `SELECT learner_id,
                  learner_name,
                  grade,
                  stream,
                  ROUND(AVG(percentage), 2) AS avg_percentage,
                  COUNT(*) AS rows_count
           FROM academic_marks
           WHERE institution_id = ?
             AND (? = '' OR grade = ?)
             AND (? = '' OR stream = ?)
             AND (? = '' OR term = ?)
             AND (? IS NULL OR year = ?)
           GROUP BY learner_id, learner_name, grade, stream
           HAVING AVG(percentage) < 40
           ORDER BY avg_percentage ASC
           LIMIT 200`,
          params
        ),
        query(
          `SELECT exam_type,
                  COUNT(*) AS total_entries,
                  ROUND(AVG(percentage), 2) AS avg_percentage
           FROM academic_marks
           WHERE institution_id = ?
             AND (? = '' OR grade = ?)
             AND (? = '' OR stream = ?)
             AND (? = '' OR term = ?)
             AND (? IS NULL OR year = ?)
           GROUP BY exam_type
           ORDER BY total_entries DESC, exam_type ASC`,
          params
        )
      ]);
      res.json({
        filters,
        learner_tracking: learnerTrackingRows,
        by_subject: subjectTrackingRows,
        by_exam_type: examTypeRows,
        intervention_watchlist: atRiskRows
      });
    })
  );

  app.get(
    "/api/examinations/portals/overview",
    auth,
    enforceModuleAccess(MODULE_KEYS.CBC_CURRICULUM_EDITOR),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const [learnerTotalsRows, assessedRows, parentMessageRows, topRows] = await Promise.all([
        query(
          `SELECT COUNT(*) AS total_learners,
                  SUM(CASE WHEN COALESCE(parent_phone, '') <> '' OR COALESCE(parent_email, '') <> '' OR COALESCE(parent_full_name, '') <> '' THEN 1 ELSE 0 END) AS learners_with_parent_profile
           FROM learners
           WHERE institution_id = ?`,
          [institutionId]
        ),
        query(
          `SELECT COUNT(DISTINCT learner_id) AS assessed_learners
           FROM academic_marks
           WHERE institution_id = ?`,
          [institutionId]
        ),
        query(
          `SELECT status, COUNT(*) AS total
           FROM communication_messages
           WHERE institution_id = ?
             AND UPPER(COALESCE(recipient_role, '')) IN ('PARENT', 'PARENT/GUARDIAN', 'LEARNER', 'STUDENT')
           GROUP BY status
           ORDER BY total DESC`,
          [institutionId]
        ),
        query(
          `SELECT m.learner_id,
                  m.learner_name,
                  l.admission_number,
                  l.grade,
                  l.stream,
                  ROUND(AVG(m.percentage), 2) AS avg_percentage,
                  COUNT(*) AS exams_done
           FROM academic_marks m
           LEFT JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
           WHERE m.institution_id = ?
           GROUP BY m.learner_id, m.learner_name, l.admission_number, l.grade, l.stream
           ORDER BY avg_percentage DESC, exams_done DESC
           LIMIT 15`,
          [institutionId]
        )
      ]);
      const totalLearners = Number(learnerTotalsRows[0]?.total_learners || 0);
      const learnersWithParentProfile = Number(learnerTotalsRows[0]?.learners_with_parent_profile || 0);
      const assessedLearners = Number(assessedRows[0]?.assessed_learners || 0);
      const parentEngagementRate = totalLearners > 0
        ? Number(((learnersWithParentProfile / totalLearners) * 100).toFixed(2))
        : 0;
      const learnerPortalCoverageRate = totalLearners > 0
        ? Number(((assessedLearners / totalLearners) * 100).toFixed(2))
        : 0;
      res.json({
        counters: {
          total_learners: totalLearners,
          learners_with_parent_profile: learnersWithParentProfile,
          assessed_learners: assessedLearners,
          parent_engagement_rate_pct: parentEngagementRate,
          learner_portal_coverage_rate_pct: learnerPortalCoverageRate
        },
        communication_status: parentMessageRows.map((row) => ({
          status: cleanValue(row.status || "Queued"),
          total: Number(row.total || 0)
        })),
        learner_portal_feed: topRows
      });
    })
  );

  app.get(
    "/api/examinations/compliance/overview",
    auth,
    enforceModuleAccess(MODULE_KEYS.CBC_CURRICULUM_EDITOR),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const [learnerRows, markRows, curriculumRows, missingRows] = await Promise.all([
        query(
          `SELECT COUNT(*) AS total_learners,
                  SUM(CASE WHEN COALESCE(admission_number, '') <> '' THEN 1 ELSE 0 END) AS admission_ready,
                  SUM(CASE WHEN COALESCE(upi_number, '') <> '' THEN 1 ELSE 0 END) AS upi_ready,
                  SUM(CASE WHEN COALESCE(birth_certificate_number, '') <> '' THEN 1 ELSE 0 END) AS birth_cert_ready,
                  SUM(CASE WHEN COALESCE(parent_phone, '') <> '' OR COALESCE(parent_email, '') <> '' THEN 1 ELSE 0 END) AS contact_ready
           FROM learners
           WHERE institution_id = ?`,
          [institutionId]
        ),
        query(
          `SELECT COUNT(*) AS total_marks,
                  SUM(CASE WHEN COALESCE(exam_type, '') <> '' THEN 1 ELSE 0 END) AS exam_type_ready,
                  SUM(CASE WHEN COALESCE(term, '') <> '' THEN 1 ELSE 0 END) AS term_ready,
                  SUM(CASE WHEN year IS NOT NULL THEN 1 ELSE 0 END) AS year_ready,
                  SUM(CASE WHEN COALESCE(cbc_grade_band, '') <> '' THEN 1 ELSE 0 END) AS competency_ready
           FROM academic_marks
           WHERE institution_id = ?`,
          [institutionId]
        ),
        query(
          `SELECT COUNT(*) AS curriculum_rows,
                  COUNT(DISTINCT learning_area) AS mapped_learning_areas,
                  COUNT(DISTINCT grade) AS mapped_grades
           FROM cbc_curriculum_entries
           WHERE institution_id = ?`,
          [institutionId]
        ),
        query(
          `SELECT l.id,
                  l.full_name,
                  l.admission_number,
                  l.grade,
                  l.stream
           FROM learners l
           LEFT JOIN academic_marks m
             ON m.learner_id = l.id
            AND m.institution_id = l.institution_id
           WHERE l.institution_id = ?
           GROUP BY l.id, l.full_name, l.admission_number, l.grade, l.stream
           HAVING COUNT(m.id) = 0
           ORDER BY l.full_name ASC
           LIMIT 300`,
          [institutionId]
        )
      ]);
      const learnerStats = learnerRows[0] || {};
      const markStats = markRows[0] || {};
      const curriculumStats = curriculumRows[0] || {};
      const totalLearners = Number(learnerStats.total_learners || 0);
      const totalMarks = Number(markStats.total_marks || 0);
      const pct = (value, total) => (total > 0 ? Number(((Number(value || 0) / total) * 100).toFixed(2)) : 0);
      res.json({
        coverage: {
          learner_registry: {
            total: totalLearners,
            admission_ready_pct: pct(learnerStats.admission_ready, totalLearners),
            upi_ready_pct: pct(learnerStats.upi_ready, totalLearners),
            birth_cert_ready_pct: pct(learnerStats.birth_cert_ready, totalLearners),
            contact_ready_pct: pct(learnerStats.contact_ready, totalLearners)
          },
          marks_registry: {
            total: totalMarks,
            exam_type_ready_pct: pct(markStats.exam_type_ready, totalMarks),
            term_ready_pct: pct(markStats.term_ready, totalMarks),
            year_ready_pct: pct(markStats.year_ready, totalMarks),
            competency_ready_pct: pct(markStats.competency_ready, totalMarks)
          },
          curriculum_registry: {
            curriculum_rows: Number(curriculumStats.curriculum_rows || 0),
            mapped_learning_areas: Number(curriculumStats.mapped_learning_areas || 0),
            mapped_grades: Number(curriculumStats.mapped_grades || 0)
          }
        },
        learners_without_assessment: missingRows
      });
    })
  );

  app.get(
    "/api/examinations/lifecycle/timeline",
    auth,
    enforceModuleAccess(MODULE_KEYS.CBC_CURRICULUM_EDITOR),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const learnerId = Number(req.query?.learner_id || 0) || null;
      const [examEvents, markEvents, archiveEvents, templateEvents, totals] = await Promise.all([
        query(
          `SELECT id,
                  title,
                  subject,
                  grade,
                  stream,
                  term,
                  year,
                  created_at
           FROM academic_exams
           WHERE institution_id = ?
           ORDER BY created_at DESC
           LIMIT 300`,
          [institutionId]
        ),
        query(
          `SELECT id,
                  learner_id,
                  learner_name,
                  subject,
                  exam_type,
                  grade,
                  stream,
                  term,
                  year,
                  percentage,
                  updated_at
           FROM academic_marks
           WHERE institution_id = ?
             AND (? IS NULL OR learner_id = ?)
           ORDER BY updated_at DESC
           LIMIT 1200`,
          [institutionId, learnerId, learnerId]
        ),
        query(
          `SELECT id,
                  archive_type,
                  title,
                  status,
                  archived_at
           FROM exam_archives
           WHERE institution_id = ?
           ORDER BY archived_at DESC
           LIMIT 300`,
          [institutionId]
        ),
        query(
          `SELECT id,
                  template_key,
                  template_name,
                  version_tag,
                  created_at,
                  updated_at
           FROM exam_templates
           WHERE institution_id = ?
             AND is_active = 1
           ORDER BY updated_at DESC
           LIMIT 200`,
          [institutionId]
        ),
        query(
          `SELECT
            (SELECT COUNT(*) FROM cbc_curriculum_entries WHERE institution_id = ?) AS curriculum_rows,
            (SELECT COUNT(*) FROM academic_exams WHERE institution_id = ?) AS generated_exams,
            (SELECT COUNT(*) FROM academic_marks WHERE institution_id = ?) AS marks_rows,
            (SELECT COUNT(*) FROM exam_archives WHERE institution_id = ?) AS archived_rows`,
          [institutionId, institutionId, institutionId, institutionId]
        )
      ]);
      const timelineRows = [
        ...examEvents.map((row) => ({
          event_type: "EXAM_GENERATED",
          entity_type: "academic_exams",
          entity_id: Number(row.id || 0),
          title: cleanValue(row.title || row.subject || "Generated exam"),
          details: {
            subject: cleanValue(row.subject),
            level: cleanValue(row.grade),
            stream: cleanValue(row.stream),
            term: cleanValue(row.term),
            year: Number(row.year || 0) || null
          },
          occurred_at: row.created_at
        })),
        ...markEvents.map((row) => ({
          event_type: "MARK_ENTRY",
          entity_type: "academic_marks",
          entity_id: Number(row.id || 0),
          title: `${cleanValue(row.learner_name || "Learner")} ┬╖ ${cleanValue(row.subject || "Learning Area")}`,
          details: {
            learner_id: Number(row.learner_id || 0),
            exam_type: cleanValue(row.exam_type),
            level: cleanValue(row.grade),
            stream: cleanValue(row.stream),
            term: cleanValue(row.term),
            year: Number(row.year || 0) || null,
            percentage: Number(row.percentage || 0)
          },
          occurred_at: row.updated_at
        })),
        ...archiveEvents.map((row) => ({
          event_type: "ARCHIVE_EVENT",
          entity_type: "exam_archives",
          entity_id: Number(row.id || 0),
          title: cleanValue(row.title || row.archive_type || "Archive event"),
          details: {
            archive_type: cleanValue(row.archive_type),
            status: cleanValue(row.status)
          },
          occurred_at: row.archived_at
        })),
        ...templateEvents.map((row) => ({
          event_type: "TEMPLATE_UPDATE",
          entity_type: "exam_templates",
          entity_id: Number(row.id || 0),
          title: `${cleanValue(row.template_name || "Template")} ${cleanValue(row.version_tag || "")}`.trim(),
          details: {
            template_key: cleanValue(row.template_key),
            version_tag: cleanValue(row.version_tag)
          },
          occurred_at: row.updated_at || row.created_at
        }))
      ]
        .filter((row) => row.occurred_at)
        .sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime())
        .slice(0, 1500);
      const counter = totals[0] || {};
      const recommendations = [];
      if (Number(counter.curriculum_rows || 0) < 25) {
        recommendations.push("Curriculum coverage is low. Import strands/sub-strands before bulk exam generation.");
      }
      if (Number(counter.generated_exams || 0) === 0) {
        recommendations.push("No generated exams yet. Use Exam Generation to create term exam templates for each learning area.");
      }
      if (Number(counter.marks_rows || 0) === 0) {
        recommendations.push("No marks registered. Use Exam Entry to feed marks and unlock assessment/progress reporting.");
      }
      if (Number(counter.archived_rows || 0) === 0) {
        recommendations.push("No archives yet. Archive completed exam cycles for audit and compliance traceability.");
      }
      res.json({
        filters: { learner_id: learnerId },
        counters: {
          curriculum_rows: Number(counter.curriculum_rows || 0),
          generated_exams: Number(counter.generated_exams || 0),
          marks_rows: Number(counter.marks_rows || 0),
          archived_rows: Number(counter.archived_rows || 0)
        },
        recommendations,
        timeline: timelineRows
      });
    })
  );

  app.get(
    "/api/examinations/templates",
    auth,
    enforceModuleAccess(MODULE_KEYS.CBC_CURRICULUM_EDITOR),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const rows = await query(
        `SELECT id, template_key, template_name, version_tag, content, is_active, created_at, updated_at
         FROM exam_templates
         WHERE institution_id = ? AND is_active = 1
         ORDER BY updated_at DESC, id DESC`,
        [req.user.institution_id]
      );
      res.json(rows);
    })
  );

  app.post(
    "/api/examinations/templates",
    auth,
    enforceModuleAccess(MODULE_KEYS.CBC_CURRICULUM_EDITOR),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const templateKey = normalizeExamTemplateKey(req.body?.template_key);
      const templateName = cleanValue(req.body?.template_name || "").slice(0, MAX_EXAM_TEMPLATE_NAME_LENGTH);
      const content = cleanValue(req.body?.content || "").slice(0, MAX_EXAM_TEMPLATE_CONTENT_LENGTH);
      if (!templateName || !content) {
        return res.status(400).json({ error: "template_name and content are required." });
      }
      if (cleanValue(req.body?.content || "").length > MAX_EXAM_TEMPLATE_CONTENT_LENGTH) {
        return res.status(400).json({ error: `template content exceeds ${MAX_EXAM_TEMPLATE_CONTENT_LENGTH} characters.` });
      }
      const result = await query(
        `INSERT INTO exam_templates
          (institution_id, template_key, template_name, version_tag, content, is_active, created_by_user_id)
         VALUES (?, ?, ?, ?, ?, 1, ?)`,
        [
          req.user.institution_id,
          templateKey,
          templateName,
          cleanOptionalValue(req.body?.version_tag),
          content,
          String(req.user.id || "")
        ]
      );
      await auditLog(req.user, "CREATE_EXAM_TEMPLATE", "exam_templates", result.insertId, {
        template_key: templateKey,
        template_name: templateName
      });
      res.status(201).json({ id: result.insertId, message: "Exam template saved." });
    })
  );

  app.put(
    "/api/examinations/templates/:id(\\d+)",
    auth,
    enforceModuleAccess(MODULE_KEYS.CBC_CURRICULUM_EDITOR),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.UPDATE),
    asyncHandler(async (req, res) => {
      const templateId = Number(req.params.id || 0);
      if (!templateId) return res.status(400).json({ error: "Valid template id is required." });
      const templateKey = normalizeExamTemplateKey(req.body?.template_key);
      const templateName = cleanValue(req.body?.template_name || "").slice(0, MAX_EXAM_TEMPLATE_NAME_LENGTH);
      const content = cleanValue(req.body?.content || "").slice(0, MAX_EXAM_TEMPLATE_CONTENT_LENGTH);
      if (!templateName || !content) {
        return res.status(400).json({ error: "template_name and content are required." });
      }
      if (cleanValue(req.body?.content || "").length > MAX_EXAM_TEMPLATE_CONTENT_LENGTH) {
        return res.status(400).json({ error: `template content exceeds ${MAX_EXAM_TEMPLATE_CONTENT_LENGTH} characters.` });
      }
      await query(
        `UPDATE exam_templates
         SET template_key = ?, template_name = ?, version_tag = ?, content = ?, updated_at = NOW()
         WHERE id = ? AND institution_id = ? AND is_active = 1`,
        [
          templateKey,
          templateName,
          cleanOptionalValue(req.body?.version_tag),
          content,
          templateId,
          req.user.institution_id
        ]
      );
      await auditLog(req.user, "UPDATE_EXAM_TEMPLATE", "exam_templates", templateId, {
        template_key: templateKey,
        template_name: templateName
      });
      res.json({ message: "Exam template updated." });
    })
  );

  app.delete(
    "/api/examinations/templates/:id(\\d+)",
    auth,
    enforceModuleAccess(MODULE_KEYS.CBC_CURRICULUM_EDITOR),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.DELETE),
    asyncHandler(async (req, res) => {
      const templateId = Number(req.params.id || 0);
      if (!templateId) return res.status(400).json({ error: "Valid template id is required." });
      await query(
        `UPDATE exam_templates
         SET is_active = 0, updated_at = NOW()
         WHERE id = ? AND institution_id = ?`,
        [templateId, req.user.institution_id]
      );
      await auditLog(req.user, "DELETE_EXAM_TEMPLATE", "exam_templates", templateId, {});
      res.json({ message: "Exam template removed." });
    })
  );

  app.post(
    "/api/examinations/templates/:id(\\d+)/clone",
    auth,
    enforceModuleAccess(MODULE_KEYS.CBC_CURRICULUM_EDITOR),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const templateId = Number(req.params.id || 0);
      if (!templateId) return res.status(400).json({ error: "Valid template id is required." });
      const rows = await query(
        `SELECT template_key, template_name, version_tag, content
         FROM exam_templates
         WHERE id = ? AND institution_id = ? AND is_active = 1
         LIMIT 1`,
        [templateId, req.user.institution_id]
      );
      if (!rows.length) return res.status(404).json({ error: "Template not found." });
      const source = rows[0];
      const result = await query(
        `INSERT INTO exam_templates
          (institution_id, template_key, template_name, version_tag, content, is_active, created_by_user_id)
         VALUES (?, ?, ?, ?, ?, 1, ?)`,
        [
          req.user.institution_id,
          source.template_key,
          `${cleanValue(source.template_name)} (Clone)`,
          cleanOptionalValue(source.version_tag),
          cleanValue(source.content),
          String(req.user.id || "")
        ]
      );
      await auditLog(req.user, "CLONE_EXAM_TEMPLATE", "exam_templates", result.insertId, { source_template_id: templateId });
      res.status(201).json({ id: result.insertId, message: "Template cloned." });
    })
  );

  app.get(
    "/api/examinations/archives",
    auth,
    enforceModuleAccess(MODULE_KEYS.CBC_CURRICULUM_EDITOR),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const statusFilter = cleanValue(req.query?.status || "").toUpperCase();
      const rows = await query(
        `SELECT id, archive_type, title, reference_id, payload_json, status, archived_at, updated_at
         FROM exam_archives
         WHERE institution_id = ?
           AND (? = '' OR status = ?)
         ORDER BY archived_at DESC, id DESC
         LIMIT 1500`,
        [req.user.institution_id, statusFilter, statusFilter]
      );
      res.json(rows.map((row) => ({ ...row, payload_json: parseStoredJson(row.payload_json) || null })));
    })
  );

  app.post(
    "/api/examinations/archives",
    auth,
    enforceModuleAccess(MODULE_KEYS.CBC_CURRICULUM_EDITOR),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const archiveType = cleanValue(req.body?.archive_type || "");
      const title = cleanValue(req.body?.title || "");
      if (!archiveType || !title) {
        return res.status(400).json({ error: "archive_type and title are required." });
      }
      const result = await query(
        `INSERT INTO exam_archives
          (institution_id, archive_type, title, reference_id, payload_json, status, created_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          req.user.institution_id,
          archiveType,
          title,
          Number(req.body?.reference_id || 0) || null,
          req.body?.payload_json === undefined ? null : JSON.stringify(req.body?.payload_json),
          normalizeArchiveStatus(req.body?.status || "ARCHIVED"),
          String(req.user.id || "")
        ]
      );
      await auditLog(req.user, "ARCHIVE_EXAM_ITEM", "exam_archives", result.insertId, { archive_type: archiveType, title });
      res.status(201).json({ id: result.insertId, message: "Archive item saved." });
    })
  );

  app.patch(
    "/api/examinations/archives/:id(\\d+)",
    auth,
    enforceModuleAccess(MODULE_KEYS.CBC_CURRICULUM_EDITOR),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.UPDATE),
    asyncHandler(async (req, res) => {
      const archiveId = Number(req.params.id || 0);
      if (!archiveId) return res.status(400).json({ error: "Valid archive id is required." });
      const updates = [];
      const params = [];
      if (Object.prototype.hasOwnProperty.call(req.body || {}, "status")) {
        updates.push("status = ?");
        params.push(normalizeArchiveStatus(req.body?.status));
      }
      if (Object.prototype.hasOwnProperty.call(req.body || {}, "title")) {
        updates.push("title = ?");
        params.push(cleanValue(req.body?.title || ""));
      }
      if (Object.prototype.hasOwnProperty.call(req.body || {}, "payload_json")) {
        updates.push("payload_json = ?");
        params.push(req.body?.payload_json === null ? null : JSON.stringify(req.body?.payload_json));
      }
      if (!updates.length) {
        return res.status(400).json({ error: "No archive update fields supplied." });
      }
      await query(
        `UPDATE exam_archives
         SET ${updates.join(", ")}, updated_at = NOW()
         WHERE id = ? AND institution_id = ?`,
        [...params, archiveId, req.user.institution_id]
      );
      await auditLog(req.user, "UPDATE_EXAM_ARCHIVE", "exam_archives", archiveId, pickFields(req.body || {}, ["status", "title"]));
      res.json({ message: "Archive item updated." });
    })
  );

  app.get(
    "/api/examinations/settings",
    auth,
    enforceModuleAccess(MODULE_KEYS.CBC_CURRICULUM_EDITOR),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const rows = await query(
        `SELECT settings_json
         FROM exam_module_settings
         WHERE institution_id = ?
         LIMIT 1`,
        [req.user.institution_id]
      );
      const stored = parseStoredJson(rows[0]?.settings_json) || {};
      res.json({ settings: { ...EXAM_SETTINGS_DEFAULTS, ...stored } });
    })
  );

  app.put(
    "/api/examinations/settings",
    auth,
    enforceModuleAccess(MODULE_KEYS.CBC_CURRICULUM_EDITOR),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.UPDATE),
    asyncHandler(async (req, res) => {
      const incoming = req.body && typeof req.body === "object" ? req.body : {};
      const settings = {
        auto_save_enabled: parseTruthy(incoming.auto_save_enabled),
        auto_save_interval_sec: Math.min(Math.max(Number(incoming.auto_save_interval_sec || 90), 10), 900),
        strict_cbc_validation: parseTruthy(incoming.strict_cbc_validation),
        background_processing_enabled: parseTruthy(incoming.background_processing_enabled),
        realtime_sync_enabled: parseTruthy(incoming.realtime_sync_enabled),
        offline_cache_enabled: parseTruthy(incoming.offline_cache_enabled)
      };
      const payload = JSON.stringify(settings);
      const existing = await query(
        `SELECT id
         FROM exam_module_settings
         WHERE institution_id = ?
         LIMIT 1`,
        [req.user.institution_id]
      );
      if (existing.length) {
        await query(
          `UPDATE exam_module_settings
           SET settings_json = ?, updated_by_user_id = ?, updated_at = NOW()
           WHERE institution_id = ?`,
          [payload, String(req.user.id || ""), req.user.institution_id]
        );
      } else {
        await query(
          `INSERT INTO exam_module_settings
            (institution_id, settings_json, updated_by_user_id)
           VALUES (?, ?, ?)`,
          [req.user.institution_id, payload, String(req.user.id || "")]
        );
      }
      await auditLog(req.user, "UPDATE_EXAM_SETTINGS", "exam_module_settings", null, settings);
      res.json({ message: "Examination settings saved.", settings });
    })
  );

  // =====================================================================
  // rev47-finalize-extras: AI queue/cache stats, social-studies maps,
  // AI settings, CSRF (double-submit cookie).
  // =====================================================================
  const { aiQueueStats } = require("../../services/aiQueueService");

  app.get(
    "/api/ai/queue/stats",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    asyncHandler(async (_req, res) => {
      res.json(aiQueueStats());
    })
  );

  // === rev47 (item 26): AI Settings Panel ===
  const AI_SETTINGS_DEFAULTS = {
    question_difficulty: "MEDIUM",
    number_of_questions: "40",
    randomization_level: "STANDARD",
    cbc_strictness: "HIGH",
    strand_balancing: "BALANCED",
    language_tone: "FORMAL"
  };

  app.get(
    "/api/ai/settings",
    auth,
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const rows = await query(
        `SELECT setting_key, setting_value, notes, updated_at FROM ai_settings WHERE institution_id = ?`,
        [institutionId]
      );
      const map = { ...AI_SETTINGS_DEFAULTS };
      rows.forEach((row) => { map[row.setting_key] = row.setting_value; });
      res.json({ defaults: AI_SETTINGS_DEFAULTS, settings: map });
    })
  );

  app.put(
    "/api/ai/settings",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const updates = req.body || {};
      const allowedKeys = Object.keys(AI_SETTINGS_DEFAULTS);
      let saved = 0;
      for (const key of allowedKeys) {
        if (updates[key] === undefined) continue;
        const value = cleanValue(String(updates[key])).slice(0, 250);
        // eslint-disable-next-line no-await-in-loop
        await query(
          `INSERT INTO ai_settings (institution_id, setting_key, setting_value, updated_by_user_id)
           VALUES (?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             setting_value = VALUES(setting_value),
             updated_by_user_id = VALUES(updated_by_user_id),
             updated_at = NOW()`,
          [institutionId, key, value, req.user.id]
        );
        saved += 1;
      }
      await auditLog(req.user, "AI_SETTINGS_UPDATE", "ai_settings", null, { saved });
      res.json({ saved });
    })
  );
}

module.exports = { registerExamLegacyRoutes };
