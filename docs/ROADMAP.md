# StampCraft roadmap

Four phases. Each phase is tested locally in production mode, committed and pushed to `main`.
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

## Phase 4: Scratch cards, digital menu, Winners and business categories

Source: the "Dual Loyalty Activation, Unified Winners Tab & Business Category Management" requirement.

### What the app has today

- **Stamp card:** yes. Each offer has milestone rewards (for example a reward at 5 stamps and another at 10). A customer asks for a reward on their phone and staff approve it at the counter. The card starts a new cycle after the last reward.
- **Scratch card:** no. It is a new module, not a mode to switch.
- **Digital menu:** no. Also a new module.
- **Business categories:** no.

So this phase builds two new modules and changes how rewards are handed over. It is the largest phase so far.

### C1. Business categories ☑

- Super admin → Categories: create, edit, reorder, turn off. Name (English and Gujarati), slug, optional icon, order, active.
- A category with shops in it can't be deleted. You can turn it off, or move its shops to another category first.
- Starts with six editable categories: Cafe, Restaurant, Salon, Bakery, Retail, Gym.
- Category is required in the create-shop wizard and when editing a shop. Existing shops show "No category" until one is set.
- Category badge and filter on the Shops list, in the CSV, and optionally on the customer page header.

### C2. Winners: one list of every reward won ☑

- New table for each reward won: shop, customer, source (stamp card or scratch card), reward title, a short claim code (with QR), status (ready, redeemed, expired), won time, redeemed time, and who redeemed it.
- **Stamp card:** each milestone reached adds a reward to Winners at once, not only the last stamp. The last milestone also starts the next card cycle, as today.
- **Customer:** a Winners tab with "My rewards" (claim code and QR to show at the counter) and an optional "All winners" list for social proof (first name and shop only, no phone numbers).
- **Owner and staff:** a Winners page with source filters (all, stamp card, scratch card) and status filters (ready, redeemed, expired), search by code or phone, and one "Mark as redeemed" button. The button works once only, so a code can't be used twice. Both screens update live.
- **Expiry:** optional, per shop (for example 30 days). Off by default.
- **Moving over:** rewards customers have already unlocked but not claimed are added to Winners on deploy, so nobody loses a reward. Past handovers are copied in as redeemed.

### C3. Module switches and digital menu ☑

- Separate on/off switches for the stamp card, scratch card and digital menu in the owner's settings. Any mix can be on at the same time.
- Each switch can also be allowed or blocked by the plan, the same way card styles and reward photos work today.
- **Customer page tabs:** only the modules that are on, plus Winners: Menu | Stamp card | Scratch card | Winners.
- **Digital menu:** sections and items (name in English and Gujarati, price, photo cropped like other images, veg / non-veg / egg mark, available or sold out, order). An item that is also a reward shows a "Redeemable" badge. The menu is visible without signing in.

### C4. Scratch cards ☑

- The owner sets the prizes. Each prize has a title, an optional photo, a chance (for example 1 in 10), and an optional stock (for example only 20 free desserts). There is also a chance of "Better luck next time".
- **When a customer gets a card (owner's choice):**
  - one card for each stamp staff approve (a verified visit);
  - bonus cards at chosen stamp counts (for example stamp 3, stamp 5, a full card);
  - a limit per customer (for example 1 card a day or a week).
- A card is never given just for scanning the QR. Only an approved visit counts, so it can't be farmed.
- The prize is decided on the server when the card is given, not on the phone, so it can't be faked or replayed. The scratch animation only reveals it.
- A winning card goes into Winners straight after the reveal. A losing card shows "Better luck next time", is not added to Winners, and is kept in the scratch history for the owner's numbers.
- Owner sees cards given, scratched, won and lost, and prizes left in stock.

### Defaults chosen (change any before building)

- The Winners claim code replaces today's "ask for reward → staff approve" step: the reward is ready with a code as soon as it is won, and staff mark it redeemed. The undo and correction tools keep working.
- Scratch cards come only from approved visits and bonus stamp counts, never from a bare QR scan.
- "All winners" shows first names only and follows the shop's existing social-proof switch.
- Existing shops keep the stamp card on and the new modules off until the owner turns them on, so nothing changes for live customers on deploy.

### Build order

C1 → C2 → C3 → C4. C2 comes before scratch cards because scratch wins need the Winners list. Testing happens once, after all of Phase 4, as before.

**On deploy (Phase 4):** after `prisma db push`, run `npm run migrate:winners` to see the counts, then `npm run migrate:winners -- --apply`. It moves unlocked, unclaimed rewards into Winners, copies past handovers in as redeemed and closes old redeem requests still waiting. Running it again changes nothing.

---

## Later

- WhatsApp "you're 1 stamp away" reminders. These cost money per message and need a message template approved by Meta, so they are a separate decision.
