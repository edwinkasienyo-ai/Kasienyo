/** IMIS Library Management hub (rev332). */
(function (global) {
  const factory = global.IMIS_STANDALONE_HUB_FACTORY;
  if (!factory) return;

  const hub = factory({
    moduleId: "library-management",
    subIdPrefix: "lib",
    focusKey: "libraryFocus",
    defaultFocus: "catalog",
    title: "Library Management",
    apiBase: "/api/library",
    kpiKeys: [
      { key: "total_titles", label: "Catalog titles" },
      { key: "copies_available", label: "Available copies" },
      { key: "active_loans", label: "Active loans" },
      { key: "overdue_loans", label: "Overdue" },
      { key: "pending_returns", label: "Pending returns" },
      { key: "new_acquisitions", label: "New acquisitions" },
      { key: "digital_resources", label: "Digital resources" },
      { key: "members_registered", label: "Members" },
      { key: "reservations", label: "Reservations" },
      { key: "lost_damaged", label: "Lost / damaged" }
    ],
    demoStats: {
      total_titles: 4200,
      copies_available: 3180,
      active_loans: 186,
      overdue_loans: 14,
      pending_returns: 22,
      new_acquisitions: 48,
      digital_resources: 320,
      members_registered: 890,
      reservations: 9,
      lost_damaged: 3
    },
    demoRows: {
      catalog: [
        { id: 1, isbn: "978-9966-001", title: "Mathematics Grade 7", author: "KLB", copies: 45, available: 38 },
        { id: 2, isbn: "978-9966-042", title: "Integrated Science", author: "Oxford", copies: 30, available: 22 }
      ],
      borrowing: [
        { id: 1, loan_ref: "LN-DEMO-001", member: "John Kamau (G7A)", title: "Mathematics Grade 7", due_date: "2026-06-20", status: "Active" },
        { id: 2, loan_ref: "LN-DEMO-002", member: "Mary Achieng (G8B)", title: "Kiswahili Mufti", due_date: "2026-06-12", status: "Overdue" }
      ],
      returns: [
        { id: 1, loan_ref: "LN-DEMO-003", member: "Peter Otieno", title: "History & Govt", returned_on: "2026-06-14", condition: "Good" }
      ]
    },
    submodules: {
      dashboard: { title: "Library Dashboard", subtitle: "Catalog, circulation, and member activity." },
      catalog: {
        title: "Library Catalog",
        subtitle: "Books and learning resources register.",
        entity: "catalog",
        columns: ["ISBN", "Title", "Author", "Copies", "Available"],
        fields: [
          { name: "isbn", label: "ISBN / Barcode" },
          { name: "title", label: "Title" },
          { name: "author", label: "Author" },
          { name: "copies", label: "Copies", type: "number" }
        ],
        rowHtml: (r) =>
          `<tr><td>${r.isbn || r.id}</td><td>${r.title || ""}</td><td>${r.author || ""}</td><td>${r.copies ?? ""}</td><td>${r.available ?? r.copies ?? ""}</td></tr>`
      },
      borrowing: {
        title: "Borrowing",
        subtitle: "Issue books and track active loans.",
        entity: "borrowing",
        columns: ["Ref", "Member", "Title", "Due", "Status"],
        fields: [
          { name: "member", label: "Member (learner/staff)" },
          { name: "title", label: "Book title" },
          { name: "due_date", label: "Due date", type: "date" }
        ],
        rowHtml: (r) =>
          `<tr><td>${r.loan_ref || r.id}</td><td>${r.member || ""}</td><td>${r.title || ""}</td><td>${r.due_date || ""}</td><td>${r.status || "Active"}</td></tr>`
      },
      returns: {
        title: "Returns",
        subtitle: "Process book returns and condition checks.",
        entity: "returns",
        columns: ["Ref", "Member", "Title", "Returned", "Condition"],
        fields: [
          { name: "loan_ref", label: "Loan reference" },
          { name: "member", label: "Member" },
          { name: "condition", label: "Condition", placeholder: "Good / Damaged" }
        ],
        rowHtml: (r) =>
          `<tr><td>${r.loan_ref || r.id}</td><td>${r.member || ""}</td><td>${r.title || ""}</td><td>${r.returned_on || ""}</td><td>${r.condition || "Good"}</td></tr>`
      },
      reports: {
        title: "Library Reports",
        subtitle: "Circulation and acquisition summary.",
        demoSummary:
          "LIBRARY REPORT (Demo)\n\nTitles: 4200 | Active loans: 186 | Overdue: 14\nNew acquisitions (term): 48\nDigital resources: 320\n\nGenerated for SSD demonstration."
      },
      reservations: { title: "Reservations", subtitle: "Book reservation queue and holds." },
      fines: { title: "Fines", subtitle: "Overdue fines and payment tracking." },
      "digital-library": { title: "Digital Library", subtitle: "Digital resources and online access." },
      ebooks: { title: "E-Books", subtitle: "Electronic book catalog and lending." },
      journals: { title: "Journals", subtitle: "Periodicals and journal subscriptions." },
      "resource-tracking": { title: "Resource Tracking", subtitle: "Track learning resource utilization." },
      "library-analytics": { title: "Library Analytics", subtitle: "Circulation trends and usage metrics." }
    }
  });

  global.IMIS_LIBRARY_HUB = { renderLibraryHub: hub.renderHub, resolveFocus: hub.resolveFocus, SUBMODULES: hub.SUBMODULES };
})(typeof window !== "undefined" ? window : globalThis);
