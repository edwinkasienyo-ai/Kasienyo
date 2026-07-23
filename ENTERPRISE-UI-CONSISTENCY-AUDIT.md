# Enterprise UI Consistency Audit — rev132

## Action bar standard (rev132)

| Class | Color | Actions |
|-------|-------|---------|
| `.ea-btn--view/edit/save/print/pdf/copy` | Blue | Primary CRUD |
| `.ea-btn--delete` | Red | Destructive |
| `.ea-btn--disable` | Orange | Deactivate/disable |
| `.ea-btn--activate` | Green | Enable/activate |

Files: `public/modules/shared/enterprise-actions.js`, `.css`

## Applied

- Institutions & Users Registry row actions

## Pending (top CRUD modules)

- admission, management-teachers, finance-fee-payments, hr-leave, communication-announcements, attendance, management-bom, welfare-members, laws, system-recycle-bin

## Shell consistency

- Enterprise topbar + sidebar groups match MODULE-REGISTRY.md
- Module headers use `.module-header-card`
