# Decisions

One line a decision, numbered and dated. A recorded decision is not reopened without the owner.
A big one, hard to undo or long discussed, has a page with its reasons in `docs/adr/`, named at the end of its line (the skill `record-decision`).

1. 28 December 2026: All product code is TypeScript, and every screen follows the Madav House theme. The owner asked for both at the start.
2. 28 December 2026: One big project with several parts, not a small app. Hiring, joining and the employee record each get their own place and can grow; the price is more folders at the start. The owner: "Set up as big project".
3. 29 December 2026: Many companies share one app, and each sees only its own people. `docs/adr/0003-many-companies-one-app.md`
4. 29 December 2026: One global core that works in any country, with a pack beside it for each country, added one at a time. `docs/adr/0004-global-core-and-country-packs.md`
5. 29 December 2026: The real app is built from the start, not a trial, so that nothing is built twice. The mock-up does the job of showing the idea. The owner: "Real from the start".
6. 30 December 2026: Leave requests are not in the first version. They come right after it, so that the first version is ready sooner. The owner: "No, right after it".
7. 30 December 2026: The app is fully separate from the other Madav Studio apps, with its own sign-in and its own records. It shares only their look, the Madav House theme. The owner: "Fully separate, for good".
8. 30 December 2026: The list of requirements is complete (`docs/pages/requirements.md`). The owner: "Yes, it is complete".
9. 30 December 2026: These follow after the first version, so that companies can use it sooner: the outside signing service, the company's own sign-in, AI help in hiring, invited helpers, many languages, and the first country pack. A company's own roles and own fields, all figures, and handing in of candidates by agencies and staff are in from the start.
10. 30 December 2026: A home page is part of the first version: the company's logo, picture and words, news, open tasks, a search for people, and icons that open other systems. Our app does not sign people in to those systems, because that is a product of its own.
11. 30 December 2026: The agent manages GitHub from end to end: it opens each pull request, and merges it when the build is completed, tested and green, without asking each time. Going live to real users still waits for the owner's yes. The owner: "I want you to manage end to end github process which is creating pull request and merge when the build is completed and tested and green".
12. 30 December 2026: The owner agrees with the requirements, and the plan is made on paper. Building waits for a word of its own. The owner: "Aligned, make the plan", and then "Don't build now yet".
13. 30 December 2026: The tests run on GitHub's machines, every part on its own and all at the same time, to go faster. In a session only the quick check of the part being changed runs. The repository is public, where these machines are free, up to 20 at once on the free plan. The owner: "I want you to run tests on github to expedite and leverage capabilities since we have unlimited machines as this repo is public".
14. 30 December 2026: The first version is built in six stages, in this order: company and people, home and requests, hiring, joining, changes and leaving, figures and going live. The owner: "Yes, stages are right".
15. 30 December 2026: Stability comes before everything else, and each step is small enough for one worker session. The plan has 90 steps for the first version instead of 48, with ground work that was missing: safe changes to the records, tests in a real browser, backups that are tried, a watch for faults, and a rehearsal. The owner: "Always ensure stability of solution is priority over anything".
16. 30 December 2026: One account can hold several legal companies, and each person belongs to one of them. One person has one job on the screens, and the records can hold more, so that nothing has to be rebuilt later. The owner chose "Yes, each person has a legal employer" and "One job now, built ready for two".
17. 30 December 2026: At first a company comes in only by an invitation from Madav. It is opened for everybody later, on the owner's word. The owner chose "Only invited, open later".
18. 30 December 2026: Stage 1, company and people, is agreed with its details. Building waits for its own word. The owner: "Agreed, on to stage 2".
19. 30 December 2026: Stage 2, home and requests, is agreed with its details. Building waits for its own word. The owner: "Agreed, on to stage 3".
20. 31 December 2026: Stage 3, hiring, is agreed with its details. Building waits for its own word. The owner: "Agreed, on to stage 4".
21. 31 December 2026: Stage 4, joining, is agreed with its details. Building waits for its own word. The owner: "Agreed, on to stage 5".
22. 31 December 2026: Stage 5, changes and leaving, is agreed with its details. Building waits for its own word. The owner: "Agreed, on to stage 6".
23. 31 December 2026: Stage 6, figures and going live, is agreed with its details. Building waits for its own word. The owner: "Agreed, plan complete".
24. 31 December 2026: The building of stage 1 begins, in a new session that coordinates. The other stages are read back to the owner before each begins. The owner: "I want build to start in new session as coordinator".
25. 31 December 2026: The app is laid out in six parts: `apps/web` (the screens), `apps/server` (what runs, and puts the parts together), `packages/rules`, `packages/records` (alone touches the stored information), `packages/shared`, and `packages/ui` (the House theme's objects, with step 1). Each is tested by itself. The owner chose "Six parts".
