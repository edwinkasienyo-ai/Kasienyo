"use strict";

const {
  MODULE_KEYS,
  PEOPLE_DELETE_ENTITY_TABLES,
  PERMISSIONS,
  ROLES,
  admissionRegisterScopedFileBase,
  archiveRecycleBinItem,
  assertInstitutionScopeAccess,
  assignLearnerSystemId,
  asyncHandler,
  auditLog,
  auth,
  buildAdmissionRegisterExportFilter,
  buildAdmissionRegisterGroupedSections,
  buildAdmissionRegisterScopedDocumentTitle,
  buildInstitutionLetterheadBootstrap,
  buildRecycleContextFromRequest,
  canActorDeletePeopleRecords,
  canManageAcrossInstitutions,
  cleanOptionalValue,
  cleanValue,
  dayjs,
  deleteLearnerDependentRows,
  emailChannelReady,
  enforceModuleAccess,
  enforcePermission,
  enforceRole,
  filterRowByTableColumns,
  findModuleConfigRecord,
  formatLearnerSchoolIdentity,
  formatLearnerSerial,
  formatPrintTimestamp,
  getScopedFilter,
  getPaginatedRows,
  getUnlimitedListMax,
  isAnySystemDeveloperRole,
  isPeopleRegistryTable,
  isPrincipalHoiRole,
  loadInstitutionRegisterHeaderMeta,
  nextAdmissionNumber,
  nextLearnerSerialForInstitution,
  normalizeRole,
  optionalUpper,
  parseBoundedInt,
  parseStoredJson,
  pickFields,
  previewLearnerPersonalNumber,
  query,
  resolveActorInstitutionId,
  sendAdmissionRegisterExcel,
  sendAdmissionRegisterPdf,
  sendInstitutionBioDataPdf,
  sendSimpleExcel,
  sendSimplePdf,
  sendTransactionalEmail,
  sendTransactionalSms,
  smsChannelReady,
  syncAllProfilesFromUserRegistry,
  syncFromBioProfile,
  enrichTeacherRowsFromRegistry,
  ensureBioProfileForUser,
  isTpVlTeacherProfile,
  upload
} = require("../shared");

const {
  parseOnlineAdmissionPayloadLearningAreas,
  summarizeOnlineAdmissionLearningAreas
} = require("../../services/admissionOnlineRequestUtils");

function registerLearnersLegacyRoutes(app) {

  const moduleConfigs = [
    {
      route: "/api/admission/learners",
      table: "learners",
      moduleKey: MODULE_KEYS.ADMISSION,
      searchFields: [
        "full_name",
        "admission_number",
        "upi_number",
        "assessment_number",
        "birth_certificate_number",
        "grade",
        "form_name",
        "stream"
      ],
      allowedRoles: [
        ROLES.SUPER_SYSTEM_DEVELOPER,
        ROLES.SYSTEM_DEVELOPER,
        ROLES.SYSTEM_ADMINISTRATOR,
        ROLES.ADMIN,
        ROLES.HEAD_OF_INSTITUTION,
        ROLES.HEAD_OF_INSTITUTION_2,
        ROLES.DEPUTY_HEAD_OF_INSTITUTION,
        ROLES.ICT_MANAGER,
        ROLES.MOD,
        ROLES.TSC,
        ROLES.TEACHER,
        ROLES.CLASS_TEACHER
      ],
      fields: [
        "full_name",
        "first_name",
        "middle_name",
        "last_name",
        "other_names",
        "admission_number",
        "date_of_admission",
        "grade",
        "form_name",
        "stream",
        "assessment_number",
        "upi_number",
        "birth_certificate_number",
        "date_of_birth",
        "gender",
        "passport_photo_path",
        "religion",
        "nationality",
        "county",
        "sub_county",
        "location",
        "sub_location",
        "village",
        "postal_address",
        "postal_code",
        "town",
        "year_joined",
        "term_joined",
        "orphan_condition",
        "status",
        "conduct_status",
        "parent_full_name",
        "parent_relationship",
        "parent_id_number",
        "parent_phone",
        "parent_phone_secondary",
        "parent_email",
        "parent_nationality",
        "parent_residence",
        "parent_occupation",
        "biological_parental_status",
        "parent2_full_name",
        "parent2_id_number",
        "parent2_phone_primary",
        "parent2_phone_secondary",
        "parent2_nationality",
        "parent2_residence",
        "parent2_occupation",
        "parent2_email",
        "parent2_relationship",
        "learner_condition",
        "has_medical_condition",
        "medical_condition_notes",
        "disability_type",
        "learner_password_hash"
      ]
    },
    {
      route: "/api/management/teachers",
      table: "teacher_profiles",
      moduleKey: MODULE_KEYS.MANAGEMENT_TEACHERS,
      searchFields: ["full_name", "id_number", "tsc_number", "phone_number", "employment_status", "leave_status", "accountability_status"],
      allowedRoles: [ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.HEAD_OF_INSTITUTION_2],
      fields: [
        "full_name",
        "tsc_number",
        "id_number",
        "phone_number",
        "employment_status",
        "leave_status",
        "accountability_status",
        "category",
        "major_subject",
        "other_subject",
        "next_of_kin_name",
        "next_of_kin_relationship",
        "next_of_kin_mobile",
        "next_of_kin_email",
        "postal_address",
        "town",
        "postal_code",
        "email_address",
        "passport_photo_path"
      ]
    },
    {
      route: "/api/management/non-teaching-staff",
      table: "non_teaching_staff_profiles",
      moduleKey: MODULE_KEYS.MANAGEMENT_NON_TEACHING,
      searchFields: ["full_name", "staff_number", "id_number", "position_department"],
      allowedRoles: [ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION],
      fields: [
        "full_name",
        "staff_number",
        "id_number",
        "phone_number",
        "position_department",
        "next_of_kin_name",
        "next_of_kin_contact",
        "next_of_kin_relationship",
        "next_of_kin_mobile",
        "next_of_kin_email",
        "postal_address",
        "town",
        "postal_code",
        "email_address",
        "passport_photo_path"
      ]
    },
    {
      route: "/api/management/service-providers",
      table: "service_provider_profiles",
      moduleKey: MODULE_KEYS.MANAGEMENT_SERVICE_PROVIDERS,
      searchFields: ["full_name", "company_name", "service_rendered", "id_number"],
      allowedRoles: [ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION],
      fields: [
        "full_name",
        "company_name",
        "id_number",
        "service_rendered",
        "postal_address",
        "town",
        "postal_code",
        "phone_number",
        "email_address",
        "next_of_kin_name",
        "next_of_kin_relationship",
        "next_of_kin_mobile",
        "next_of_kin_email",
        "passport_photo_path",
        "employment_status"
      ]
    },
    {
      route: "/api/management/bom",
      table: "bom_profiles",
      moduleKey: MODULE_KEYS.MANAGEMENT_BOM,
      searchFields: ["full_name", "id_number", "position"],
      allowedRoles: [ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION],
      fields: [
        "full_name",
        "id_number",
        "position",
        "postal_address",
        "town",
        "postal_code",
        "phone_number",
        "email_address",
        "passport_photo_path",
        "employment_status"
      ]
    },
    {
      route: "/api/management/pa",
      table: "pa_profiles",
      moduleKey: MODULE_KEYS.MANAGEMENT_PA,
      searchFields: ["full_name", "id_number", "position"],
      allowedRoles: [ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION],
      fields: [
        "full_name",
        "id_number",
        "position",
        "postal_address",
        "town",
        "postal_code",
        "phone_number",
        "email_address",
        "passport_photo_path",
        "employment_status"
      ]
    },
    {
      route: "/api/management/sponsors",
      table: "sponsor_profiles",
      moduleKey: MODULE_KEYS.MANAGEMENT_SPONSORS,
      searchFields: ["full_name", "id_number", "organisation_name"],
      allowedRoles: [ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION],
      fields: [
        "full_name",
        "id_number",
        "organisation_name",
        "postal_address",
        "town",
        "postal_code",
        "phone_number",
        "email_address",
        "passport_photo_path",
        "employment_status"
      ]
    },
    {
      route: "/api/management/teacher-resources",
      table: "teacher_resources",
      moduleKey: MODULE_KEYS.MANAGEMENT_TEACHER_RESOURCES,
      searchFields: ["resource_type", "title", "grade", "term"],
      allowedRoles: [ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.TEACHER],
      scopedByRole: {
        roles: [ROLES.TEACHER],
        column: "created_by_user_id"
      },
      fields: [
        "teacher_profile_id",
        "resource_type",
        "title",
        "description",
        "grade",
        "stream",
        "term",
        "strand",
        "sub_strand",
        "file_path",
        "auto_generated"
      ]
    },
    {
      route: "/api/attendance/records",
      table: "attendance_records",
      moduleKey: MODULE_KEYS.ATTENDANCE,
      searchFields: ["attendance_type", "person_name", "grade", "stream", "status", "reason"],
      allowedRoles: [ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.TEACHER],
      fields: [
        "attendance_type",
        "person_id",
        "person_name",
        "grade",
        "stream",
        "attendance_date",
        "time_in",
        "time_out",
        "status",
        "reason",
        "comments"
      ]
    },
    {
      route: "/api/academic/exams",
      table: "academic_exams",
      moduleKey: MODULE_KEYS.ACADEMIC_EXAMS,
      searchFields: ["title", "grade", "subject", "strand", "sub_strand"],
      allowedRoles: [
        ROLES.ADMIN,
        ROLES.HEAD_OF_INSTITUTION,
        ROLES.DIRECTOR_OF_STUDIES,
        ROLES.EXAMINATION_OFFICER,
        ROLES.TEACHER
      ],
      fields: [
        "title",
        "grade",
        "stream",
        "subject",
        "strand",
        "sub_strand",
        "notes_file_path",
        "generated_exam_text",
        "teacher_exam_supplement",
        "exam_file_path",
        "term",
        "year"
      ]
    },
    {
      route: "/api/academic/marks",
      table: "academic_marks",
      moduleKey: MODULE_KEYS.ACADEMIC_MARKS,
      searchFields: [
        "learner_name",
        "upi_number",
        "assessment_number",
        "birth_certificate_number",
        "exam_type",
        "subject",
        "grade",
        "stream"
      ],
      allowedRoles: [
        ROLES.SUPER_SYSTEM_DEVELOPER,
        ROLES.SYSTEM_DEVELOPER,
        ROLES.ADMIN,
        ROLES.HEAD_OF_INSTITUTION,
        ROLES.DIRECTOR_OF_STUDIES,
        ROLES.EXAMINATION_OFFICER,
        ROLES.TEACHER,
        ROLES.BOM
      ],
      fields: [
        "learner_id",
        "learner_name",
        "upi_number",
        "assessment_number",
        "birth_certificate_number",
        "grade",
        "stream",
        "exam_type",
        "subject",
        "marks",
        "percentage",
        "cbc_grade_band",
        "term",
        "year"
      ]
    },
    {
      route: "/api/hr/leave-requests",
      table: "hr_leave_requests",
      moduleKey: MODULE_KEYS.HR_LEAVE,
      searchFields: ["staff_name", "leave_type", "status", "approval_stage"],
      allowedRoles: [
        ROLES.ADMIN,
        ROLES.HEAD_OF_INSTITUTION,
        ROLES.NON_TEACHING_STAFF,
        ROLES.TEACHER
      ],
      fields: [
        "staff_profile_type",
        "staff_profile_id",
        "staff_name",
        "leave_type",
        "start_date",
        "end_date",
        "reason",
        "status",
        "applied_by_user_id",
        "approved_by_user_id",
        "approval_stage"
      ]
    },
    {
      route: "/api/hr/recruitment-records",
      table: "hr_recruitment_records",
      moduleKey: MODULE_KEYS.HR_RECRUITMENT,
      searchFields: ["record_type", "position_name", "candidate_name", "terms_of_service"],
      allowedRoles: [ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION],
      fields: [
        "record_type",
        "position_name",
        "candidate_name",
        "candidate_id_number",
        "candidate_mobile",
        "terms_of_service",
        "job_description",
        "comments",
        "upload_file_path",
        "deadline_date",
        "status"
      ]
    },
    {
      route: "/api/finance/fee-structures",
      table: "finance_fee_structures",
      moduleKey: MODULE_KEYS.FINANCE_FEE_STRUCTURE,
      searchFields: ["grade", "stream", "term", "year"],
      allowedRoles: [ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION],
      fields: ["grade", "stream", "term", "year", "amount_required", "description"]
    },
    {
      route: "/api/finance/fee-payments",
      table: "finance_fee_payments",
      moduleKey: MODULE_KEYS.FINANCE_FEE_PAYMENTS,
      searchFields: ["learner_name", "admission_number", "receipt_number", "payment_method"],
      allowedRoles: [ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.NON_TEACHING_STAFF],
      fields: [
        "learner_id",
        "learner_name",
        "admission_number",
        "grade",
        "stream",
        "amount_paid",
        "payment_method",
        "receipt_number",
        "payment_date",
        "balance_after_payment",
        "academic_year",
        "term",
        "capitation_received",
        "grant_other",
        "liabilities",
        "available_balance",
        "outstanding_balance"
      ]
    },
    {
      route: "/api/finance/payroll",
      table: "finance_payroll_records",
      moduleKey: MODULE_KEYS.FINANCE_PAYROLL,
      searchFields: ["staff_name", "staff_number", "payroll_month", "payroll_year", "payment_status"],
      allowedRoles: [ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.NON_TEACHING_STAFF],
      fields: [
        "staff_profile_type",
        "staff_profile_id",
        "staff_name",
        "staff_number",
        "id_number",
        "payroll_month",
        "payroll_year",
        "basic_salary",
        "allowances",
        "deductions",
        "net_salary",
        "payment_status",
        "payment_date",
        "remarks"
      ]
    },
    {
      route: "/api/finance/salary-advances",
      table: "finance_salary_advances",
      moduleKey: MODULE_KEYS.FINANCE_SALARY_ADVANCE,
      searchFields: ["staff_name", "staff_number", "approval_status", "processing_status", "repayment_status"],
      allowedRoles: [ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.NON_TEACHING_STAFF],
      fields: [
        "staff_profile_type",
        "staff_profile_id",
        "staff_name",
        "staff_number",
        "amount_requested",
        "request_date",
        "reason",
        "approval_status",
        "approved_by_user_id",
        "approved_at",
        "amount_approved",
        "processing_status",
        "processed_date",
        "repayment_status",
        "clearance_date",
        "deduction_plan"
      ]
    },
    {
      route: "/api/finance/procurement",
      table: "finance_procurement_records",
      searchFields: ["document_type", "document_number", "supplier_name", "item_name", "status"],
      allowedRoles: [ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.NON_TEACHING_STAFF, ROLES.SUPPLIER, ROLES.CONTRACTOR],
      moduleKey: MODULE_KEYS.FINANCE_PROCUREMENT,
      scopedByRole: {
        roles: [ROLES.SUPPLIER, ROLES.CONTRACTOR],
        column: "supplier_name"
      },
      fields: [
        "document_type",
        "document_number",
        "supplier_name",
        "item_name",
        "description",
        "quantity",
        "amount",
        "document_date",
        "due_date",
        "status",
        "file_path",
        "qr_code_text"
      ]
    },
    {
      route: "/api/communication/messages",
      table: "communication_messages",
      moduleKey: MODULE_KEYS.COMMUNICATION_MESSAGES,
      searchFields: ["message_type", "recipient_role", "recipient_contact", "status"],
      allowedRoles: [ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION],
      fields: [
        "message_type",
        "recipient_role",
        "recipient_contact",
        "message_body",
        "status",
        "sent_at"
      ]
    },
    {
      route: "/api/communication/announcements",
      table: "communication_announcements",
      moduleKey: MODULE_KEYS.COMMUNICATION_ANNOUNCEMENTS,
      searchFields: ["title", "message", "audience"],
      allowedRoles: [ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION],
      fields: ["title", "message", "audience", "start_date", "end_date"]
    },
    {
      route: "/api/learners/resources",
      table: "learner_resources",
      moduleKey: MODULE_KEYS.LEARNER_RESOURCES,
      searchFields: ["title", "subject", "grade", "resource_format"],
      allowedRoles: [ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.TEACHER, ROLES.LEARNER],
      fields: [
        "title",
        "subject",
        "grade",
        "stream",
        "resource_format",
        "file_path",
        "description",
        "uploaded_by_user_id"
      ]
    },
    {
      route: "/api/welfare/members",
      table: "welfare_members",
      moduleKey: MODULE_KEYS.WELFARE_MEMBERS,
      searchFields: ["member_name", "member_role", "status"],
      allowedRoles: [
        ROLES.ADMIN,
        ROLES.HEAD_OF_INSTITUTION,
        ROLES.NON_TEACHING_STAFF,
        ROLES.TEACHER
      ],
      fields: [
        "member_name",
        "member_role",
        "phone_number",
        "email",
        "joined_date",
        "status"
      ]
    },
    {
      route: "/api/welfare/contributions",
      table: "welfare_contributions",
      moduleKey: MODULE_KEYS.WELFARE_CONTRIBUTIONS,
      searchFields: ["member_name", "contribution_period", "payment_mode"],
      allowedRoles: [
        ROLES.ADMIN,
        ROLES.HEAD_OF_INSTITUTION,
        ROLES.NON_TEACHING_STAFF,
        ROLES.TEACHER
      ],
      fields: [
        "member_id",
        "member_name",
        "contribution_period",
        "amount",
        "payment_mode",
        "payment_date"
      ]
    },
    {
      route: "/api/welfare/loans",
      table: "welfare_loans",
      moduleKey: MODULE_KEYS.WELFARE_LOANS,
      searchFields: ["member_name", "status", "loan_officer_approval", "principal_approval"],
      allowedRoles: [
        ROLES.ADMIN,
        ROLES.HEAD_OF_INSTITUTION,
        ROLES.NON_TEACHING_STAFF,
        ROLES.TEACHER
      ],
      fields: [
        "member_id",
        "member_name",
        "amount",
        "application_date",
        "return_date",
        "status",
        "loan_officer_approval",
        "principal_approval",
        "repayment_status"
      ]
    },
    {
      route: "/api/laws/documents",
      table: "laws_regulations_policies",
      moduleKey: MODULE_KEYS.LAWS,
      searchFields: ["document_category", "title", "description"],
      allowedRoles: [
        ROLES.ADMIN,
        ROLES.HEAD_OF_INSTITUTION,
        ROLES.NON_TEACHING_STAFF,
        ROLES.TEACHER
      ],
      fields: [
        "document_category",
        "title",
        "description",
        "file_path",
        "effective_date",
        "uploaded_by_user_id"
      ]
    }
  ];

  moduleConfigs.forEach((config) => {
    app.get(
      config.route,
      auth,
      enforceModuleAccess(config.moduleKey),
      enforceRole(config.allowedRoles),
      enforcePermission(PERMISSIONS.VIEW),
      asyncHandler(async (req, res) => {
        const scopedFilter = getScopedFilter(config, req.user);
        const exportInstitutionId = resolveActorInstitutionId(req);
        const crossScope = canManageAcrossInstitutions(req.user);
        const listInstitutionId = crossScope ? exportInstitutionId : req.user.institution_id;
        if (
          listInstitutionId
          && (config.table === "teacher_profiles" || config.table === "non_teaching_staff_profiles")
        ) {
          const orphanUsers = await query(
            `SELECT u.id, u.full_name, u.email, u.phone, u.role
             FROM users u
             LEFT JOIN teacher_profiles tp ON tp.institution_id = u.institution_id AND tp.user_id = u.id
             LEFT JOIN non_teaching_staff_profiles nt ON nt.institution_id = u.institution_id AND nt.user_id = u.id
             WHERE u.institution_id = ?
               AND u.is_active = 1
               AND tp.id IS NULL
               AND nt.id IS NULL
               AND u.role NOT IN (?, ?, ?, ?, ?, ?)
             ORDER BY u.id DESC
             LIMIT 25`,
            [
              listInstitutionId,
              ROLES.SUPER_SYSTEM_DEVELOPER,
              ROLES.SYSTEM_DEVELOPER,
              ROLES.SYSTEM_ADMINISTRATOR,
              ROLES.ADMIN,
              ROLES.MOD,
              ROLES.TSC
            ]
          ).catch(() => []);
          for (const orphan of orphanUsers) {
            // eslint-disable-next-line no-await-in-loop
            await ensureBioProfileForUser(query, listInstitutionId, orphan).catch(() => null);
          }
          await syncAllProfilesFromUserRegistry(query, listInstitutionId).catch(() => null);
        }
        let rows = await getPaginatedRows({
          table: config.table,
          institutionId: crossScope ? exportInstitutionId : req.user.institution_id,
          scopeAllInstitutions: crossScope && !exportInstitutionId,
          searchFields: config.searchFields,
          q: req.query.q || req.query.search || "",
          extraWhere: scopedFilter.where,
          extraParams: scopedFilter.params,
          gradeFilter: config.table === "learners" ? (req.query.grade || req.query.grade_form || "") : "",
          streamFilter: config.table === "learners" ? (req.query.stream || "") : "",
          limit: isPeopleRegistryTable(config.table)
            ? (req.query.limit || getUnlimitedListMax())
            : (req.query.limit || 100),
          offset: req.query.offset || 0
        });

        if (config.table === "teacher_profiles" && listInstitutionId) {
          rows = await enrichTeacherRowsFromRegistry(query, listInstitutionId, rows);
          const bioCategory = cleanValue(req.query?.bio_category || req.query?.staff_bio_view || "").toLowerCase();
          if (bioCategory === "tp-vl" || bioCategory === "teacher") {
            rows = rows.filter((row) => {
              const isTp = isTpVlTeacherProfile(row, row.user_role || row.registry_role || "");
              return bioCategory === "tp-vl" ? isTp : !isTp;
            });
          }
        }

        res.json(rows);
      })
    );

    app.get(
      `${config.route}/:id(\\d+)`,
      auth,
      enforceModuleAccess(config.moduleKey),
      enforceRole(config.allowedRoles),
      enforcePermission(PERMISSIONS.VIEW),
      asyncHandler(async (req, res) => {
        const found = await findModuleConfigRecord(req, config, req.params.id);
        if (found.error) {
          return res.status(found.error.status).json({ error: found.error.error });
        }
        return res.json(found.row);
      })
    );

    app.post(
      config.route,
      auth,
      enforceModuleAccess(config.moduleKey),
      enforceRole(config.allowedRoles),
      enforcePermission(PERMISSIONS.CREATE),
      asyncHandler(async (req, res) => {
        const scopedFilter = getScopedFilter(config, req.user);
        let data = pickFields(req.body, config.fields);
        let assignLearnerSerialAfterInsert = false;
        data.institution_id = req.user.institution_id;
        data.created_by_user_id = req.user.id;
        if (scopedFilter.where && config.scopedByRole?.column) {
          const scopedColumn = cleanValue(config.scopedByRole.column || "").toLowerCase();
          data[config.scopedByRole.column] =
            scopedColumn.endsWith("_user_id") || scopedColumn === "created_by_user_id"
              ? Number(req.user.id || 0) || null
              : cleanValue(req.user.full_name) || cleanValue(req.user.username);
        }

        if (config.table === "academic_marks" && data.marks !== undefined && data.marks !== null) {
          const markValue = Number(data.marks);
          data.percentage = data.percentage ?? markValue;
          if (!data.cbc_grade_band) {
            if (markValue >= 75) data.cbc_grade_band = "EE";
            else if (markValue >= 50) data.cbc_grade_band = "ME";
            else if (markValue >= 25) data.cbc_grade_band = "AE";
            else data.cbc_grade_band = "BE";
          }
        }

        if (config.table === "non_teaching_staff_profiles" && !data.staff_number) {
          data.staff_number = `NTS-${Date.now()}`;
        }

        if (config.table === "teacher_profiles") {
          if (!cleanValue(data.tsc_number)) data.tsc_number = "";
          if (!cleanValue(data.id_number)) data.id_number = "";
          if (!cleanValue(data.full_name)) {
            return res.status(400).json({ error: "full_name is required." });
          }
        }

        if (config.table === "finance_fee_payments" && !data.receipt_number) {
          data.receipt_number = `RCPT-${Date.now()}`;
        }

        if (config.table === "finance_procurement_records" && !data.document_number) {
          const prefix = (data.document_type || "DOC").replace(/\s+/g, "").toUpperCase();
          data.document_number = `${prefix}-${Date.now()}`;
        }

        if (config.table === "finance_payroll_records") {
          const basicSalary = Number(data.basic_salary || 0);
          const allowances = Number(data.allowances || 0);
          const deductions = Number(data.deductions || 0);
          data.basic_salary = basicSalary;
          data.allowances = allowances;
          data.deductions = deductions;
          data.net_salary = Number.isFinite(Number(data.net_salary))
            ? Number(data.net_salary)
            : basicSalary + allowances - deductions;
        }

        if (config.table === "finance_salary_advances") {
          data.amount_requested = Number(data.amount_requested || 0);
          if (data.amount_approved !== undefined && data.amount_approved !== null && data.amount_approved !== "") {
            data.amount_approved = Number(data.amount_approved);
          } else {
            delete data.amount_approved;
          }
        }

        if (config.table === "learners") {
          if (Object.prototype.hasOwnProperty.call(data, "learner_serial_number")) {
            delete data.learner_serial_number;
          }
          const firstName = cleanValue(data.first_name || "");
          const lastName = cleanValue(data.last_name || "");
          if (!firstName || !lastName) {
            return res.status(400).json({ error: "Learner first name and last name are required." });
          }
          if (!cleanValue(data.full_name || "")) {
            data.full_name = [firstName, cleanValue(data.middle_name || ""), lastName, cleanValue(data.other_names || "")]
              .filter(Boolean)
              .join(" ")
              .trim();
          }
          const gradePart = cleanValue(data.grade || "");
          const formPart = cleanValue(data.form_name || "");
          if (gradePart && formPart) {
            return res.status(400).json({ error: "Select either Grade or Form, not both." });
          }
          if (!gradePart && !formPart) {
            return res.status(400).json({ error: "Either Grade or Form must be provided." });
          }
          if (formPart) {
            data.grade = "";
          } else {
            data.form_name = null;
          }
          const lc = cleanValue(data.learner_condition || "").toLowerCase();
          if (lc !== "with disability" && lc !== "yes") {
            data.disability_type = null;
          }
          const mc = cleanValue(data.has_medical_condition || "").toLowerCase();
          if (mc !== "yes") {
            data.medical_condition_notes = null;
          }
          const learnerSerialColumn = await getExistingColumns("learners", ["learner_serial_number"]);
          if (learnerSerialColumn.includes("learner_serial_number")) {
            // Use insert id as permanent learner serial (first-registered sequence, never reassigned).
            assignLearnerSerialAfterInsert = true;
          }
        }

        data = await filterRowByTableColumns(config.table, data);
        const columns = Object.keys(data);
        if (!columns.length) {
          return res.status(400).json({ error: "No valid payload fields." });
        }
        const placeholders = columns.map(() => "?").join(", ");
        const sql = `INSERT INTO ${config.table} (${columns.join(", ")}) VALUES (${placeholders})`;
        const result = await query(sql, Object.values(data));
        if (config.table === "learners" && assignLearnerSerialAfterInsert) {
          const learnerId = Number(result.insertId || 0);
          const nextSerial = await nextLearnerSerialForInstitution(req.user.institution_id);
          await query(
            `UPDATE learners
             SET learner_serial_number = ?
             WHERE id = ? AND institution_id = ?`,
            [nextSerial, learnerId, req.user.institution_id]
          );
          await assignLearnerSystemId(learnerId, req.user.institution_id);
        }
        await auditLog(req.user, "CREATE", config.table, result.insertId, data);
        let staffIdentitySync = null;
        if (config.table === "teacher_profiles" || config.table === "non_teaching_staff_profiles") {
          staffIdentitySync = await syncFromBioProfile(query, req.user.institution_id, {
            profileId: Number(result.insertId),
            profileTable: config.table,
            previous: {},
            updates: data
          }).catch(() => ({ synced: false, reason: "sync_failed" }));
        }
        res.status(201).json({ id: result.insertId, message: "Record created.", staff_identity_sync: staffIdentitySync });
      })
    );

    app.put(
      `${config.route}/:id(\\d+)`,
      auth,
      enforceModuleAccess(config.moduleKey),
      enforceRole(config.allowedRoles),
      enforcePermission(PERMISSIONS.UPDATE),
      asyncHandler(async (req, res) => {
        const scopedFilter = getScopedFilter(config, req.user);
        const found = await findModuleConfigRecord(req, config, req.params.id);
        if (found.error) {
          return res.status(found.error.status).json({ error: found.error.error });
        }
        const recordInstitutionId = found.institutionId;
        let data = pickFields(req.body, config.fields);
        if (config.table === "learners") {
          const mergeRows = await query(
            `SELECT grade, form_name, learner_condition, has_medical_condition FROM ${config.table}
             WHERE id = ? AND institution_id = ?${scopedFilter.where}
             LIMIT 1`,
            [req.params.id, recordInstitutionId, ...scopedFilter.params]
          );
          if (!mergeRows.length) {
            return res.status(404).json({ error: "Record not found." });
          }
          const prev = mergeRows[0];
          const gradePart = cleanValue(
            Object.prototype.hasOwnProperty.call(data, "grade") ? data.grade : prev.grade
          );
          const formPart = cleanValue(
            Object.prototype.hasOwnProperty.call(data, "form_name") ? data.form_name : prev.form_name
          );
          if (gradePart && formPart) {
            return res.status(400).json({ error: "Select either Grade or Form, not both." });
          }
          if (!gradePart && !formPart) {
            return res.status(400).json({ error: "Either Grade or Form must be provided." });
          }
          if (formPart) {
            data.grade = "";
          } else {
            data.form_name = null;
          }
          const lcSource = Object.prototype.hasOwnProperty.call(data, "learner_condition")
            ? data.learner_condition
            : prev.learner_condition;
          const lc = cleanValue(lcSource || "").toLowerCase();
          if (lc !== "with disability" && lc !== "yes") {
            data.disability_type = null;
          }
          const mcSource = Object.prototype.hasOwnProperty.call(data, "has_medical_condition")
            ? data.has_medical_condition
            : prev.has_medical_condition;
          const mc = cleanValue(mcSource || "").toLowerCase();
          if (mc !== "yes") {
            data.medical_condition_notes = null;
          }
          const learnerSerialCols = await getExistingColumns("learners", ["learner_serial_number", "first_name"]);
          let assignedLearnerSerial = null;
          if (learnerSerialCols.includes("learner_serial_number")) {
            const [prevSerial] = await query(
              `SELECT learner_serial_number, first_name
               FROM learners
               WHERE id = ? AND institution_id = ?${scopedFilter.where}
               LIMIT 1`,
              [req.params.id, recordInstitutionId, ...scopedFilter.params]
            );
            const mergedFirst = cleanValue(
              Object.prototype.hasOwnProperty.call(data, "first_name") ? data.first_name : prevSerial?.first_name
            );
            if (!Number(prevSerial?.learner_serial_number || 0) && mergedFirst) {
              assignedLearnerSerial = await nextLearnerSerialForInstitution(recordInstitutionId);
            }
          }
          if (Object.prototype.hasOwnProperty.call(data, "learner_serial_number")) {
            delete data.learner_serial_number;
          }
          if (assignedLearnerSerial) {
            data.learner_serial_number = assignedLearnerSerial;
          }
        }
        if (config.table === "academic_exams") {
          const touchesExam =
            Object.prototype.hasOwnProperty.call(data, "generated_exam_text") ||
            Object.prototype.hasOwnProperty.call(data, "teacher_exam_supplement");
          if (touchesExam) {
            const examCols = await getExistingColumns("academic_exams", ["serials_processed_at"]);
            let processedAt = null;
            if (examCols.includes("serials_processed_at")) {
              const prevRows = await query(
                `SELECT serials_processed_at FROM academic_exams WHERE id = ? AND institution_id = ?${scopedFilter.where} LIMIT 1`,
                [req.params.id, recordInstitutionId, ...scopedFilter.params]
              );
              processedAt = prevRows[0]?.serials_processed_at;
            }
            const processed = Boolean(processedAt);
            if (processed) {
              const envAllow = ["1", "true", "yes", "on"].includes(
                String(process.env.EXAM_ALLOW_EDIT_AFTER_SERIAL_PROCESS || "").trim().toLowerCase()
              );
              const force =
                req.body?.force_override_processed_exam === true ||
                req.body?.force_override_processed_exam === "true" ||
                req.body?.force_override_processed_exam === 1;
              const actorRole = normalizeRole(req.user.role);
              const privilegedExamEditor =
                isAnySystemDeveloperRole(actorRole) || isPrincipalHoiRole(actorRole);
              if (!(envAllow || privilegedExamEditor || (isAnySystemDeveloperRole(actorRole) && force))) {
                return res.status(409).json({
                  error:
                    "This exam has already been processed for serial numbers / QR payloads. Use Generate for a new paper, set EXAM_ALLOW_EDIT_AFTER_SERIAL_PROCESS for controlled pilots, or have a System Developer retry with force_override_processed_exam."
                });
              }
              if (examCols.includes("serials_processed_at")) {
                data.serials_processed_at = null;
              }
            }
          }
        }
        data = await filterRowByTableColumns(config.table, data);
        const columns = Object.keys(data);
        if (!columns.length) {
          return res.status(400).json({ error: "No valid payload fields." });
        }

        const setClause = columns.map((column) => `${column} = ?`).join(", ");
        const sql = `UPDATE ${config.table}
                     SET ${setClause}, updated_at = NOW()
                     WHERE id = ? AND institution_id = ?${scopedFilter.where}`;
        await query(sql, [...Object.values(data), req.params.id, recordInstitutionId, ...scopedFilter.params]);
        if (config.table === "learners") {
          await assignLearnerSystemId(req.params.id, recordInstitutionId);
        }
        let staffIdentitySync = null;
        let learnerIdentitySync = null;
        if (config.table === "teacher_profiles" || config.table === "non_teaching_staff_profiles") {
          const prevRow = found.row || {};
          const identityTouched =
            Object.prototype.hasOwnProperty.call(data, "full_name") ||
            Object.prototype.hasOwnProperty.call(data, "email_address") ||
            Object.prototype.hasOwnProperty.call(data, "phone_number");
          if (identityTouched) {
            staffIdentitySync = await syncFromBioProfile(query, recordInstitutionId, {
              profileId: Number(req.params.id),
              profileTable: config.table,
              previous: prevRow,
              updates: data
            }).catch(() => ({ synced: false, reason: "sync_failed" }));
          }
        }
        if (config.table === "learners") {
          learnerIdentitySync = await syncFromLearnerRegistry(query, recordInstitutionId, {
            learnerId: Number(req.params.id),
            previous: found.row || {},
            updates: data
          }).catch(() => ({ synced: false, reason: "sync_failed" }));
        }
        await auditLog(req.user, "UPDATE", config.table, req.params.id, {
          ...data,
          staff_identity_sync: staffIdentitySync,
          learner_identity_sync: learnerIdentitySync
        });
        res.json({ message: "Record updated.", staff_identity_sync: staffIdentitySync, learner_identity_sync: learnerIdentitySync });
      })
    );

    app.delete(
      `${config.route}/:id(\\d+)`,
      auth,
      enforceModuleAccess(config.moduleKey),
      enforceRole(config.allowedRoles),
      enforcePermission(PERMISSIONS.DELETE),
      asyncHandler(async (req, res) => {
        if (config.table === "academic_marks") {
          return res.status(403).json({
            error: "Exam marks cannot be deleted. Edit the mark instead — all entered results are kept permanently."
          });
        }
        if (PEOPLE_DELETE_ENTITY_TABLES.has(config.table) && !canActorDeletePeopleRecords(req.user)) {
          return res.status(403).json({
            error:
              "Not allowed. Only the Super System Developer or Principal/HOI may delete learners, parents/guardians, or user accounts."
          });
        }
        const scopedFilter = getScopedFilter(config, req.user);
        const found = await findModuleConfigRecord(req, config, req.params.id);
        if (found.error) {
          return res.status(found.error.status).json({ error: found.error.error });
        }
        const targetRecord = found.row;
        const recordInstitutionId = found.institutionId;
        let learnerIdentitySync = null;
        if (config.table === "learners") {
          const learnerId = Number(targetRecord.id || req.params.id);
          await deleteLearnerDependentRows(learnerId, recordInstitutionId);
          learnerIdentitySync = await handleLearnerDeletedFromDownstream(query, recordInstitutionId, {
            learnerId
          });
        }
        await archiveRecycleBinItem({
          institutionId: recordInstitutionId,
          entityName: config.table,
          entityId: targetRecord.id || req.params.id,
          payload: targetRecord,
          deletedByUserId: req.user.id,
          deletedByRole: req.user.role,
          recycleContext: buildRecycleContextFromRequest(req, {
            description: `${config.table} record #${targetRecord.id || req.params.id} deleted`,
            entity_label: cleanValue(targetRecord.full_name || targetRecord.title || targetRecord.name) || null
          })
        });
        await query(
          `DELETE FROM ${config.table}
           WHERE id = ? AND institution_id = ?${scopedFilter.where}`,
          [req.params.id, recordInstitutionId, ...scopedFilter.params]
        );
        await auditLog(req.user, "DELETE", config.table, req.params.id, {
          learner_identity_sync: learnerIdentitySync
        });
        res.json({ message: "Record deleted.", learner_identity_sync: learnerIdentitySync });
      })
    );

    app.get(
      `${config.route}/export/pdf`,
      auth,
      enforceModuleAccess(config.moduleKey),
      enforceRole(config.allowedRoles),
      enforcePermission(PERMISSIONS.VIEW),
      asyncHandler(async (req, res) => {
        const scopedFilter = getScopedFilter(config, req.user);
        const exportInstitutionId = resolveActorInstitutionId(req);
        const crossScope = canManageAcrossInstitutions(req.user);
        const registerFilter = config.table === "learners" ? buildAdmissionRegisterExportFilter(req.query) : { where: "", params: [] };
        const rows = await getPaginatedRows({
          table: config.table,
          institutionId: crossScope ? exportInstitutionId : req.user.institution_id,
          scopeAllInstitutions: crossScope && !exportInstitutionId,
          searchFields: config.searchFields,
          q: req.query.q || "",
          extraWhere: `${scopedFilter.where}${registerFilter.where}`,
          extraParams: [...scopedFilter.params, ...registerFilter.params],
          limit: 5000
        });

        if (config.table === "learners") {
          const sections = buildAdmissionRegisterGroupedSections(rows);
          if (!sections.length) {
            return sendSimplePdf(res, "admission-register", ["No learners found."]);
          }
          const targetInstitutionId = exportInstitutionId || Number(rows[0]?.institution_id || 0) || Number(req.user.institution_id || 0);
          const scopedDocTitle = buildAdmissionRegisterScopedDocumentTitle(req.query);
          const fileBase = admissionRegisterScopedFileBase(req.query);
          const headerMeta = await loadInstitutionRegisterHeaderMeta(targetInstitutionId, {
            academic_year: req.query.academic_year || req.query.academicYear || "",
            term: req.query.term || "",
            total_count: rows.length,
            document_title: scopedDocTitle
          });
          const printMeta = {
            printed_by: cleanValue(req.user?.full_name || req.user?.username || "User"),
            printed_at: formatPrintTimestamp()
          };
          return sendAdmissionRegisterPdf(res, scopedDocTitle, sections, headerMeta, printMeta, { fileBaseName: fileBase });
        }
        if (config.table === "teacher_profiles" || config.table === "non_teaching_staff_profiles") {
          const docTitle =
            config.table === "teacher_profiles" ? "TEACHERS BIO DATA REGISTER" : "SUPPORT STAFF BIO DATA REGISTER";
          const targetInstitutionId = exportInstitutionId || Number(rows[0]?.institution_id || 0) || Number(req.user.institution_id || 0);
          const headerMeta = await loadInstitutionRegisterHeaderMeta(targetInstitutionId, {
            total_count: rows.length,
            document_title: docTitle
          });
          if (headerMeta) {
            const printMeta = {
              printed_by: cleanValue(req.user?.full_name || req.user?.username || "User"),
              printed_at: formatPrintTimestamp()
            };
            const headers = config.fields || (rows.length ? Object.keys(rows[0]) : []);
            return sendInstitutionBioDataPdf(res, {
              title: docTitle.toLowerCase().replace(/\s+/g, "-"),
              headerMeta,
              printMeta,
              headers,
              rows
            });
          }
        }
        const exportRows = rows;
        const headers = exportRows.length ? Object.keys(exportRows[0]) : ["No Data"];
        const lines = exportRows.length
          ? exportRows.map((row) => headers.map((header) => `${header}: ${row[header] ?? ""}`).join(" | "))
          : ["No Data"];
        sendSimplePdf(res, `${config.table}-report`, lines);
      })
    );

    app.get(
      `${config.route}/export/excel`,
      auth,
      enforceModuleAccess(config.moduleKey),
      enforceRole(config.allowedRoles),
      enforcePermission(PERMISSIONS.VIEW),
      asyncHandler(async (req, res) => {
        const scopedFilter = getScopedFilter(config, req.user);
        const exportInstitutionId = resolveActorInstitutionId(req);
        const crossScope = canManageAcrossInstitutions(req.user);
        const registerFilter = config.table === "learners" ? buildAdmissionRegisterExportFilter(req.query) : { where: "", params: [] };
        const rows = await getPaginatedRows({
          table: config.table,
          institutionId: crossScope ? exportInstitutionId : req.user.institution_id,
          scopeAllInstitutions: crossScope && !exportInstitutionId,
          searchFields: config.searchFields,
          q: req.query.q || "",
          extraWhere: `${scopedFilter.where}${registerFilter.where}`,
          extraParams: [...scopedFilter.params, ...registerFilter.params],
          limit: 5000
        });
        if (config.table === "learners") {
          const sections = buildAdmissionRegisterGroupedSections(rows);
          return sendAdmissionRegisterExcel(res, "admission-register", sections);
        }
        const exportRows = rows;
        const headers = exportRows.length ? Object.keys(exportRows[0]) : ["No Data"];
        const dataRows = exportRows.length ? exportRows.map((row) => headers.map((header) => row[header])) : [];
        await sendSimpleExcel(res, config.table, headers, dataRows);
      })
    );
  });

  app.post(
    "/api/admission/learners/bulk-import",
    auth,
    enforceModuleAccess(MODULE_KEYS.ADMISSION),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.HEAD_OF_INSTITUTION_2,
      ROLES.DEPUTY_HEAD_OF_INSTITUTION,
      ROLES.TEACHER
    ]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const admissionCfg = moduleConfigs.find((c) => c.route === "/api/admission/learners");
      const allowedFields = admissionCfg ? admissionCfg.fields : [];
      const rowsIn = Array.isArray(req.body?.rows) ? req.body.rows : [];
      if (!rowsIn.length) {
        return res.status(400).json({ error: "rows array is required (parsed CSV)." });
      }
      if (rowsIn.length > 5000) {
        return res.status(400).json({ error: "Maximum 5000 learner rows per upload." });
      }
      const learnerSerialColumn = await getExistingColumns("learners", ["learner_serial_number"]);
      const hasSerialCol = learnerSerialColumn.includes("learner_serial_number");
      let created = 0;
      const errors = [];

      // eslint-disable-next-line no-await-in-loop
      for (let i = 0; i < rowsIn.length; i += 1) {
        const rawRow = rowsIn[i];
        if (!rawRow || typeof rawRow !== "object") {
          errors.push({ index: i, error: "Empty row." });
          // eslint-disable-next-line no-continue
          continue;
        }
        const payload = { ...rawRow };
        const fname = cleanValue(payload.full_name || "");
        if (!fname) {
          const assembled = [payload.first_name, payload.middle_name, payload.last_name, payload.other_names]
            .map((part) => cleanValue(part || ""))
            .filter(Boolean)
            .join(" ")
            .trim();
          if (assembled) {
            payload.full_name = assembled;
          }
        }
        const dataPrep = pickFields(payload, allowedFields);
        if (Object.prototype.hasOwnProperty.call(dataPrep, "learner_serial_number")) {
          delete dataPrep.learner_serial_number;
        }
        dataPrep.institution_id = req.user.institution_id;
        dataPrep.created_by_user_id = req.user.id;
        const firstName = cleanValue(dataPrep.first_name || "");
        const lastName = cleanValue(dataPrep.last_name || "");
        if (!firstName || !lastName) {
          errors.push({ index: i, error: "first_name and last_name are required." });
          // eslint-disable-next-line no-continue
          continue;
        }
        if (!cleanValue(dataPrep.full_name || "")) {
          dataPrep.full_name = [firstName, cleanValue(dataPrep.middle_name || ""), lastName, cleanValue(dataPrep.other_names || "")]
            .filter(Boolean)
            .join(" ")
            .trim();
        }
        const gradePart = cleanValue(dataPrep.grade || "");
        const formPart = cleanValue(dataPrep.form_name || "");
        if (gradePart && formPart) {
          errors.push({ index: i, error: "Select either Grade or Form, not both." });
          // eslint-disable-next-line no-continue
          continue;
        }
        if (!gradePart && !formPart) {
          errors.push({ index: i, error: "Either Grade or Form must be provided." });
          // eslint-disable-next-line no-continue
          continue;
        }
        if (formPart) {
          dataPrep.grade = "";
        } else {
          dataPrep.form_name = null;
        }
        const lc = cleanValue(dataPrep.learner_condition || "").toLowerCase();
        if (lc !== "with disability" && lc !== "yes") {
          dataPrep.disability_type = null;
        }
        const mc = cleanValue(dataPrep.has_medical_condition || "").toLowerCase();
        if (mc !== "yes") {
          dataPrep.medical_condition_notes = null;
        }
        try {
          const insertRow = await filterRowByTableColumns("learners", dataPrep);
          const columns = Object.keys(insertRow);
          if (!columns.length) {
            errors.push({ index: i, error: "No valid learner fields." });
            // eslint-disable-next-line no-continue
            continue;
          }
          const placeholders = columns.map(() => "?").join(", ");
          const sql = `INSERT INTO learners (${columns.join(", ")}) VALUES (${placeholders})`;
          // eslint-disable-next-line no-await-in-loop
          const result = await query(sql, Object.values(insertRow));
          if (hasSerialCol && result.insertId) {
            const nextSerial = await nextLearnerSerialForInstitution(req.user.institution_id);
            // eslint-disable-next-line no-await-in-loop
            await query(
              `UPDATE learners
               SET learner_serial_number = ?
               WHERE id = ? AND institution_id = ?`,
              [nextSerial, Number(result.insertId), req.user.institution_id]
            );
            // eslint-disable-next-line no-await-in-loop
            await assignLearnerSystemId(Number(result.insertId), req.user.institution_id);
          }
          await auditLog(req.user, "BULK_CREATE", "learners", result.insertId, { row_index: i });
          created += 1;
        } catch (err) {
          errors.push({ index: i, error: String(err?.message || err || "Insert failed.") });
        }
      }
      await auditLog(req.user, "BULK_IMPORT_LEARNERS", "learners", null, {
        attempted: rowsIn.length,
        created,
        error_count: errors.length
      });
      res.json({
        message: "Bulk learner import finished.",
        attempted: rowsIn.length,
        created,
        failed: errors.length,
        errors: errors.slice(0, 40)
      });
    })
  );

  app.get(
    "/api/admission/online-requests",
    auth,
    enforceModuleAccess(MODULE_KEYS.ADMISSION),
    enforcePermission(PERMISSIONS.VIEW),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.SYSTEM_ADMINISTRATOR
    ]),
    asyncHandler(async (req, res) => {
      const normalizedRole = normalizeRole(req.user.role);
      const statusFilter = optionalUpper(req.query?.status);
      const limit = parseBoundedInt(req.query?.limit, { fallback: 400, min: 1, max: 1000 });
      let sql = `
        SELECT *
        FROM online_admission_requests
        WHERE 1 = 1`;
      const params = [];
      if (!isAnySystemDeveloperRole(normalizedRole)) {
        sql += " AND institution_id = ?";
        params.push(req.user.institution_id);
      }
      if (statusFilter) {
        sql += " AND status = ?";
        params.push(statusFilter);
      }
      sql += ` ORDER BY created_at DESC LIMIT ${limit}`;
      const rows = await query(sql, params);
      const items = rows.map((row) => ({
        ...row,
        learning_areas_summary: summarizeOnlineAdmissionLearningAreas(row.payload_json)
      }));
      res.json({ items });
    })
  );

  app.get(
    "/api/admission/online-requests/:id",
    auth,
    enforceModuleAccess(MODULE_KEYS.ADMISSION),
    enforcePermission(PERMISSIONS.VIEW),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.SYSTEM_ADMINISTRATOR
    ]),
    asyncHandler(async (req, res) => {
      const requestId = Number(req.params.id || 0);
      if (!requestId) {
        return res.status(400).json({ error: "Valid request id is required." });
      }
      const normalizedRole = normalizeRole(req.user.role);
      const rows = await query(`SELECT * FROM online_admission_requests WHERE id = ? LIMIT 1`, [requestId]);
      if (!rows.length) {
        return res.status(404).json({ error: "Admission request was not found." });
      }
      const record = rows[0];
      const scopeError = await assertInstitutionScopeAccess(
        req,
        record.institution_id,
        "You can only view admission submissions for institutions you manage."
      );
      if (scopeError) {
        return res.status(scopeError.status).json({ error: scopeError.error });
      }
      if (!isAnySystemDeveloperRole(normalizedRole) && Number(record.institution_id || 0) !== Number(req.user.institution_id || 0)) {
        return res.status(403).json({ error: "You cannot access admission submissions outside your institution." });
      }
      const parsedPayload = parseStoredJson(record.payload_json);
      res.json({
        item: {
          ...record,
          learning_areas: parseOnlineAdmissionPayloadLearningAreas(record.payload_json),
          learning_areas_summary: summarizeOnlineAdmissionLearningAreas(record.payload_json),
          payload_json_parsed: parsedPayload
        }
      });
    })
  );

  app.patch(
    "/api/admission/online-requests/:id",
    auth,
    enforceModuleAccess(MODULE_KEYS.ADMISSION),
    enforcePermission(PERMISSIONS.UPDATE),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.SYSTEM_ADMINISTRATOR
    ]),
    asyncHandler(async (req, res) => {
      const requestId = Number(req.params.id || 0);
      if (!requestId) {
        return res.status(400).json({ error: "Valid request id is required." });
      }
      const normalizedStatusInput = cleanValue(req.body?.status || "").toUpperCase();
      const allowedStatuses = new Set([
        "PENDING",
        "APPROVED",
        "REJECTED",
        "WAITLIST",
        "WAITING_LIST",
        "MORE_INFO",
        "MORE_INFORMATION_REQUIRED",
        "INTERVIEW_REQUESTED"
      ]);
      if (!normalizedStatusInput || !allowedStatuses.has(normalizedStatusInput)) {
        return res.status(400).json({ error: "status must reference a recognised admission workflow outcome." });
      }
      let normalizedStoredStatus = normalizedStatusInput;
      if (normalizedStoredStatus === "WAITING_LIST") normalizedStoredStatus = "WAITLIST";
      if (normalizedStoredStatus === "MORE_INFORMATION_REQUIRED") normalizedStoredStatus = "MORE_INFO";

      const reviewComment = cleanOptionalValue(req.body?.review_comment || req.body?.comment);
      const rows = await query(`SELECT * FROM online_admission_requests WHERE id = ? LIMIT 1`, [requestId]);
      if (!rows.length) {
        return res.status(404).json({ error: "Admission request was not found." });
      }
      const record = rows[0];
      const scopeError = await assertInstitutionScopeAccess(
        req,
        record.institution_id,
        "You can only update admission submissions for institutions you manage."
      );
      if (scopeError) {
        return res.status(scopeError.status).json({ error: scopeError.error });
      }

      await query(
        `UPDATE online_admission_requests
         SET status = ?,
             review_comment = ?,
             reviewed_at = NOW(),
             reviewed_by_user_id = ?
         WHERE id = ?`,
        [normalizedStoredStatus, reviewComment || null, req.user.id, requestId]
      );

      await auditLog(req.user, "ONLINE_ADMISSION_REQUEST_DECISION", "online_admission_requests", requestId, {
        institution_id: record.institution_id,
        status: normalizedStoredStatus,
        review_comment: reviewComment || null
      });

      const applicantEmail = cleanOptionalValue(record.applicant_email);
      const applicantPhone = cleanOptionalValue(record.applicant_phone);
      const learnerName = cleanValue(record.learner_name || "");
      const instRows = await query(`SELECT institution_name FROM institutions WHERE id = ? LIMIT 1`, [
        record.institution_id
      ]);
      const institutionName = cleanValue(instRows[0]?.institution_name || "Institution");
      const statusLabel = normalizedStoredStatus.replace(/_/g, " ");
      const smsBody =
        learnerName ?
          `${learnerName}: admission status updated to ${statusLabel}. ${cleanValue(reviewComment || "")}`
          : `Admission status updated to ${statusLabel}. ${cleanValue(reviewComment || "")}`;

      await Promise.all(
        [
          applicantEmail && emailChannelReady()
            ? sendTransactionalEmail({
              to: applicantEmail,
              subject: `${institutionName} ΓÇö Admission update`,
              text: [`Status: ${statusLabel}`, learnerName ? `Learner: ${learnerName}` : "", "", reviewComment || ""].join(
                "\n"
              )
            })
            : null,
          applicantPhone && smsChannelReady() ? sendTransactionalSms({ to: applicantPhone, text: smsBody }) : null
        ]
          .filter(Boolean)
          .map((promise) =>
            promise.catch((err) => {
              // eslint-disable-next-line no-console
              console.warn("[online-admission] applicant notify:", err?.message || err);
            })
          )
      );

      res.json({ message: "Admission request workflow updated.", id: requestId, status: normalizedStoredStatus });
    })
  );

  app.get(
    "/api/admission/learners/register-count",
    auth,
    enforceModuleAccess(MODULE_KEYS.ADMISSION),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.SYSTEM_ADMINISTRATOR,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.HEAD_OF_INSTITUTION_2,
      ROLES.DEPUTY_HEAD_OF_INSTITUTION,
      ROLES.ICT_MANAGER,
      ROLES.MOD,
      ROLES.TSC,
      ROLES.TEACHER,
      ROLES.CLASS_TEACHER
    ]),
    asyncHandler(async (req, res) => {
      const exportInstitutionId = resolveActorInstitutionId(req);
      const crossScope = canManageAcrossInstitutions(req.user);
      const institutionId = crossScope ? exportInstitutionId : req.user.institution_id;
      const registerFilter = buildAdmissionRegisterExportFilter(req.query);
      if (!institutionId && !crossScope) {
        return res.json({ count: 0, message: "Institution scope required." });
      }
      const params = [];
      let where = "WHERE 1=1";
      if (institutionId) {
        where += " AND institution_id = ?";
        params.push(institutionId);
      }
      where += registerFilter.where;
      params.push(...registerFilter.params);
      const countRows = await query(`SELECT COUNT(*) AS total FROM learners ${where}`, params).catch(() => [{ total: 0 }]);
      const count = Number(countRows[0]?.total || 0);
      res.json({
        count,
        scope: registerFilter.scope,
        grade: registerFilter.gradeForm || null,
        stream: registerFilter.stream || null,
        message: count ? null : "No learners found for the selected filters."
      });
    })
  );

  app.get(
    "/api/admission/learners/register-header-meta",
    auth,
    enforceModuleAccess(MODULE_KEYS.ADMISSION),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.HEAD_OF_INSTITUTION_2,
      ROLES.DEPUTY_HEAD_OF_INSTITUTION,
      ROLES.ICT_MANAGER,
      ROLES.SYSTEM_ADMINISTRATOR,
      ROLES.TEACHER,
      ROLES.CLASS_TEACHER
    ]),
    asyncHandler(async (req, res) => {
      const institutionId = resolveActorInstitutionId(req) || Number(req.user?.institution_id || 0);
      if (!institutionId) {
        return res.status(400).json({ error: "institution_id is required for this account." });
      }
      const scopedDocTitle = buildAdmissionRegisterScopedDocumentTitle(req.query);
      const totalCount = Math.max(Number(req.query.total_count || req.query.totalCount || 0), 0);
      const headerMeta = await loadInstitutionRegisterHeaderMeta(institutionId, {
        academic_year: req.query.academic_year || req.query.academicYear || "",
        term: req.query.term || "",
        total_count: totalCount,
        document_title: scopedDocTitle
      });
      if (!headerMeta) {
        return res.status(404).json({ error: "Institution not found." });
      }
      res.json(headerMeta);
    })
  );

  app.get(
    "/api/admission/learners/next-admission-number",
    auth,
    enforceModuleAccess(MODULE_KEYS.ADMISSION),
    enforceRole([
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.HEAD_OF_INSTITUTION_2,
      ROLES.DEPUTY_HEAD_OF_INSTITUTION,
      ROLES.SYSTEM_ADMINISTRATOR,
      ROLES.TEACHER
    ]),
    asyncHandler(async (req, res) => {
      const seed = cleanOptionalValue(req.query?.seed);
      const grade = cleanOptionalValue(req.query?.grade);
      const formName = cleanOptionalValue(req.query?.form_name);
      const stream = cleanOptionalValue(req.query?.stream);
      const preview = await nextAdmissionNumber({
        institutionId: Number(req.user.institution_id),
        seed: seed || "",
        grade: grade || seed || "",
        form_name: formName,
        stream
      });
      res.json({
        admission_number: preview.admission_number,
        lin_serial_seed: preview.lin_serial_seed,
        sequence: preview.sequence,
        seed: preview.lin_serial_seed
      });
    })
  );

  app.get(
    "/api/admission/learners/preview-personal-number",
    auth,
    enforceModuleAccess(MODULE_KEYS.ADMISSION),
    enforceRole([
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.HEAD_OF_INSTITUTION_2,
      ROLES.DEPUTY_HEAD_OF_INSTITUTION,
      ROLES.SYSTEM_ADMINISTRATOR,
      ROLES.TEACHER
    ]),
    asyncHandler(async (req, res) => {
      const preview = await previewLearnerPersonalNumber(req.user.institution_id, {
        first_name: cleanValue(req.query?.first_name),
        learner_id: Number(req.query?.learner_id || 0),
        grade: cleanValue(req.query?.grade),
        form_name: cleanValue(req.query?.form_name),
        stream: cleanValue(req.query?.stream)
      });
      res.json(preview);
    })
  );

  app.get(
    "/api/admission/learners/next-learner-code",
    auth,
    enforceModuleAccess(MODULE_KEYS.ADMISSION),
    enforceRole([
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.HEAD_OF_INSTITUTION_2,
      ROLES.DEPUTY_HEAD_OF_INSTITUTION,
      ROLES.SYSTEM_ADMINISTRATOR,
      ROLES.TEACHER
    ]),
    asyncHandler(async (req, res) => {
      const learnerSerialColumns = await getExistingColumns("learners", ["learner_serial_number"]);
      const useSerialColumn = learnerSerialColumns.includes("learner_serial_number");
      const [row] = await query(
        `SELECT MAX(learner_serial_number) AS max_serial
         FROM learners
         WHERE institution_id = ?`,
        [Number(req.user.institution_id || 0)]
      );
      const nextSerial = Number(row?.max_serial || 0) + 1;
      const learnerCode = formatLearnerSchoolIdentity(nextSerial);
      res.json({
        next_serial: nextSerial,
        learner_code: learnerCode
      });
    })
  );

  app.post(
    "/api/admission/learners/next-admission-number",
    auth,
    enforceModuleAccess(MODULE_KEYS.ADMISSION),
    enforceRole([
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.HEAD_OF_INSTITUTION_2,
      ROLES.DEPUTY_HEAD_OF_INSTITUTION,
      ROLES.SYSTEM_ADMINISTRATOR,
      ROLES.TEACHER
    ]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const mode = cleanValue(req.body?.mode || "auto").toLowerCase();
      const seed = mode.includes("seed")
        ? cleanOptionalValue(req.body?.seed || "")
        : "";
      const grade = cleanOptionalValue(req.body?.grade || req.body?.grade_or_form || "");
      const formName = cleanOptionalValue(req.body?.form_name || "");
      const stream = cleanOptionalValue(req.body?.stream || "");
      const preview = await nextAdmissionNumber({
        institutionId: Number(req.user.institution_id),
        seed,
        grade: grade || seed,
        form_name: formName,
        stream
      });
      res.json({
        admission_number: preview.admission_number,
        lin_serial_seed: preview.lin_serial_seed,
        sequence: preview.sequence,
        mode,
        seed: preview.lin_serial_seed
      });
    })
  );

  app.get(
    "/api/admission/learners/:id/admission-form",
    auth,
    enforceModuleAccess(MODULE_KEYS.ADMISSION),
    enforceRole([
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.HEAD_OF_INSTITUTION_2,
      ROLES.DEPUTY_HEAD_OF_INSTITUTION,
      ROLES.SYSTEM_ADMINISTRATOR,
      ROLES.TEACHER
    ]),
    asyncHandler(async (req, res) => {
      const learnerId = Number(req.params.id || 0);
      if (!learnerId) {
        return res.status(400).json({ error: "Valid learner id is required." });
      }
      const rows = await query(
        `SELECT l.*, i.institution_name, i.institution_code, i.letterhead_file_path
         FROM learners l
         INNER JOIN institutions i ON i.id = l.institution_id
         WHERE l.id = ? AND l.institution_id = ?
         LIMIT 1`,
        [learnerId, req.user.institution_id]
      );
      if (!rows.length) {
        return res.status(404).json({ error: "Learner not found." });
      }
      const learner = rows[0];
      let resolvedLetterhead = cleanOptionalValue(learner.letterhead_file_path);
      if (!resolvedLetterhead) {
        const letterheadDocs = await query(
          `SELECT file_path
           FROM institution_documents
           WHERE institution_id = ?
             AND document_type IN ('institution_letterhead', 'admission_form_template')
           ORDER BY id DESC
           LIMIT 1`,
          [learner.institution_id]
        );
        resolvedLetterhead = cleanOptionalValue(letterheadDocs[0]?.file_path);
      }
      const letterheadMeta = await buildInstitutionLetterheadBootstrap(learner.institution_id);
      const learnerSerialLabel = formatLearnerSerial(learner.learner_serial_number || learner.id);
      const referenceNo = `ADM-FORM-${learnerSerialLabel || learner.id}-${dayjs().format("YYYYMMDDHHmmss")}`;
      res.json({
        reference_no: referenceNo,
        learner_serial_number: learner.learner_serial_number || null,
        learner_serial_label: learnerSerialLabel || null,
        generated_at: dayjs().format("YYYY-MM-DD HH:mm:ss"),
        title: "Institution Admission Form",
        letterhead_file_path: letterheadMeta.letterhead_file_path || resolvedLetterhead || null,
        ...letterheadMeta,
        learner_details: learner,
        parent_guardian_details: {
          parent_full_name: learner.parent_full_name,
          parent_relationship: learner.parent_relationship,
          parent_id_number: learner.parent_id_number,
          parent_phone: learner.parent_phone,
          parent_phone_secondary: learner.parent_phone_secondary,
          parent_email: learner.parent_email,
          parent_residence: learner.parent_residence,
          parent_nationality: learner.parent_nationality,
          parent_occupation: learner.parent_occupation,
          parent2_full_name: learner.parent2_full_name,
          parent2_relationship: learner.parent2_relationship,
          parent2_phone_primary: learner.parent2_phone_primary,
          parent2_phone_secondary: learner.parent2_phone_secondary,
          parent2_email: learner.parent2_email,
          parent2_residence: learner.parent2_residence
        },
        learner_declaration:
          "I hereby confirm that the information provided above is true and complete to the best of my knowledge.",
        parent_declaration:
          "I/we, the parent/guardian, confirm that this learner's details are accurate and authorize this admission request.",
        signature_fields: {
          learner_signature: "",
          learner_signature_date: "",
          parent_signature: "",
          parent_signature_date: ""
        }
      });
    })
  );

  app.get(
    "/api/admission/learners/:id/admission-letter",
    auth,
    enforceModuleAccess(MODULE_KEYS.ADMISSION),
    enforceRole([
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.HEAD_OF_INSTITUTION_2,
      ROLES.DEPUTY_HEAD_OF_INSTITUTION,
      ROLES.SYSTEM_ADMINISTRATOR,
      ROLES.TEACHER
    ]),
    asyncHandler(async (req, res) => {
      const learnerId = Number(req.params.id || 0);
      if (!learnerId) {
        return res.status(400).json({ error: "Valid learner id is required." });
      }
      const rows = await query(
        `SELECT l.*, i.institution_name, i.institution_code, i.letterhead_file_path,
                i.admission_letter_template_text, i.admission_letter_template_file_url
         FROM learners l
         INNER JOIN institutions i ON i.id = l.institution_id
         WHERE l.id = ? AND l.institution_id = ?
         LIMIT 1`,
        [learnerId, req.user.institution_id]
      );
      if (!rows.length) {
        return res.status(404).json({ error: "Learner not found." });
      }
      const learner = rows[0];
      let resolvedLetterhead = cleanOptionalValue(learner.letterhead_file_path);
      let resolvedTemplateFile = cleanOptionalValue(learner.admission_letter_template_file_url);
      if (!resolvedLetterhead || !resolvedTemplateFile) {
        const institutionDocs = await query(
          `SELECT document_type, file_path
           FROM institution_documents
           WHERE institution_id = ?
             AND document_type IN ('institution_letterhead', 'admission_letter_template')
           ORDER BY id DESC`,
          [learner.institution_id]
        );
        if (!resolvedLetterhead) {
          const letterhead = institutionDocs.find((row) => cleanValue(row.document_type) === "institution_letterhead");
          resolvedLetterhead = cleanOptionalValue(letterhead?.file_path);
        }
        if (!resolvedTemplateFile) {
          const admissionLetter = institutionDocs.find((row) => cleanValue(row.document_type) === "admission_letter_template");
          resolvedTemplateFile = cleanOptionalValue(admissionLetter?.file_path);
        }
      }
      const baseTemplate = cleanOptionalValue(learner.admission_letter_template_text) || [
        "Dear {{LEARNER_NAME}},",
        "",
        "We are pleased to offer you admission to {{INSTITUTION_NAME}}.",
        "Admission Number: {{ADMISSION_NUMBER}}",
        "Learner Serial Number: {{LEARNER_SERIAL_NUMBER}}",
        "Grade/Form: {{GRADE_FORM}}",
        "Stream: {{STREAM}}",
        "",
        "Reporting Date: {{REPORTING_DATE}}",
        "",
        "Please present this letter during reporting together with required documents.",
        "",
        "Yours faithfully,",
        "Head of Institution"
      ].join("\n");
      const renderedLetter = baseTemplate
        .replaceAll("{{LEARNER_NAME}}", cleanValue(learner.full_name || "-"))
        .replaceAll("{{INSTITUTION_NAME}}", cleanValue(learner.institution_name || "-"))
        .replaceAll("{{INSTITUTION_CODE}}", cleanValue(learner.institution_code || "-"))
        .replaceAll("{{ADMISSION_NUMBER}}", cleanValue(learner.admission_number || "-"))
        .replaceAll("{{LEARNER_SERIAL_NUMBER}}", cleanValue(formatLearnerSerial(learner.learner_serial_number || learner.id) || "-"))
        .replaceAll("{{GRADE_FORM}}", cleanValue(learner.grade || learner.form_name || "-"))
        .replaceAll("{{STREAM}}", cleanValue(learner.stream || "-"))
        .replaceAll("{{REPORTING_DATE}}", dayjs().add(7, "day").format("YYYY-MM-DD"))
        .replaceAll("{{DATE_TIME}}", dayjs().format("YYYY-MM-DD HH:mm:ss"));
      const letterheadMeta = await buildInstitutionLetterheadBootstrap(learner.institution_id);
      res.json({
        learner_id: learner.id,
        learner_serial_number: learner.learner_serial_number || null,
        learner_serial_label: formatLearnerSerial(learner.learner_serial_number || learner.id) || null,
        learner_name: learner.full_name,
        admission_number: learner.admission_number,
        generated_at: dayjs().format("YYYY-MM-DD HH:mm:ss"),
        letterhead_file_path: letterheadMeta.letterhead_file_path || resolvedLetterhead || null,
        ...letterheadMeta,
        template_file_url: resolvedTemplateFile || null,
        letter_text: renderedLetter
      });
    })
  );

  app.get(
    "/api/learner/materials",
    auth,
    enforceModuleAccess(MODULE_KEYS.LEARNER_MATERIALS),
    enforceRole([ROLES.LEARNER]),
    asyncHandler(async (req, res) => {
      const learnerRows = await query(
        "SELECT grade, stream FROM learners WHERE id = ? AND institution_id = ? LIMIT 1",
        [req.user.learner_id, req.user.institution_id]
      );
      if (!learnerRows.length) {
        return res.status(404).json({ error: "Learner profile not found." });
      }
      const learner = learnerRows[0];
      const resources = await query(
        `SELECT *
         FROM learner_resources
         WHERE institution_id = ? AND grade = ? AND (stream = ? OR stream IS NULL OR stream = '')
         ORDER BY id DESC`,
        [req.user.institution_id, learner.grade, learner.stream || ""]
      );
      res.json(resources);
    })
  );

  app.get(
    "/api/learner/marks",
    auth,
    enforceModuleAccess(MODULE_KEYS.LEARNER_MATERIALS),
    enforceRole([ROLES.LEARNER]),
    asyncHandler(async (req, res) => {
      const rows = await query(
        `SELECT learner_name, exam_type, subject, marks, percentage, cbc_grade_band, term, year
         FROM academic_marks
         WHERE institution_id = ? AND learner_id = ?`,
        [req.user.institution_id, req.user.learner_id]
      );
      res.json(rows);
    })
  );
}

module.exports = { registerLearnersLegacyRoutes };
