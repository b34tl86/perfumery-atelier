# Invited users, two-step sign-in and a new sign-in screen

## Why

The app has one account today. The owner wants other people on the bench, only by the owner's invitation, with a second check at sign-in and a sign-in screen that matches the rest of the app.

## What it does

**Superadmin.** The existing owner account is the superadmin. There is always exactly one.

**Invitation.** Settings gets a **Users** tab that only the superadmin sees. They type an email and get a link to copy and send themselves. The link works once, for that email only, for 72 hours, and is shown once. It can be cancelled before it is used. A new link for the same email cancels the older one. There is no open sign-up.

**Joining.** The link opens a page with the email filled in and fixed. The person enters a name and a password (12 to 128 characters), then sets up two-step sign-in if it is required for them.

**Two-step sign-in, decided by the superadmin.** After the password, a 6-digit code from an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password and similar). For each user the superadmin sets it to **Required** or **Optional**, when inviting or later. An invitation starts at Required.
- **Required:** the person cannot use the app until it is set up. Switching somebody to Required ends their open sessions unless they already have it.
- **Optional:** the password is enough, and the person may turn two-step on or off themselves in My account. Whoever has it on is always asked for the code.
- **The superadmin's own account always needs it,** because it controls all the others.

At setup each person gets 10 recovery codes, each usable once instead of a code. A device then stays signed in for 30 days, as now.

**One bench, with permissions per user.** Everybody works on the same materials, formulas and stock; nobody gets a separate copy. For each user the superadmin sets every module to **No access**, **View**, **Edit** or **Full**.

| Module | Covers |
|---|---|
| Materials | Materials, dilutions, photos, stock |
| Shopping | Order list, receiving stock |
| Inspired Oils | Oils and their bottling |
| Formulas | Formulas, their comparison and assistant |
| Accords | Accords and their comparison |
| Evaluations | Evaluations of formulas and accords |
| Production | Weighing, batches, lots |
| Labels | Label designs and printing |
| Feeds | News feeds |
| Settings | The shared settings: suppliers, lists, lookup order, costing, currencies |

- **No access:** the module is gone from the menu, search and the Bench page, and its address opens a "You do not have access" page.
- **View:** everything can be read, printed and exported; nothing can be added, changed or deleted.
- **Edit:** View, and adding and changing. Nothing can be deleted.
- **Full:** Edit, and deleting and putting back. Still without the superadmin-only things below.
- Permissions are chosen when inviting, and can be changed at any time from Users. A change counts from the person's next click. An invitation starts with **View** everywhere except Settings, which starts at **No access**.
- **Bench** is open to everybody and shows only the parts the person may see. **Import** follows the module being imported into. **Deleted** lists only what the person may see, and putting back needs **Full**. Turning a formula into an accord, or back, takes it out of one module and adds it to the other, so it needs **Full** on the first and **Edit** on the second.
- **My account** (password, new phone, privacy mode, sign out) is open to everybody.

**What one module shows of another.** Some modules cannot work without another's information, so access to them includes seeing it there:

| Can open | Also sees, inside that module |
|---|---|
| Formulas | the materials and accords in formulas, with their costs |
| Accords, Shopping, Inspired Oils | materials, with their costs |
| Evaluations | the names of formulas and accords |
| Production | formulas, accords, materials and oils, with quantities and costs |
| Settings | the names of materials and accords |

So somebody with **Production** can read the recipes they make. Somebody with **Shopping** alone cannot: formulas are not even sent to their browser.

**Superadmin only,** whatever the permissions say: inviting and managing users, AI keys and the AI model, making or restoring backups, and erasing materials for good.

**When something is lost**

| Lost | Who fixes it | How |
|---|---|---|
| A user's password | Superadmin | Creates a one-time reset link, 72 hours |
| A user's phone | The user, or superadmin | A recovery code, or "Reset two-step" in Users |
| Superadmin's password | Superadmin | `/reset` with the setup code, as now |
| Superadmin's phone and codes | Superadmin | `/reset` with the setup code and "I also lost my authenticator" ticked |

**Managing accounts.** In Users the superadmin can, for everybody else: change the name and email, change permissions, require two-step or not, reset two-step, create a password reset link, sign the person out everywhere, switch the account off and on, and delete it.
- **Switch off** ends access and every session at once, and can be undone.
- **Delete** removes the account for good, after a confirmation. Formulas, batches and everything else the person worked on stay. The same email can be invited again.
- Nobody can read a password, the superadmin included: only a scrambled form is stored. The reset link is how a forgotten one is replaced.

## The sign-in screen

One centred window in the app's own card style, over the dry-down curves drawn large and faint. The same frame serves sign-in, code, setup, invitation and reset.

```
        ~ faint dry-down curves across the page ~

              +------------------------------+
              |  Atelier                     |
              |  Sign in                     |
              |  1 Password  ---  2 Code     |
              |                              |
              |  Email                       |
              |  [                        ]  |
              |  Password              Show  |
              |  [                        ]  |
              |  [        Continue        ]  |
              |  Forgot your password?       |
              +------------------------------+
```

On a phone the window fills the width with 16px margins. Boxes and buttons are at least 44px high.

## Approaches considered

- **Chosen: extend the app's own sign-in.** It already has hashed passwords, signed sessions and pauses after wrong guesses. Codes need only Node's built-in crypto, and the QR library is already installed.
- **Move to Better Auth or Neon Auth.** Both are installed but unused. This would replace working sign-in and move the live account, for features not asked for.
- **Permissions as fixed roles** (such as "Lab" or "Buyer"). Fewer clicks, but it would not allow choosing modules for each person, which is what was asked for.
- **A separate tick for view, add, edit, delete, print and export.** 60 boxes per person: slower to set and easier to get wrong. The owner chose four levels instead.
- **Codes by email.** Needs an email service and its keys, and is weaker: whoever has the mailbox can reset the password and read the code.

## Not included

Sending email, hiding costs from somebody who may see a module, permissions on a single formula or material, ready-made roles, a log of who changed what, passkeys, "remember this device" beyond the 30-day session.

## Limits to know

- Everybody, the superadmin included, is signed out once when this goes live, and the superadmin sets up two-step at the next sign-in.
- Authenticator secrets are encrypted with a key made from `AUTH_SECRET`. After a change of `AUTH_SECRET` no authenticator or recovery code works: the superadmin uses `/reset` with "I also lost my authenticator" ticked, then Reset two-step for each user who has it.
- The setup code can reset the superadmin's password and two-step, so it must be kept as safely as a password.
