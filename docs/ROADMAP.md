# StampCraft roadmap

Three phases. Each phase is tested locally in production mode, committed and pushed to `main`.
A phase goes live on stamp.postnew.in only when the owner of StampCraft orders the deploy.

Status key: ☐ to do · ◐ in progress · ☑ done

---

## Phase 1: Customer sign-up and stamp card

Goal: more customers join in fewer taps, and more of them finish their cards.

### A1. Mobile number first, name only for new customers ☑

- Flow: number → WhatsApp code → name screen (only if the number is new to this shop) → card.
- Returning customers never type their name again and land on "Hi Priya".
- Server:
  - "Send code" needs only the number.
  - "Check code" signs the customer in and reports whether a name is still needed.
  - A new "save name" step works only for a signed-in customer, so the app never reveals whether a number is registered before the person proves they own it.
- The landing page's browser-only demo follows the same flow.

### A2. Reward images ☑

- Each reward gets an optional square image, set in the Offers editor.
- The image shows:
  - in the reward's row on the card
  - in the stamp slot where that reward unlocks
  - large on the "reward ready" screen

### A3. Cropping on every upload ☑

- One shared crop step before every upload: drag and zoom (pinch on phones) inside a frame locked to the right shape.

  | Upload | Shape | Saved size |
  | --- | --- | --- |
  | Shop logo | 1:1 | 512 × 512 |
  | Offer banner | 16:9 | 1600 × 900 |
  | Reward image | 1:1 | 800 × 800 |

- The browser sends the original photo plus the crop area. The server does the cutting and always saves the exact size for that shape. This keeps quality high and works for phone photo formats that browsers cannot edit.

### A4. A stamp card that pulls customers to finish ☑

- **Finish-line headline:** "Only 2 more visits to your free keychain", with the next reward's picture and a progress bar.
- **Reward pictures in the slots:** the slot where a reward unlocks shows that reward's image.
- **Welcome stamp (optional, per offer, default off):** new customers start with a head start. Cards that start partly filled get finished more often.
- **Celebrations:**
  - each stamp gets a stamp-press animation and a short phone buzz
  - an unlocked reward gets confetti and a big reward card
- **Social proof (shop switch, default on):** "46 customers got this reward this month", real numbers only.
- **Home-screen prompt:** after the first stamp, suggest adding the card to the phone's home screen.
- **No fake urgency:** no countdowns or "only 3 left" messages.
- Everything must look right in all six card styles (Classic, Midnight, Paper, Arcade, Riso, Grove) and in English and Gujarati.

---

## Phase 2: Super admin business core

Goal: know who pays, who is due and how each shop is doing.

### B1. Plans and payments ☑

- **Plans:** name, monthly and yearly price, and what each includes:
  - card styles
  - WhatsApp alerts per month
  - number of staff and offers
  - reward images and welcome stamps
- **Shop subscription:** each shop has a plan, a trial end date and a "paid until" date.
  - Changing the plan updates the shop's features automatically; per-shop exceptions stay possible.
- **Payments:** record amount, method (UPI, cash or bank), date, period covered and a note.
  - Recording a payment extends "paid until".
  - Each payment gets a printable receipt.
  - No payment gateway at first.
- **Renewals:**
  - "Renewal due" banner on the owner's dashboard before the date.
  - Grace period after the date.
  - Customers' cards keep working whatever the payment state.

### B2. Overview home page ☑

- **Headline figures:**
  - shops: active, paying and on trial
  - monthly revenue
  - renewals in the next 7 days, overdue shops, trials ending soon
  - stamps this week across all shops
  - WhatsApp messages and their cost this month
- **"Needs attention" list:**
  - no stamps for 14 days
  - setup not finished
  - payment overdue
  - WhatsApp limit nearly used

### B3. Shop detail page ☑

- Plan and payment history, usage trend, setup checklist, owner and staff.
- Private notes with follow-up dates.
- Quick actions: open the customer page, reset the owner's password, pause the shop.

### Decisions still open

Built with defaults you can change in the app, nothing is made up:

- **Plans:** none exist yet. Create them in Super admin → Plans with your own names, prices and features.
- **Grace period:** 7 days, with a renewal reminder 7 days before the paid date (Settings and notices).
- **After the grace period:** owners can't change offers, card style, profile, uploads or staff until they renew. The counter, undo and customers' cards keep working. This lock can be turned off.
- **Existing shops:** a shop with no trial or paid-until date gets no reminders and is never locked, so live shops are unaffected until you set a plan for them.
- **WhatsApp prices:** ₹0 until you enter Meta's per-message prices in Settings.

---

## Phase 3: Growth and housekeeping

### B4. Onboarding ☑

- **Create-shop wizard:** shop and owner → plan or trial → share the owner's login.
- **Setup checklist on each shop:**
  - logo
  - offer
  - reward images
  - standee printed
  - first stamp
  - first reward

### B5. Leads ☑

- Short enquiry form on the landing page (name, shop, city, phone) that saves the lead and still opens WhatsApp.
- Track each lead: new → contacted → demo → won or lost, with a follow-up date.

### B6. Shop health and WhatsApp cost ☑

- **Shop health:** last activity, stamp trend and an "at risk" flag for each shop.
- **WhatsApp cost:** cost per message setting, with each shop's monthly WhatsApp cost shown.

### B7. Housekeeping ☑

- **Action log:** a record of every super admin action (plan changes, payments, password resets).
- **Announcements:** short notices that appear on owners' dashboards.
- **Layout:** the same sidebar and bottom-bar design as the owner dashboard.
- **Tables:** search, filters and CSV export.

---

## Later

- WhatsApp "you're 1 stamp away" reminders. These cost money per message and need a message template approved by Meta, so they are a separate decision.
