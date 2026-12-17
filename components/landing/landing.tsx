"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  KeyRound,
  Check,
  ChevronDown,
  Clock,
  Gift,
  Globe2,
  IceCreamCone,
  MessageCircle,
  Phone,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Store,
  Undo2,
  Users,
} from "lucide-react";
import { CONTACT, contactWhatsApp } from "@/lib/contact";
import { demoOffer } from "@/lib/demo";
import { LangToggle, useI18n } from "../i18n-provider";
import { StampCard } from "../stamp-card";
import { cx } from "../ui";

const waLink = contactWhatsApp;

// ─── Copy ──────────────────────────────────────────────────────────────────

const COPY = {
  en: {
    nav: { how: "How it works", demo: "Demo", features: "Features", faq: "FAQ", signIn: "Shop sign in" },
    hero: {
      kicker: "Loyalty cards for local shops",
      title1: "Paper stamp cards get lost.",
      title2: "StampCraft cards don't.",
      body: "Customers scan your counter QR and collect a stamp on every visit, right on their phone. No app to install. They show a 4-digit PIN, you type it in, and the stamp lands. You see who your regulars are.",
      demo: "Try the live demo",
      talk: "WhatsApp us",
      note: "Works on any phone with a browser · English and ગુજરાતી",
      bubbleNew: "PIN 4821",
      bubbleDone: "Stamped ✓",
    },
    problem: {
      title: "Why shops switch from paper",
      items: [
        ["Cards get lost or forgotten", "Customers leave paper cards at home, in the wash, or lose them. Every lost card is a lost return visit."],
        ["Anyone can fake a stamp", "A pen or a borrowed rubber stamp is enough. You never know which cards are real."],
        ["You don't know your regulars", "Paper tells you nothing about who comes back, how often, or who stopped coming."],
      ],
    },
    how: {
      title: "How it works",
      sub: "Four digits. Ten seconds at the counter.",
      steps: [
        ["Scan the counter QR", "A printed standee with your shop's QR. Customers scan it with the phone camera. The first time, they confirm their number on WhatsApp."],
        ["Show the 4-digit PIN", "Their card shows a PIN that changes every five minutes, so nobody can reuse an old one."],
        ["You type it and give the stamp", "Enter the PIN on the counter keypad, add the bill amount if you like, and tap Give stamp. It lands on their card with a little ink-press animation, and rewards unlock on their own."],
      ],
    },
    demo: {
      kicker: "Try it now",
      title: "Be the customer and the shop, at the same time",
      body: "Open the demo for Scoopy Point Ice Cream: the phone shows a PIN, type it on the counter keypad, watch the stamp land. Runs only in your browser. No sign-in, no OTP, nothing is saved anywhere else.",
      open: "Open the demo full screen",
      phone: "Try as customer",
      counter: "Try as shop counter",
    },
    owners: {
      title: "Everything the shop needs",
      items: [
        [KeyRound, "PIN counter keypad", "Type the customer's PIN, pick the offer, add the bill amount and give the stamp. Every counter screen updates live."],
        [Undo2, "Undo a wrong tap", "Tapped the wrong button? Undo within a minute. Owners can reverse a mistake later the same day."],
        [Users, "Know your customers", "Visits, last visit and cards completed for every customer. Export the list any time."],
        [QrCode, "QR standee designer", "Print a ready-made counter standee with your shop's colours and QR code."],
        [MessageCircle, "WhatsApp reward alerts", "Customers get a WhatsApp message when a reward unlocks, so they come back to claim it."],
        [ShieldCheck, "Staff logins", "Give staff their own login for the counter only. No access to settings or customer exports."],
      ],
    },
    customers: {
      title: "Customers love it because it's simple",
      items: [
        [Smartphone, "No app to install", "It opens in the phone's browser. They can add it to the home screen in one tap."],
        [Globe2, "Gujarati or English", "Every screen in both languages, switch any time."],
        [Gift, "Rewards they can see", "The card fills up live. They always know how close the next reward is."],
      ],
    },
    made: { title: "Made for the shop around the corner", shops: ["Ice cream parlours", "Tea & coffee", "Mobile shops", "Salons", "Sweet shops", "Bakeries", "Pharmacies", "Kirana stores"] },
    pricing: {
      title: "Simple plans for every shop",
      body: "Pricing depends on how many counters and shops you run. Tell us about your shop and we'll suggest the right plan.",
      cta: "Contact for pricing",
      points: ["Setup and QR standee help", "Your shop's colours and offers", "Gujarati and English", "Support on WhatsApp"],
    },
    faq: {
      title: "Questions shop owners ask",
      items: [
        ["Do customers need to download an app?", "No. They scan the QR and it opens in the phone's browser. Nothing to install."],
        ["How long does setup take?", "Usually the same day: we create your shop, set your offer and rewards, and you print the QR standee."],
        ["What if a customer has no smartphone?", "The counter can look up their number and add a stamp directly. Counter entry is built in."],
        ["Can someone fake stamps?", "No. Every stamp needs the customer's current PIN typed at your counter. The PIN changes every five minutes, and each customer verifies their number once on WhatsApp."],
        ["Is my customer data safe?", "Each shop sees only its own customers. Data is kept on our servers in India-friendly hosting and never sold."],
        ["How much does it cost?", "It depends on your shop. Contact us for pricing."],
      ],
    },
    contact: {
      title: "Let's set up your shop",
      body: "Call or WhatsApp {name}. Or fill this in and it opens WhatsApp with your message ready to send.",
      call: "Call {phone}",
      wa: "WhatsApp {name}",
      name: "Your name",
      shop: "Shop name",
      city: "City",
      phone: "Mobile number",
      send: "Send on WhatsApp",
      message: "Hello {contact}, I'm interested in StampCraft for my shop.",
      details: "Name: {name}\nShop: {shop}\nCity: {city}",
    },
    footer: { rights: "StampCraft · Loyalty cards for local shops", demo: "Live demo", signIn: "Shop sign in" },
  },
  gu: {
    nav: { how: "કેવી રીતે ચાલે છે", demo: "ડેમો", features: "સુવિધાઓ", faq: "પ્રશ્નો", signIn: "દુકાન સાઇન ઇન" },
    hero: {
      kicker: "સ્થાનિક દુકાનો માટે લોયલ્ટી કાર્ડ",
      title1: "કાગળનાં સ્ટેમ્પ કાર્ડ ખોવાઈ જાય છે.",
      title2: "StampCraft કાર્ડ નહીં.",
      body: "ગ્રાહકો તમારા કાઉન્ટરનો QR સ્કેન કરે અને દરેક મુલાકાતે પોતાના ફોનમાં જ સ્ટેમ્પ મેળવે. કોઈ એપ ઇન્સ્ટોલ કરવાની જરૂર નથી. તેઓ 4 અંકનો PIN બતાવે, તમે તે ટાઇપ કરો અને સ્ટેમ્પ લાગી જાય. જુઓ કે તમારા નિયમિત ગ્રાહકો કોણ છે.",
      demo: "લાઇવ ડેમો અજમાવો",
      talk: "WhatsApp કરો",
      note: "બ્રાઉઝરવાળા કોઈ પણ ફોનમાં ચાલે · English અને ગુજરાતી",
      bubbleNew: "PIN 4821",
      bubbleDone: "સ્ટેમ્પ લાગ્યો ✓",
    },
    problem: {
      title: "દુકાનો કાગળ છોડીને કેમ બદલે છે",
      items: [
        ["કાર્ડ ખોવાય કે ભૂલાય છે", "ગ્રાહકો કાગળનું કાર્ડ ઘરે ભૂલી જાય, ધોવાઈ જાય કે ખોવાઈ જાય. દરેક ખોવાયેલું કાર્ડ એટલે ગુમાવેલી મુલાકાત."],
        ["કોઈ પણ નકલી સ્ટેમ્પ મારી શકે", "એક પેન કે ઉછીનો રબર સ્ટેમ્પ પૂરતો છે. કયું કાર્ડ સાચું છે તે તમને ખબર પડતી નથી."],
        ["નિયમિત ગ્રાહકોની ખબર નથી", "કાગળ પરથી ખબર નથી પડતી કે કોણ પાછું આવે છે, કેટલી વાર, કે કોણે આવવાનું બંધ કર્યું."],
      ],
    },
    how: {
      title: "કેવી રીતે ચાલે છે",
      sub: "ચાર અંક. કાઉન્ટર પર દસ સેકન્ડ.",
      steps: [
        ["કાઉન્ટરનો QR સ્કેન કરો", "તમારી દુકાનના QR વાળું છાપેલું સ્ટેન્ડી. ગ્રાહકો ફોનના કેમેરાથી સ્કેન કરે. પહેલી વાર WhatsApp પર નંબર ચકાસે."],
        ["4 અંકનો PIN બતાવો", "તેમના કાર્ડ પર PIN દેખાય છે, જે દર પાંચ મિનિટે બદલાય છે, એટલે જૂનો PIN ફરી કામ ન આવે."],
        ["તમે PIN ટાઇપ કરી સ્ટેમ્પ આપો", "કાઉન્ટરના કીપેડ પર PIN નાખો, જોઈએ તો બિલની રકમ ઉમેરો અને “સ્ટેમ્પ આપો” દબાવો. તેમના કાર્ડ પર સ્ટેમ્પ લાગે છે અને ઇનામ આપોઆપ ખુલે છે."],
      ],
    },
    demo: {
      kicker: "હમણાં અજમાવો",
      title: "એક સાથે ગ્રાહક અને દુકાન બંને બનો",
      body: "Scoopy Point Ice Cream નો સાચો અનુભવ: ફોન પર PIN દેખાય, કાઉન્ટરના કીપેડ પર ટાઇપ કરો, સ્ટેમ્પ લાગતો જુઓ. ફક્ત તમારા બ્રાઉઝરમાં ચાલે છે. સાઇન ઇન નહીં, OTP નહીં, બીજે ક્યાંય કંઈ સચવાતું નથી.",
      open: "ડેમો પૂરી સ્ક્રીનમાં ખોલો",
      phone: "ગ્રાહક તરીકે અજમાવો",
      counter: "દુકાનના કાઉન્ટર તરીકે અજમાવો",
    },
    owners: {
      title: "દુકાનને જોઈતું બધું જ",
      items: [
        [KeyRound, "PIN કાઉન્ટર કીપેડ", "ગ્રાહકનો PIN ટાઇપ કરો, ઑફર પસંદ કરો, બિલની રકમ ઉમેરો અને સ્ટેમ્પ આપો. દરેક કાઉન્ટર સ્ક્રીન લાઇવ અપડેટ થાય છે."],
        [Undo2, "ભૂલથી દબાયું? પાછું લો", "ખોટું બટન દબાયું? એક મિનિટમાં પાછું લો. માલિક એ જ દિવસે પછી પણ ભૂલ સુધારી શકે."],
        [Users, "તમારા ગ્રાહકોને ઓળખો", "દરેક ગ્રાહકની મુલાકાતો, છેલ્લી મુલાકાત અને પૂરાં કાર્ડ. ગમે ત્યારે યાદી ડાઉનલોડ કરો."],
        [QrCode, "QR સ્ટેન્ડી ડિઝાઇનર", "તમારી દુકાનના રંગ અને QR સાથે તૈયાર કાઉન્ટર સ્ટેન્ડી છાપો."],
        [MessageCircle, "WhatsApp ઇનામ એલર્ટ", "ઇનામ ખુલે ત્યારે ગ્રાહકને WhatsApp મેસેજ મળે, એટલે તે લેવા પાછા આવે."],
        [ShieldCheck, "સ્ટાફ લોગિન", "સ્ટાફને ફક્ત કાઉન્ટર માટે અલગ લોગિન આપો. સેટિંગ્સ કે ગ્રાહક યાદીની ઍક્સેસ નહીં."],
      ],
    },
    customers: {
      title: "સરળ છે એટલે ગ્રાહકોને ગમે છે",
      items: [
        [Smartphone, "કોઈ એપ નહીં", "ફોનના બ્રાઉઝરમાં ખુલે છે. એક ટેપમાં હોમ સ્ક્રીન પર ઉમેરી શકાય."],
        [Globe2, "ગુજરાતી કે English", "દરેક સ્ક્રીન બંને ભાષામાં, ગમે ત્યારે બદલો."],
        [Gift, "દેખાતાં ઇનામ", "કાર્ડ લાઇવ ભરાય છે. આગલું ઇનામ કેટલું નજીક છે તે હંમેશા દેખાય."],
      ],
    },
    made: { title: "ગલીની દુકાન માટે બનાવેલું", shops: ["આઈસ્ક્રીમ પાર્લર", "ચા અને કૉફી", "મોબાઇલ શોપ", "સલૂન", "મીઠાઈની દુકાન", "બેકરી", "મેડિકલ સ્ટોર", "કરિયાણું"] },
    pricing: {
      title: "દરેક દુકાન માટે સરળ પ્લાન",
      body: "કિંમત તમારાં કાઉન્ટર અને દુકાનોની સંખ્યા પર આધાર રાખે છે. તમારી દુકાન વિશે કહો, અમે યોગ્ય પ્લાન સૂચવીશું.",
      cta: "કિંમત માટે સંપર્ક કરો",
      points: ["સેટઅપ અને QR સ્ટેન્ડીમાં મદદ", "તમારી દુકાનના રંગ અને ઑફર", "ગુજરાતી અને English", "WhatsApp પર સપોર્ટ"],
    },
    faq: {
      title: "દુકાનદારો પૂછે છે",
      items: [
        ["ગ્રાહકોએ એપ ડાઉનલોડ કરવી પડે?", "ના. QR સ્કેન કરતાં જ ફોનના બ્રાઉઝરમાં ખુલે છે. કંઈ ઇન્સ્ટોલ કરવાનું નથી."],
        ["સેટઅપમાં કેટલો સમય લાગે?", "સામાન્ય રીતે એ જ દિવસે: અમે તમારી દુકાન બનાવીએ, ઑફર અને ઇનામ ગોઠવીએ, અને તમે QR સ્ટેન્ડી છાપો."],
        ["ગ્રાહક પાસે સ્માર્ટફોન ન હોય તો?", "કાઉન્ટર પરથી તેમનો નંબર શોધીને સીધો સ્ટેમ્પ આપી શકાય. કાઉન્ટર એન્ટ્રી સાથે જ છે."],
        ["કોઈ નકલી સ્ટેમ્પ લઈ શકે?", "ના. દરેક સ્ટેમ્પ માટે ગ્રાહકનો હાલનો PIN તમારા કાઉન્ટર પર ટાઇપ કરવો પડે. PIN દર પાંચ મિનિટે બદલાય છે, અને દરેક ગ્રાહક WhatsApp પર એક વાર નંબર ચકાસે છે."],
        ["મારા ગ્રાહકોનો ડેટા સુરક્ષિત છે?", "દરેક દુકાન ફક્ત પોતાના ગ્રાહકો જુએ છે. ડેટા ક્યારેય વેચાતો નથી."],
        ["કિંમત કેટલી છે?", "તમારી દુકાન પર આધાર રાખે છે. કિંમત માટે સંપર્ક કરો."],
      ],
    },
    contact: {
      title: "ચાલો તમારી દુકાન શરૂ કરીએ",
      body: "{name} ને કૉલ કે WhatsApp કરો. અથવા આ ભરો, તમારો મેસેજ તૈયાર સાથે WhatsApp ખુલશે.",
      call: "કૉલ કરો {phone}",
      wa: "{name} ને WhatsApp કરો",
      name: "તમારું નામ",
      shop: "દુકાનનું નામ",
      city: "શહેર",
      phone: "મોબાઇલ નંબર",
      send: "WhatsApp પર મોકલો",
      message: "નમસ્તે {contact}, મને મારી દુકાન માટે StampCraft માં રસ છે.",
      details: "નામ: {name}\nદુકાન: {shop}\nશહેર: {city}",
    },
    footer: { rights: "StampCraft · સ્થાનિક દુકાનો માટે લોયલ્ટી કાર્ડ", demo: "લાઇવ ડેમો", signIn: "દુકાન સાઇન ઇન" },
  },
} as const;

const fill = (s: string, vars: Record<string, string>) => Object.entries(vars).reduce((acc, [k, v]) => acc.replaceAll(`{${k}}`, v), s);

// ─── Pieces ───────────────────────────────────────────────────────────────

/** A loyalty card at the top of the page that collects a stamp for each section you scroll past. */
function ScrollStamps() {
  const [filled, setFilled] = useState(0);
  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setFilled(max > 0 ? Math.round((window.scrollY / max) * 6) : 0);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <div className="flex items-center gap-1" aria-hidden>
      {Array.from({ length: 6 }, (_, i) => (
        <span
          key={i}
          className={cx(
            "inline-flex size-5 items-center justify-center rounded-full border transition-all duration-300",
            i < filled ? "scale-100 border-accent bg-accent text-white" : "border-line-strong bg-card text-transparent",
          )}
          style={{ transform: i < filled ? `rotate(${(i % 2 ? 1 : -1) * 10}deg)` : undefined }}
        >
          <IceCreamCone className="size-3" />
        </span>
      ))}
    </div>
  );
}

/** Hero visual: a stamp card that keeps filling, with counter notifications floating by. */
function HeroCard() {
  const { lang } = useI18n();
  const c = COPY[lang].hero;
  const offer = demoOffer(lang);
  const [stamps, setStamps] = useState(2);
  useEffect(() => {
    const id = setInterval(() => setStamps((n) => (n >= 6 ? 1 : n + 1)), 1800);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="relative mx-auto w-full max-w-[380px]">
      <div className="absolute -inset-6 -z-10 rounded-[40px] bg-[radial-gradient(circle_at_30%_20%,rgba(217,70,122,0.18),transparent_60%),radial-gradient(circle_at_80%_80%,rgba(30,111,80,0.14),transparent_55%)]" />
      <div className="rotate-[-2deg] transition-transform duration-500 hover:rotate-0">
        <StampCard
          offer={offer}
          card={{ offerId: offer.id, currentStamps: stamps, completedCycles: 0, redeemedRewardIds: [] }}
          pressedIndex={stamps}
          compact
        />
      </div>
      <div className="float-a absolute -left-6 -top-10 hidden items-center gap-2 rounded-2xl border border-line bg-card px-3 py-2 text-sm shadow-lg sm:flex">
        <KeyRound className="size-4 text-accent" aria-hidden />
        <span>
          <span className="font-medium">{c.bubbleNew}</span>
          <span className="block text-xs text-stone">Priya · 3/6</span>
        </span>
      </div>
      <div className="float-b absolute -right-4 bottom-24 hidden items-center gap-2 rounded-2xl bg-approve px-3 py-2 text-sm font-medium text-white shadow-lg sm:flex">
        <Check className="size-4" aria-hidden />
        {c.bubbleDone}
      </div>
    </div>
  );
}

function Section({ id, children, className }: { id?: string; children: React.ReactNode; className?: string }) {
  return (
    <section id={id} className={cx("scroll-mt-20 px-5 py-16 sm:px-8 sm:py-24", className)}>
      <div className="mx-auto max-w-6xl">{children}</div>
    </section>
  );
}

/** Fades sections in as they scroll into view. */
function useReveal() {
  useEffect(() => {
    const els = document.querySelectorAll<HTMLElement>("[data-reveal]");
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("revealed");
            io.unobserve(e.target);
          }
        }),
      { threshold: 0.15 },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
}

// ─── Page ─────────────────────────────────────────────────────────────────

export function Landing() {
  const { lang } = useI18n();
  const c = COPY[lang];
  const gu = lang === "gu" ? "font-gu" : "";
  useReveal();
  const [form, setForm] = useState({ name: "", shop: "", city: "", phone: "", website: "" });

  const hello = fill(c.contact.message, { contact: CONTACT.name });
  const formMessage = [hello, fill(c.contact.details, { name: form.name || "-", shop: form.shop || "-", city: form.city || "-" })].join("\n\n");

  return (
    <div className={cx("overflow-x-clip", gu)} style={{ ["--accent" as string]: "#d9467a" }}>
      {/* Nav */}
      <header className="sticky top-0 z-40 border-b border-line/70 bg-paper/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:gap-4 sm:px-8">
          <Link href="/" className="flex items-center gap-2 text-[17px] font-semibold tracking-tight">
            <span className="inline-flex size-8 items-center justify-center rounded-xl bg-ink text-white">
              <Sparkles className="size-4" aria-hidden />
            </span>
            StampCraft
          </Link>
          <div className="hidden md:block">
            <ScrollStamps />
          </div>
          <nav aria-label="Main" className="ml-auto hidden items-center gap-1 text-sm text-stone lg:flex [&>a]:rounded-lg [&>a]:px-3 [&>a]:py-2.5 [&>a:hover]:bg-black/[0.04]">
            <a href="#how" className="hover:text-ink">{c.nav.how}</a>
            <a href="#demo" className="hover:text-ink">{c.nav.demo}</a>
            <a href="#features" className="hover:text-ink">{c.nav.features}</a>
            <a href="#faq" className="hover:text-ink">{c.nav.faq}</a>
          </nav>
          <div className="ml-auto flex shrink-0 items-center gap-2 lg:ml-0">
            <LangToggle className="h-10" />
            <Link
              href="/login"
              className="inline-flex h-10 items-center whitespace-nowrap rounded-full border border-line bg-card px-3 text-sm font-medium hover:border-line-strong sm:px-4"
            >
              <span className="hidden sm:inline">{c.nav.signIn}</span>
              <span className="sm:hidden">{lang === "gu" ? "સાઇન ઇન" : "Sign in"}</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <Section className="pt-10 sm:pt-16">
        <div className="grid items-center gap-14 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-line bg-card px-3 py-1 text-sm text-stone">
              <span className="inline-flex size-2 rounded-full bg-accent" aria-hidden />
              {c.hero.kicker}
            </p>
            <h1 className="mt-5 text-[34px] font-semibold leading-[1.1] tracking-tight min-[380px]:text-[40px] sm:text-[56px]">
              {c.hero.title1}
              <br />
              <span className="text-accent">{c.hero.title2}</span>
            </h1>
            <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-stone sm:text-lg">{c.hero.body}</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Link
                href="/demo"
                className="inline-flex h-13 justify-center items-center gap-2 rounded-2xl bg-ink px-6 py-3.5 text-[16px] font-medium text-white shadow-[0_10px_30px_-12px_rgba(24,24,27,0.6)] hover:bg-[#2a2a2e]"
              >
                {c.hero.demo}
                <ArrowRight className="size-4" aria-hidden />
              </Link>
              <a
                href={waLink(hello)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-13 items-center justify-center gap-2 rounded-2xl border border-line bg-card px-6 py-3.5 text-[16px] font-medium hover:border-line-strong"
              >
                <MessageCircle className="size-4 text-approve" aria-hidden />
                {c.hero.talk}
              </a>
            </div>
            <p className="mt-4 text-sm text-muted">{c.hero.note}</p>
          </div>
          <HeroCard />
        </div>
      </Section>

      {/* Problem */}
      <Section className="bg-card/60">
        <h2 data-reveal className="reveal text-3xl font-semibold tracking-tight sm:text-4xl">{c.problem.title}</h2>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {c.problem.items.map(([title, body], i) => (
            <article key={title} data-reveal className="reveal ticket p-6" style={{ transitionDelay: `${i * 90}ms` }}>
              <span className="num text-sm font-semibold text-accent">0{i + 1}</span>
              <h3 className="mt-2 text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-stone">{body}</p>
            </article>
          ))}
        </div>
      </Section>

      {/* How it works */}
      <Section id="how">
        <div data-reveal className="reveal max-w-2xl">
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">{c.how.title}</h2>
          <p className="mt-3 text-lg text-stone">{c.how.sub}</p>
        </div>
        <ol className="relative mt-12 grid gap-6 md:grid-cols-3">
          <div className="absolute left-0 right-0 top-7 hidden border-t-2 border-dashed border-line-strong md:block" aria-hidden />
          {c.how.steps.map(([title, body], i) => {
            const Icon = [QrCode, Smartphone, Check][i];
            return (
              <li key={title} data-reveal className="reveal relative" style={{ transitionDelay: `${i * 120}ms` }}>
                <span className="relative inline-flex size-14 items-center justify-center rounded-2xl bg-accent text-white shadow-[0_10px_25px_-10px_rgba(217,70,122,0.8)]">
                  <Icon className="size-6" aria-hidden />
                  <span className="num absolute -right-2 -top-2 inline-flex size-6 items-center justify-center rounded-full bg-ink text-xs font-semibold">{i + 1}</span>
                </span>
                <h3 className="mt-5 text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-stone">{body}</p>
              </li>
            );
          })}
        </ol>
      </Section>

      {/* Demo */}
      <Section id="demo" className="bg-ink text-white">
        <div className="grid items-end gap-6 lg:grid-cols-[1fr_auto]">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-wider text-[#f5a3c0]">{c.demo.kicker}</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{c.demo.title}</h2>
            <p className="mt-4 text-[17px] leading-relaxed text-white/75">{c.demo.body}</p>
          </div>
          <Link href="/demo" className="inline-flex h-12 items-center gap-2 self-start rounded-2xl bg-white px-5 font-medium text-ink hover:bg-white/90 lg:self-end">
            {c.demo.open}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
        <div className="mt-10">
          <div className="grid gap-3 sm:grid-cols-2">
            <Link href="/demo?view=phone" className="flex items-center gap-3 rounded-2xl bg-white/10 px-5 py-4 font-medium hover:bg-white/15">
              <Smartphone className="size-5 text-[#f5a3c0]" aria-hidden />
              {c.demo.phone}
              <ArrowRight className="ml-auto size-4" aria-hidden />
            </Link>
            <Link href="/demo?view=counter" className="flex items-center gap-3 rounded-2xl bg-white/10 px-5 py-4 font-medium hover:bg-white/15">
              <Store className="size-5 text-[#f5a3c0]" aria-hidden />
              {c.demo.counter}
              <ArrowRight className="ml-auto size-4" aria-hidden />
            </Link>
          </div>
        </div>
      </Section>

      {/* Features */}
      <Section id="features">
        <h2 data-reveal className="reveal text-3xl font-semibold tracking-tight sm:text-4xl">{c.owners.title}</h2>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {c.owners.items.map(([Icon, title, body], i) => (
            <article key={title} data-reveal className="reveal ticket p-6 transition-transform hover:-translate-y-1" style={{ transitionDelay: `${(i % 3) * 80}ms` }}>
              <span className="inline-flex size-11 items-center justify-center rounded-xl bg-accent/10 text-accent">
                <Icon className="size-5" aria-hidden />
              </span>
              <h3 className="mt-4 text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-stone">{body}</p>
            </article>
          ))}
        </div>

        <div className="mt-20 grid items-center gap-10 lg:grid-cols-[1fr_1.2fr]">
          <h2 data-reveal className="reveal text-3xl font-semibold tracking-tight sm:text-4xl">{c.customers.title}</h2>
          <ul className="grid gap-4">
            {c.customers.items.map(([Icon, title, body]) => (
              <li key={title} data-reveal className="reveal flex gap-4 rounded-2xl border border-line bg-card p-5">
                <Icon className="mt-0.5 size-5 shrink-0 text-approve" aria-hidden />
                <div>
                  <h3 className="font-semibold">{title}</h3>
                  <p className="mt-1 text-[15px] leading-relaxed text-stone">{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </Section>

      {/* Made for */}
      <Section className="bg-card/60 py-14 sm:py-16">
        <h2 className="text-center text-2xl font-semibold tracking-tight">{c.made.title}</h2>
        <ul className="mt-8 flex flex-wrap justify-center gap-3">
          {c.made.shops.map((s, i) => (
            <li
              key={s}
              className="rounded-full border border-line bg-card px-4 py-2 text-[15px]"
              style={{ transform: `rotate(${[-2, 1.5, -1, 2, -1.5, 1, -2, 1.5][i % 8]}deg)` }}
            >
              {s}
            </li>
          ))}
        </ul>
      </Section>

      {/* Pricing */}
      <Section id="pricing">
        <div data-reveal className="reveal ticket mx-auto grid max-w-4xl gap-8 overflow-hidden p-8 sm:p-10 md:grid-cols-[1.3fr_1fr]">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight">{c.pricing.title}</h2>
            <p className="mt-3 text-[17px] leading-relaxed text-stone">{c.pricing.body}</p>
            <a href="#contact" className="mt-6 inline-flex h-12 items-center gap-2 rounded-2xl bg-accent px-6 font-medium text-white hover:brightness-95">
              {c.pricing.cta}
              <ArrowRight className="size-4" aria-hidden />
            </a>
          </div>
          <ul className="grid content-center gap-3">
            {c.pricing.points.map((p) => (
              <li key={p} className="flex items-center gap-3 text-[15px]">
                <span className="inline-flex size-6 items-center justify-center rounded-full bg-approve-soft text-approve">
                  <Check className="size-3.5" aria-hidden />
                </span>
                {p}
              </li>
            ))}
          </ul>
        </div>
      </Section>

      {/* FAQ */}
      <Section id="faq" className="bg-card/60">
        <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">{c.faq.title}</h2>
        <div className="mt-8 divide-y divide-line rounded-[var(--radius-ticket)] border border-line bg-card">
          {c.faq.items.map(([q, a]) => (
            <details key={q} className="group px-5 sm:px-6">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-[16px] font-medium [&::-webkit-details-marker]:hidden">
                {q}
                <ChevronDown className="size-5 shrink-0 text-stone transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <p className="pb-4 text-[15px] leading-relaxed text-stone">{a}</p>
            </details>
          ))}
        </div>
      </Section>

      {/* Contact */}
      <Section id="contact">
        <div className="grid gap-10 lg:grid-cols-2">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">{c.contact.title}</h2>
            <p className="mt-4 text-[17px] leading-relaxed text-stone">{fill(c.contact.body, { name: CONTACT.name })}</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row lg:flex-col xl:flex-row">
              <a href={`tel:+91${CONTACT.phone}`} className="inline-flex h-13 items-center justify-center gap-2 rounded-2xl bg-ink px-6 py-3.5 font-medium text-white hover:bg-[#2a2a2e]">
                <Phone className="size-4" aria-hidden />
                <span className="num">{fill(c.contact.call, { phone: CONTACT.display })}</span>
              </a>
              <a
                href={waLink(hello)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-13 items-center justify-center gap-2 rounded-2xl bg-approve px-6 py-3.5 font-medium text-white hover:brightness-95"
              >
                <MessageCircle className="size-4" aria-hidden />
                {fill(c.contact.wa, { name: CONTACT.name })}
              </a>
            </div>
            <p className="mt-6 flex items-center gap-2 text-sm text-stone">
              <Clock className="size-4" aria-hidden />
              {CONTACT.name} · <span className="num">{CONTACT.display}</span>
            </p>
          </div>
          <form
            className="ticket relative grid gap-4 p-6 sm:p-8"
            onSubmit={(e) => {
              e.preventDefault();
              // Save the enquiry so it isn't lost if WhatsApp isn't sent; keepalive lets it finish as WhatsApp opens.
              void fetch("/api/public/leads", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(form),
                keepalive: true,
              }).catch(() => undefined);
              window.open(waLink(formMessage), "_blank", "noopener,noreferrer");
            }}
          >
            {(["name", "shop", "city", "phone"] as const).map((k) => (
              <label key={k} className="grid gap-1.5 text-sm font-medium">
                {c.contact[k]}
                <input
                  value={form[k]}
                  onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                  required={k !== "city"}
                  maxLength={k === "phone" ? 14 : 80}
                  {...(k === "phone" ? { type: "tel", inputMode: "tel" as const, autoComplete: "tel", pattern: "[+0-9 ]{10,14}" } : {})}
                  className="h-12 rounded-xl border border-line bg-paper px-4 text-[15px] font-normal focus:border-line-strong"
                />
              </label>
            ))}
            <input
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden
              value={form.website}
              onChange={(e) => setForm({ ...form, website: e.target.value })}
              className="absolute -left-[9999px] h-px w-px opacity-0"
            />
            <button type="submit" className="mt-2 inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-approve font-medium text-white hover:brightness-95">
              <MessageCircle className="size-4" aria-hidden />
              {c.contact.send}
            </button>
          </form>
        </div>
      </Section>

      <footer className="border-t border-line px-5 py-8 text-sm text-stone sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6">
          <span className="flex items-center gap-2">
            <BarChart3 className="size-4" aria-hidden />
            {c.footer.rights}
          </span>
          <span className="flex gap-4">
            <Link href="/demo" className="inline-flex min-h-10 items-center hover:text-ink">{c.footer.demo}</Link>
            <Link href="/login" className="inline-flex min-h-10 items-center hover:text-ink">{c.footer.signIn}</Link>
          </span>
          <span className="num sm:ml-auto">{CONTACT.name} · {CONTACT.display}</span>
        </div>
      </footer>
    </div>
  );
}
