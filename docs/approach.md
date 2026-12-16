# Approach note

**Devesh Pillai** · [LinkedIn](https://www.linkedin.com/in/deveshp2004)

RosterDesk models staffing as daily brand duties backed by employee-to-brand-to-process qualifications. Brand calendars, process rules, holidays, weekly offs and approved absences determine the demand and available staff for each date.

The scheduler searches for qualified, non-overlapping employee sets that satisfy process minimums. It assigns remaining eligible duties using primary assignments and preferences, then runs an independent validation pass. When requirements cannot be met, the draft retains explicit gaps and publication is blocked until mandatory errors are resolved. Repairs focus on affected dates and favor existing assignments.

The interface uses browser JavaScript modules with a Node API. PostgreSQL stores the hosted workspace records and SQLite supports credential-free local development. Revision checks protect against stale writes. Browser-scoped workspace keys and backup export keep the public demonstration isolated.

The main tradeoff is a daily pooled-duty model. It assumes qualified processes at one brand can be covered within the same duty. A production version would add shift-level capacity, account-based access, audit logs and a full constraint solver.
