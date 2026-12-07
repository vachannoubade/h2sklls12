# MarketMate AI — Requirements Traceability Matrix

## Compulsory Functional Requirements

| ID | Requirement | Target Modules | Stage | Status | Verification |
|---|---|---|---|---|---|
| FR-1 | Business owners can create a business profile (+ product catalog) | `businesses`, `products` tables, `BusinessProfilePage.tsx`, `backend/app/api/{businesses,products}.py` | Stage 01 | Implemented (live SQL migration execution pending user run in Supabase SQL Editor) | Pytest (`test_businesses_products.py`), Vitest (`App.test.tsx`), Playwright (`smoke.spec.ts`) |
| FR-2 | Generate social media captions & promotional content (EN/HI/MR) | `generated_contents` table, `backend/app/ai/`, Content Studio page | Stage 02 | Schema + AI boundary ready | Pending Stage 02 |
| FR-3 | Suggest marketing campaigns based on products & target audiences | `campaigns`, `campaign_products`, `campaign_activities`, Campaigns page | Stage 02 | Schema + RLS ready | Pending Stage 02 |
| FR-4 | Identify potential customer groups (explicitly marked as inferred) | `customer_segments` table, Customer Insights page | Stage 02 | Schema + RLS ready | Pending Stage 02 |
| FR-5 | Recommend promotional offers & discounts (profit-protected) | `offers` table, `backend/app/domain/money.py`, Smart Offers page | Stage 03 | Schema + deterministic snapshot helper ready | Unit tested (`test_domain_money.py`) |
| FR-6 | Display basic marketing performance analytics | `performance_records` table, `backend/app/analytics/`, Recharts dashboard | Stage 04 | Schema + safe division helpers ready | Unit tested (`test_domain_money.py`) |
| FR-7 | Suggest improvements based on campaign results | `recommendations` table, Analytics optimization engine | Stage 04 | Schema + RLS ready | Pending Stage 04 |

## Business & Presentation Requirements

| ID | Requirement | Planned Location | Stage | Status |
|---|---|---|---|---|
| BR-1 | Identify target customers (cafés, restaurants, boutiques, salons, local shops, home businesses) | Product pitch / Overview & Stage 06 presentation | Stage 06 | Documented |
| BR-2 | Explain revenue model (Freemium / affordable INR monthly SaaS tiers) | Stage 06 presentation & docs | Stage 06 | Planned |
| BR-3 | Explain small business benefits (replaces expensive agencies, protects unit profit) | Stage 06 presentation & docs | Stage 06 | Planned |
| BR-4 | Provide basic competitor comparison (vs agencies, generic chatbots, Canva/Buffer) | Stage 06 presentation & docs | Stage 06 | Planned |
| BR-5 | Explain scalability (multi-tenant Supabase RLS, stateless FastAPI, regional languages) | `ARCHITECTURE.md` & Stage 06 presentation | Stage 00 / 06 | Architecture ready |
