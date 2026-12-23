"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Check, ExternalLink, Lock, MessageCircle, Palette, Sparkles } from "lucide-react";
import { ApiError, api } from "@/lib/api-client";
import { skinProps } from "@/lib/color";
import { CONTACT, contactWhatsApp } from "@/lib/contact";
import { SKINS, SKIN_LIST, type SkinId } from "@/lib/skins";
import type { CardState, PublicOffer } from "@/lib/types";
import { useI18n } from "../i18n-provider";
import { StampCard } from "../stamp-card";
import { StampIcon } from "../stamp-icon";
import { Button, cx, useToast } from "../ui";

interface StudioShop {
  name: string;
  nameGu: string | null;
  tagline: string | null;
  logoUrl: string | null;
  slug: string;
  themeAccent: string;
}

/** Used when the shop has no live offer yet, so the preview still shows a real card. */
const SAMPLE_OFFER: PublicOffer = {
  id: "sample",
  title: "Loyalty card",
  titleGu: "લોયલ્ટી કાર્ડ",
  description: "One stamp for every visit.",
  bannerUrl: null,
  totalStamps: 8,
  stampIcon: "star",
  waitHours: null,
  instantAmount: null,
  welcomeStamps: 0,
  rewards: [
    { id: "sample-4", stampsRequired: 4, rewardTitle: "10% off your next visit", rewardNote: null, imageUrl: null },
    { id: "sample-8", stampsRequired: 8, rewardTitle: "A free treat", rewardNote: null, imageUrl: null },
  ],
};

const ROT = [-9, 7, -4, 12, -13];

function sampleCard(offer: PublicOffer): CardState {
  const first = offer.rewards[0]?.stampsRequired;
  const stamps = first && first < offer.totalStamps ? first : Math.max(1, Math.ceil(offer.totalStamps / 2));
  return { offerId: offer.id, currentStamps: stamps, completedCycles: 0, redeemedRewardIds: [] };
}

/** A small swatch of the style, drawn with the style's own CSS. */
function SkinSwatch({ id, shop, icon }: { id: SkinId; shop: StudioShop; icon: string }) {
  return (
    <div {...skinProps(id, shop.themeAccent)} className="h-[118px] overflow-hidden px-3.5 pt-3">
      <p className="skin-display skin-title truncate text-[15px] leading-tight">{shop.name}</p>
      <div className="ticket mt-2.5 px-2.5 pb-2.5 pt-2.5">
        <div className="grid grid-cols-5 gap-1.5">
          {[0, 1, 2, 3, 4].map((i) =>
            i < 3 ? (
              <div key={i} className="stamp-seal" style={{ ["--seal-rot" as string]: `${ROT[i]}deg` } as CSSProperties}>
                <StampIcon name={icon} className="size-[46%]" strokeWidth={2.25} />
              </div>
            ) : (
              <div key={i} className="stamp-slot" />
            ),
          )}
        </div>
        <span className="sc-btn sc-btn-accent mt-2.5 flex h-6 items-center justify-center rounded-[var(--r-btn,0.5rem)] bg-accent text-[10px] font-semibold text-accent-ink">
          ●●●
        </span>
      </div>
    </div>
  );
}

/** What a customer sees on their phone, in the chosen style. Not interactive. */
function CustomerPreview({ skin, shop, offer }: { skin: SkinId; shop: StudioShop; offer: PublicOffer }) {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  const ref = useRef<HTMLDivElement>(null);
  const shopName = lang === "gu" && shop.nameGu ? shop.nameGu : shop.name;

  useEffect(() => {
    if (ref.current) ref.current.inert = true;
  }, []);

  return (
    <div className="mx-auto w-full max-w-[360px]">
      <div className="relative rounded-[44px] bg-ink p-[9px] shadow-[0_40px_80px_-40px_rgba(24,24,27,0.65)]">
        <div className="absolute left-1/2 top-[15px] z-20 h-5 w-24 -translate-x-1/2 rounded-full bg-ink" aria-hidden />
        <div
          className="h-[600px] overflow-y-auto rounded-[35px] [scrollbar-width:none] sm:h-[660px]"
          style={{ background: SKINS[skin].chrome }}
        >
          <div ref={ref} {...skinProps(skin, shop.themeAccent)} className="min-h-full px-4 pb-8 pt-10" aria-label={t("style.preview")}>
            <header className="flex items-center gap-3">
              {shop.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={shop.logoUrl} alt="" className="size-11 shrink-0 rounded-full border border-line bg-card object-cover" />
              ) : (
                <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-lg font-semibold text-accent-ink">
                  {shop.name.charAt(0)}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <h1 className={cx("skin-title truncate text-[18px] font-semibold leading-tight", lang === "gu" && shop.nameGu && "font-gu")}>
                  {shopName}
                </h1>
                {shop.tagline ? <p className="mt-0.5 truncate text-[13px] text-stone">{shop.tagline}</p> : null}
              </div>
              <span className="inline-flex h-9 items-center rounded-full border border-line bg-card px-3 text-xs font-medium">
                {t("lang.switchTo")}
              </span>
            </header>

            <p className={cx("mb-3 mt-6 text-[15px] text-stone", gu)}>
              <span className="font-medium text-ink">{t("card.hello", { name: "Priya" })}</span>
              <span className="num ml-2 text-sm">{t("card.visits", { n: 7 })}</span>
            </p>

            <StampCard
              offer={offer}
              card={sampleCard(offer)}
              renderRewardAction={(_, state) =>
                state === "ready" ? (
                  <Button size="sm" variant="accent" className="h-9 px-3" tabIndex={-1}>
                    <span className={gu}>{t("card.redeem")}</span>
                  </Button>
                ) : null
              }
            >
              <Button size="lg" variant="accent" block tabIndex={-1}>
                <span className={gu}>{t("card.readyNow")}</span>
              </Button>
            </StampCard>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CardStyleStudio({
  shop,
  offer,
  current,
  allowed,
}: {
  shop: StudioShop;
  offer: PublicOffer | null;
  current: SkinId;
  allowed: SkinId[];
}) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const gu = lang === "gu" ? "font-gu" : "";
  const [inUse, setInUse] = useState<SkinId>(current);
  const [selected, setSelected] = useState<SkinId>(current);
  const [saving, setSaving] = useState(false);
  const previewOffer = offer ?? SAMPLE_OFFER;
  const icon = previewOffer.stampIcon;
  const name = (id: SkinId) => (lang === "gu" ? SKINS[id].nameGu : SKINS[id].name);
  const isLocked = (id: SkinId) => !allowed.includes(id);
  const lockedCount = SKIN_LIST.length - allowed.length;

  async function use(id: SkinId) {
    setSaving(true);
    try {
      await api("/api/merchant/shop", { method: "PATCH", body: { customerSkin: id } });
      setInUse(id);
      toast(t("style.saved", { name: name(id) }), "success");
    } catch (err) {
      toast(err instanceof ApiError && err.dictKey ? t(err.dictKey) : t("err.generic"), "error");
    } finally {
      setSaving(false);
    }
  }

  const askLink = (id: SkinId) =>
    contactWhatsApp(t("style.askMessage", { contact: CONTACT.name, name: SKINS[id].name, shop: shop.name }));

  /** The call to action for the selected style. */
  function Action({ compact = false }: { compact?: boolean }) {
    if (selected === inUse) {
      return (
        <div className={cx("flex items-center gap-3", compact ? "" : "rounded-2xl border border-line bg-card p-4")}>
          <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-approve text-white">
            <Check className="size-4" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className={cx("font-semibold", gu)}>{t("style.inUseTitle", { name: name(selected) })}</p>
            <p className={cx("text-sm text-stone", gu)}>{t("style.inUseBody")}</p>
          </div>
        </div>
      );
    }
    if (isLocked(selected)) {
      return (
        <div className={cx("flex flex-col gap-3", compact ? "sm:flex-row sm:items-center" : "rounded-2xl border border-line bg-card p-4")}>
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-paper">
              <Lock className="size-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className={cx("font-semibold", gu)}>{t("style.lockedTitle", { name: name(selected) })}</p>
              <p className={cx("text-sm text-stone", gu, compact && "hidden sm:block")}>{t("style.lockedBody")}</p>
            </div>
          </div>
          <a
            href={askLink(selected)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-approve px-5 text-[15px] font-medium text-white hover:brightness-95"
          >
            <MessageCircle className="size-4" aria-hidden />
            <span className={gu}>{t("style.ask")}</span>
          </a>
        </div>
      );
    }
    return (
      <div className={cx("flex flex-col gap-3", compact ? "sm:flex-row sm:items-center" : "rounded-2xl border border-line bg-card p-4")}>
        <div className="min-w-0 flex-1">
          <p className={cx("font-semibold", gu)}>{name(selected)}</p>
          <p className={cx("text-sm text-stone", gu, compact && "hidden sm:block")}>{t("style.useBody")}</p>
        </div>
        <Button size="lg" className="h-12 shrink-0" loading={saving} onClick={() => void use(selected)}>
          <Sparkles className="size-4" aria-hidden />
          <span className={gu}>{t("style.use", { name: name(selected) })}</span>
        </Button>
      </div>
    );
  }

  return (
    <div className={cx(selected !== inUse && "pb-28 lg:pb-0")}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className={cx("text-[26px] font-semibold leading-tight tracking-tight sm:text-3xl", gu)}>{t("style.title")}</h1>
          <p className={cx("mt-2 text-[15px] leading-relaxed text-stone", gu)}>{t("style.subtitle")}</p>
        </div>
        <span className={cx("num inline-flex items-center gap-2 rounded-full border border-line bg-card px-3 py-1.5 text-sm text-stone", gu)}>
          <Palette className="size-4 text-accent" aria-hidden />
          {t("style.unlocked", { n: allowed.length, total: SKIN_LIST.length })}
        </span>
      </div>

      <div className="mt-6 grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px] xl:gap-10">
        <div className="min-w-0">
          <ul
            role="radiogroup"
            aria-label={t("style.title")}
            className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-2 lg:gap-4 lg:overflow-visible lg:px-0 lg:pb-0 2xl:grid-cols-3"
          >
            {SKIN_LIST.map((meta) => {
              const locked = isLocked(meta.id);
              const chosen = selected === meta.id;
              return (
                <li key={meta.id} className="w-[176px] shrink-0 snap-start sm:w-[210px] lg:w-auto">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={chosen}
                    onClick={() => setSelected(meta.id)}
                    className={cx(
                      "group block w-full overflow-hidden rounded-[20px] border bg-card text-left transition-[box-shadow,transform,border-color] hover:-translate-y-0.5",
                      chosen
                        ? "border-ink shadow-[0_0_0_2px_var(--c-ink),0_18px_36px_-24px_rgba(24,24,27,0.55)]"
                        : "border-line hover:border-line-strong hover:shadow-[0_14px_30px_-24px_rgba(24,24,27,0.5)]",
                    )}
                  >
                    <SkinSwatch id={meta.id} shop={shop} icon={icon} />
                    <div className="border-t border-line px-3.5 py-3">
                      <p className={cx("flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] font-semibold", gu)}>
                        {name(meta.id)}
                        {inUse === meta.id ? (
                          <span className="inline-flex h-5 items-center gap-1 rounded-full bg-approve px-1.5 text-[11px] font-semibold text-white">
                            <Check className="size-3" aria-hidden />
                            {t("style.badgeInUse")}
                          </span>
                        ) : locked ? (
                          <span className="inline-flex h-5 items-center gap-1 rounded-full bg-ink px-1.5 text-[11px] font-semibold text-paper">
                            <Lock className="size-3" aria-hidden />
                            {t("style.badgeLocked")}
                          </span>
                        ) : null}
                        <span className="ml-auto flex shrink-0 -space-x-1" aria-hidden>
                          {meta.swatch.map((c, i) => (
                            <span key={i} className="size-3.5 rounded-full border border-white/70 shadow-[0_0_0_1px_rgba(24,24,27,0.12)]" style={{ background: i === 2 && meta.usesShopAccent ? shop.themeAccent : c }} />
                          ))}
                        </span>
                      </p>
                      <p className={cx("mt-1 line-clamp-2 min-h-[2.5em] text-[13px] leading-snug text-stone", gu)}>
                        {lang === "gu" ? meta.blurbGu : meta.blurb}
                      </p>
                      {meta.usesShopAccent ? (
                        <p className={cx("mt-1.5 inline-flex items-center gap-1.5 text-xs text-stone", gu)}>
                          <span className="size-2.5 rounded-full bg-accent" aria-hidden />
                          {t("style.ownColour")}
                        </p>
                      ) : null}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="mt-6 hidden gap-4 lg:grid xl:grid-cols-2">
            <div className="rounded-2xl border border-line bg-card p-5">
              <p className={cx("font-semibold", gu)}>{t("style.howTitle")}</p>
              <p className={cx("mt-1.5 text-sm leading-relaxed text-stone", gu)}>{t("style.howBody")}</p>
            </div>
            {lockedCount > 0 ? (
              <div className="rounded-2xl border border-line bg-[linear-gradient(135deg,var(--c-card),color-mix(in_srgb,var(--accent)_8%,var(--c-card)))] p-5">
                <p className={cx("font-semibold", gu)}>{t("style.moreTitle", { n: lockedCount })}</p>
                <p className={cx("mt-1.5 text-sm leading-relaxed text-stone", gu)}>{t("style.moreBody")}</p>
                <a
                  href={contactWhatsApp(t("style.askAllMessage", { contact: CONTACT.name, shop: shop.name }))}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-approve hover:underline"
                >
                  <MessageCircle className="size-4" aria-hidden />
                  <span className={gu}>{t("style.ask")}</span>
                </a>
              </div>
            ) : null}
          </div>
        </div>

        <div className="lg:sticky lg:top-10">
          <p className={cx("mb-3 flex items-center justify-center gap-2 text-sm text-stone", gu)}>
            <span className="inline-flex size-2 rounded-full bg-approve" aria-hidden />
            {t("style.preview")} · {name(selected)}
          </p>
          <CustomerPreview skin={selected} shop={shop} offer={previewOffer} />
          <div className="mt-5 hidden lg:block">
            <Action />
          </div>
          <a
            href={`/s/${shop.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 flex items-center justify-center gap-1.5 text-sm font-medium text-stone hover:text-ink"
          >
            <ExternalLink className="size-4" aria-hidden />
            <span className={gu}>{t("nav.viewCard")}</span>
          </a>
        </div>
      </div>

      {/* Phones: the choice sits above the bottom bar while it differs from what's in use. */}
      {selected !== inUse ? (
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-line bg-card/95 px-4 py-3 shadow-[0_-12px_30px_-20px_rgba(24,24,27,0.4)] backdrop-blur-md sm:px-6 lg:hidden">
          <div className="mx-auto max-w-3xl">
            <Action compact />
          </div>
        </div>
      ) : (
        <div className="mt-5 lg:hidden">
          <Action />
        </div>
      )}
    </div>
  );
}
