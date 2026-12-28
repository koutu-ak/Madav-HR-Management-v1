# My proposal for Madav HR

- Kind: Guide

What I advise us to build, what I would change in your document, and in which order.

## The short answer

> Build one record for each person, kept for as long as you know them. Hiring, joining, changes and leaving are then steps on that record, and not separate programs. That is what keeps it simple for a small company.

See it work in the [clickable mock-up](https://claude.ai/artifact/SNff5MFkTAGtKH83TxMgA3), with made-up people. Its first screen explains the idea in four pictures.

Your three modules are right, and so is their order in a person's life. I keep them. My advice changes the order we **build** them in, and adds five things that small companies miss first.

## What I keep from your document

| From you | How I read it |
|---|---|
| Recruitment, joining, employee record | The three main parts of the first version |
| Applied, Resume review, Interview, Offer, Hired or Rejected | Kept as you wrote them |
| Five tabs on the employee record | Kept, with a sixth one: History |
| A field is required, optional or hidden | Kept, and decided by each company for itself |
| Rehire check, country rules, export for payroll | Kept. The rehire check moves from "later" to the first day |
| Menu on the left | Kept, with one screen added: Today, what needs you |
| A switch between HR and candidate | Kept for trying it out. In the real app the sign-in decides what you see |

## What I would change, and why

1. **Build the employee record first.** Hiring and joining both end there. Build it last, and we would have to redo the first two.
2. **One person, never two.** A person who applies twice, or comes back after years, is found and not made again. Added later, this check means repairing real data by hand.
3. **Never overwrite a job or a pay.** Every change gets a date and a reason, and the old one stays. You know this from Workday and SuccessFactors as effective dating. A pay question from last year can then be answered.
4. **Not every paper stops a hire.** Your document waits until all papers are checked. In real life, a tax form often comes in the first week. Each paper is either "needed before day one" or "can follow".
5. **One checklist, used three times.** Joining, a change of job and leaving are all lists of small jobs for several people. We build the list once.

## What small companies will miss

These are not in your document. I advise the first three for the first version.

- **Bringing in the people they already have**, from an Excel file. Without it, a company with 60 people has to type 60 records before the app is of any use.
- **Leaving**: the last day, the reason, what is handed back, and whether the person may come back.
- **A record of who looked and who changed**, for ID numbers and pay above all.
- **Leave requests**. It is what most employees open an HR app for, so I would make it the first thing after this version.
- **Managers who can act by themselves**: approve an offer, give interview feedback, see their own team.

## The order I advise

1. **The people.** The company, its teams and places, the employee record, the import from Excel, the fields each company chooses. To try at the end: your own small company, all in one place.
2. **Hiring.** Jobs, the page where people apply, the stages, interview feedback. To try: apply for a job yourself, and move yourself along.
3. **Joining.** The offer, yes or no, the papers, and the hire, with the rehire check. To try: go from candidate to employee with nothing typed twice.
4. **Changes and leaving.** Promotion, new team, new pay, the last day, and the export for payroll. To try: a whole working life, from the first day to the last.

## What I would leave out of the first version

- **Working out pay and tax.** The rules change by country and by year, and a mistake costs people money. We give the payroll program a clean file instead.
- **Performance reviews.** Useful, but only once the records are right.
- **A computer that turns people down.** AI may later draft a job text or sum up a resume. A person always makes the decision.

## What the law asks

Your document names SSN and PAN, so I looked at the United States and India. I am not a lawyer: have a local expert confirm this before real people use the app.

- **India, personal data.** The new data protection rules were announced in November 2025, and most duties start around May 2027: clear notices, protection and reporting of leaks. An app started now should be ready for that.
- **India, work law.** Four new labour codes replaced 29 older laws on 21 November 2025, and the national rules followed in May 2026. Some states are still behind. The rules for a country must therefore be easy to change.
- **United States, the right to work.** The employer checks the papers for Form I-9 within three business days of the first day, and only after the offer is accepted. It is kept for three years after the hire or one year after leaving, whichever is later. This is one more reason for "can follow".

Sources: [India's data rules](https://www.india-briefing.com/news/dpdp-rules-2025-india-data-protection-law-compliance-40769.html), [India's labour rules](https://knowledge.dlapiper.com/dlapiperknowledge/globalemploymentlatestdevelopments/2026/Key-considerations-of-the-notified-Central-Rules-under-Indias-Labour-Codes), [Form I-9, the employer's part](https://uscis.gov/i-9-central/form-i-9-resources/handbook-for-employers-m-274/40-completing-section-2-employer-review-and-verification), [Form I-9, how long it is kept](https://www.federalregister.gov/documents/2010/07/22/2010-17806/electronic-signature-and-storage-of-form-i-9-employment-eligibility-verification).

## What it is made with

All in TypeScript, as you asked. You do not need to know these names. They are here so that you can show them to somebody.

| Layer | In plain words | What I advise |
|---|---|---|
| The screens | What people see, on a computer and a phone | React, with the Madav House theme |
| The rules | Checks who you are, what you may see and what is missing | A small TypeScript server |
| The records | Where the information is kept | PostgreSQL, a free and proven database, each company walled off from the others |
| Files | Resumes and papers | A locked file store, apart from the records |
