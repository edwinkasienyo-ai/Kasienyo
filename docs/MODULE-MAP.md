# Module map

Source: `modules/registry.js`

| Module | UI | Backend | Services |
|--------|-----|---------|----------|
| institutions | dashboard | src/app.js | — |
| students | dashboard | src/app.js | — |
| staff | dashboard | src/app.js | — |
| finance | dashboard | src/app.js | — |
| exams | public/modules/examinations | src/app.js | examAiService |
| questionbanks | — | src/app.js | QuestionBank/ |
| attendance | dashboard | src/app.js | — |
| reports | dashboard | src/app.js | services/reports |
| analytics | dashboard | src/app.js | services/analytics |
| uploads | dashboard | upload routes | services/storage |
| otp | login | src/app.js | services/otp |
| authentication | login | src/middleware/auth | services/auth |

Each module folder under `/modules/{name}/` can later hold:

- `routes.js`, `service.js`, `validation.js`, `README.md`

Until then, registry documents ownership without moving code.
