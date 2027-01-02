# Trying the app at Render

- Kind: Guide

How you make the place where you try the app, what it costs, how to go back one version, and how to stop it.

## The short answer

> You open an account at Render, type who may come in, and press one button. After that one link always shows the newest version, for about 13 US dollars a month. Nobody but you can do these clicks, and no password ever goes into a chat.

## Before you begin

- You need about 15 minutes, your GitHub account, and a card for the payment.
- A computer is easier than a phone for this part. Afterwards the phone is enough.
- Think of a name and a password for each person who may come in. A password has at least 12 signs and no comma. Use one that you use nowhere else.
- Render makes its pages anew from time to time. A word can stand a little elsewhere than here. What I could not see myself stands at the end.

## Make the place

1. **Open an account.** Go to `render.com` and sign up. Choose your GitHub account for it. Where Render asks for a plan, take **Hobby**: it costs 0 dollars by itself.
2. **Add your card.** On the first page of your workspace, press **Billing** at the left. There you add the payment method.
3. **Begin the Blueprint.** That is Render's word for a list that says what it has to set up: here the program and its records. The list is written already, and you only show Render where it is. Press **New**, then **Blueprint**. Render asks to be let into GitHub: allow it for the one repository `Madav-HR-Management-v1`. Then press **Connect** beside that repository.
4. **Fill in the form.** Blueprint name: `madav-hr-trial`. Branch: `main`. Blueprint Path: `apps/server/render.yaml`. The last one matters: without it Render finds nothing.
5. **Say who may come in.** Render asks for the value of `TRIAL_PEOPLE`. Type a name, a colon and a password. For more people, put a comma between them, like this: `anna: a-long-password-1, ben: another-long-one-2`.
6. **Press Deploy Blueprint.** Before you press, look at the list: it has to name one web service and one database, and nothing else. Then wait about ten minutes.

## Open it

1. **Find the link.** Open `madav-hr-trial` in Render. The link stands at the top and ends with `.onrender.com`.
2. **Open it on your phone.** It asks for a name and a password. Type the ones you chose.
3. **Look around.** On every screen a quiet line says that this is a trial with made-up people. Press the link in that line to see who is there, and to move the day forward.
4. **Sign in as somebody made up.** Choose one of them, press the button for a code, and open the trial emails: the code stands there. Type it, and you are in.
5. **Send me the link.** Only the link, never the name or the password. From then on I check after every change whether the new version has arrived there.

Somebody else who finds the link is asked for a name and a password, and sees nothing more. When somebody tries many wrong passwords, every new phone or computer has to wait. One that was let in before goes on as always, for 30 days.

## What it costs

| What | US dollars a month |
|---|---|
| The program, always on | 7.00 |
| The records (PostgreSQL) | 6.00 |
| Room for the records, 1 GB | 0.30 |
| **Together** | **13.30** |

These are the prices on Render's pages on 2 January 2027, and tax can come on top. Render counts by the second, so half a month costs half.
More than 5 GB of traffic or 500 minutes of building in one month cost extra. We are far below both: one new version takes a few minutes of building.
Nothing grows by itself, and I add nothing that costs more without your yes.

## After every change

You do nothing. When a change is merged and its checks are green, Render builds the new version and puts it behind the same link. The old one answers until the new one is ready.
If a new version does not start, or cannot change the records as it needs to, the old one simply stays, and I am told within 15 minutes.

## Go back one version

1. **Open the program.** In Render, press `madav-hr-trial`.
2. **Find the version before.** Press **Events**, or **Deploys** if you see that word. Each version has its line.
3. **Press Rollback.** It stands beside the last version that worked. After a minute the older one is there again, behind the same link.
4. **Tell me.** From then on Render takes no new versions. That is meant so, or the faulty one would come back.
5. **Switch new versions on again.** When I say that it is mended: **Settings**, then **Auto-Deploy**, then **After CI Checks Pass**.

Going back changes the program alone. What was written into the records stays, and that does no harm: every version works with records that a newer one has changed. Render keeps the last five versions for this.

## Change who may come in

Open `madav-hr-trial` in Render, then **Environment**. Change the line of `TRIAL_PEOPLE` and save. Render starts the app anew, and the old password opens nothing any more.

## Stop it and pay nothing more

1. **Take the Blueprint away first.** Open **Blueprints**, then `madav-hr-trial`, then its **Settings**, and disconnect it. Otherwise Render makes again what you delete.
2. **Delete the program.** Open the web service `madav-hr-trial`, then **Settings**. The press for deleting stands at the very bottom.
3. **Delete the records.** Open the database `madav-hr-trial-records`. At the bottom of its **Info** page press **Delete Database**.
4. **Look at Billing.** Nothing is listed there any more that costs money by the month. What you used until now is still billed once.

Nothing is lost that matters: everybody in it is made up, and the whole app is kept on GitHub. Only to suspend it is not enough, because the records can go on costing.

## When something is not right

| What you see | What it means | What to do |
|---|---|---|
| The name and the password are not taken | A typing mistake, or the line in `TRIAL_PEOPLE` is another one | Look at it under **Environment** |
| "There were too many tries" | Somebody tries many wrong passwords. A phone or computer that is new here has to wait for as long as that goes on, and not only a minute. One that was let in before is not held up, for 30 days | Use one that was let in before, or wait and try again later. If it goes on, send me a picture |
| "We cannot reach your information" | The records are away for a moment | Wait. The page comes back by itself |
| In Render the first version says "failed" | Most often the form of `TRIAL_PEOPLE`: a password is too short, or a comma stands in it | Mend it under **Environment**, and save. If that line is right, the cause is another one: send me a picture of the log that Render shows, without the names and passwords |
| Anything else | | Send me a picture of the screen, without the names and passwords |

## What I could not see myself

I have no account at Render and may not open its pages from here. I read what a search shows of its guides. So these words are not sure:

- How signing up looks, and whether it asks for the card at once.
- Where the field for `TRIAL_PEOPLE` stands, and whether the last button says **Deploy Blueprint** or **Approve**.
- Whether the versions stand under **Events** or **Deploys**: Render's own pages say both.
- Whether Render lets our program set up its own way into the records, and runs our orders as they are written. If not, the first version fails. That is no mistake of yours: send me the picture, and I mend it.
- The words for disconnecting the Blueprint and for deleting the program.

When something looks different, stop there and send me a picture of it.
