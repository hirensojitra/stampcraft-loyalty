"use client";

import { ExternalLink, MapPin, MessageCircle, Star } from "lucide-react";
import { WEEK_DAYS, type PublicShop, type WeekDay } from "@/lib/types";
import type { DictKey } from "@/lib/i18n";
import { useI18n } from "../i18n-provider";
import { cx } from "../ui";

// JS getDay(): 0 = Sunday
const JS_DAY_TO_KEY: WeekDay[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

function to12h(time: string) {
  const [h, m] = time.split(":").map(Number);
  if (h === undefined || m === undefined || Number.isNaN(h)) return time;
  const suffix = h >= 12 ? "pm" : "am";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${hour} ${suffix}` : `${hour}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function ShopFooter({ shop, onReviewClick }: { shop: PublicShop; onReviewClick?: () => void }) {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  const today = JS_DAY_TO_KEY[new Date().getDay()];
  const hours = shop.openingHours;
  const hasHours = WEEK_DAYS.some((d) => hours[d]);
  const links = shop.socialLinks;

  const mapsUrl =
    shop.lat != null && shop.lng != null
      ? `https://www.google.com/maps/dir/?api=1&destination=${shop.lat},${shop.lng}`
      : shop.address
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(shop.address)}`
        : null;

  const socials: { key: DictKey; href?: string; icon: React.ReactNode }[] = [
    { key: "footer.review", href: links.googleReview, icon: <Star className="size-4" aria-hidden /> },
    { key: "footer.whatsapp", href: links.whatsapp, icon: <MessageCircle className="size-4" aria-hidden /> },
    { key: "footer.instagram", href: links.instagram, icon: <ExternalLink className="size-4" aria-hidden /> },
    { key: "footer.facebook", href: links.facebook, icon: <ExternalLink className="size-4" aria-hidden /> },
    { key: "footer.youtube", href: links.youtube, icon: <ExternalLink className="size-4" aria-hidden /> },
  ];
  const visibleSocials = socials.filter((s) => s.href);

  return (
    <footer className="mt-10 border-t border-line pt-8">
      <h2 className={cx("text-base font-semibold", gu)}>{t("footer.visit")}</h2>
      {shop.address ? <p className="mt-1 text-[15px] leading-relaxed text-stone">{shop.address}</p> : null}

      {mapsUrl ? (
        <a
          href={mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-card px-4 text-[15px] font-medium hover:border-line-strong"
        >
          <MapPin className="size-4 text-accent" aria-hidden />
          <span className={gu}>{t("footer.directions")}</span>
        </a>
      ) : null}

      {hasHours ? (
        <section className="mt-8">
          <h3 className={cx("text-sm font-medium text-stone", gu)}>{t("footer.hours")}</h3>
          <dl className="mt-2 divide-y divide-line border-y border-line">
            {WEEK_DAYS.map((day) => {
              const h = hours[day];
              if (!h) return null;
              const isToday = day === today;
              return (
                <div key={day} className={cx("flex items-center justify-between py-2.5 text-[15px]", isToday && "font-semibold")}>
                  <dt className={gu}>
                    {t(`day.${day}` as DictKey)}
                    {isToday ? <span className="ml-2 text-xs font-medium text-accent">{t("footer.today")}</span> : null}
                  </dt>
                  <dd className={cx("num", h.closed ? "text-muted" : "text-ink")}>
                    {h.closed ? <span className={gu}>{t("footer.closed")}</span> : `${to12h(h.open)} – ${to12h(h.close)}`}
                  </dd>
                </div>
              );
            })}
          </dl>
        </section>
      ) : null}

      {visibleSocials.length ? (
        <ul className="mt-8 flex flex-wrap gap-2">
          {visibleSocials.map((s) => (
            <li key={s.key}>
              <a
                href={s.href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={s.key === "footer.review" ? onReviewClick : undefined}
                className="inline-flex h-11 items-center gap-2 rounded-full border border-line bg-card px-4 text-sm font-medium text-ink hover:border-line-strong"
              >
                {s.icon}
                <span className={gu}>{t(s.key)}</span>
              </a>
            </li>
          ))}
        </ul>
      ) : null}

      <p className="mt-10 pb-4 text-center text-xs text-muted">StampCraft</p>
    </footer>
  );
}
