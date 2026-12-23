"use client";

import { useCallback, useEffect, useState } from "react";
import { Gift, ReceiptText, Smartphone, Stamp, Undo2 } from "lucide-react";
import { ApiError, api } from "@/lib/api-client";
import { formatPhone } from "@/lib/phone";
import type { ActivityItem } from "@/lib/types";
import { useI18n } from "../i18n-provider";
import { Button, Notice, Sheet, cx, useNow, useToast } from "../ui";

const timeFormat = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" });

/**
 * Today's accepted and declined requests. Whoever handled one can undo it for a minute;
 * the owner can reverse an accepted one later (a stamp or reward given by mistake).
 */
export function RecentActivity({ version, onChanged }: { version: number; onChanged: () => void }) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const now = useNow(1000);
  const gu = lang === "gu" ? "font-gu" : "";
  const [items, setItems] = useState<ActivityItem[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ActivityItem | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems((await api<{ items: ActivityItem[] }>("/api/merchant/activity")).items);
    } catch {
      setItems((list) => list ?? []);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, version]);

  const describe = (err: unknown) => (err instanceof ApiError ? (err.dictKey ? t(err.dictKey) : err.message) : t("err.generic"));

  async function undo(item: ActivityItem, fromSheet = false) {
    setBusy(item.id);
    setConfirmError(null);
    try {
      const url = item.visit ? `/api/merchant/visits/${item.id}/undo` : `/api/merchant/requests/${item.id}/undo`;
      const res = await api<{ status: "PENDING" | "REVERSED" }>(url, { body: {} });
      if (fromSheet) toast(t("activity.reversedToast"), "success");
      else toast(res.status === "PENDING" ? t("queue.undone") : t("queue.undoneReversed"), "success");
      setConfirm(null);
      onChanged();
      await load();
    } catch (err) {
      if (fromSheet) setConfirmError(describe(err));
      else toast(describe(err), "error");
      void load();
    } finally {
      setBusy(null);
    }
  }

  const statusLabel = (item: ActivityItem) =>
    item.status === "APPROVED" ? t("activity.accepted") : item.status === "DECLINED" ? t("activity.declined") : t("activity.reversed");

  return (
    <section aria-labelledby="activity-title" className="mt-10">
      <h2 id="activity-title" className={cx("text-lg font-semibold", gu)}>
        {t("activity.title")}
      </h2>
      {items === null ? (
        <p className={cx("mt-3 text-sm text-stone", gu)}>{t("common.loading")}</p>
      ) : items.length === 0 ? (
        <p className={cx("mt-2 text-sm text-stone", gu)}>{t("activity.empty")}</p>
      ) : (
        <ul className="mt-3 divide-y divide-line rounded-[var(--radius-ticket)] border border-line bg-card">
          {items.map((item) => {
            const undoLeft = item.undoUntil ? Math.ceil((new Date(item.undoUntil).getTime() - now) / 1000) : 0;
            const canUndo = undoLeft > 0;
            const what = item.type === "REDEEM" ? (item.rewardTitle ?? item.offerTitle) : item.offerTitle;
            return (
              <li key={item.id} className={cx("flex items-start gap-3 px-4 py-3", item.status === "REVERSED" && "opacity-70")}>
                <span className="num w-[4.5rem] shrink-0 pt-0.5 text-sm text-stone">{timeFormat.format(new Date(item.handledAt))}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {item.customer.name}{" "}
                    <span className="num text-sm font-normal text-stone">{formatPhone(item.customer.phone)}</span>
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-sm text-stone">
                    {item.visit?.kind === "BILL" ? (
                      <ReceiptText className="size-3.5" aria-hidden />
                    ) : item.visit?.choice === "PENDING" ? (
                      <Smartphone className="size-3.5" aria-hidden />
                    ) : item.type === "REDEEM" ? (
                      <Gift className="size-3.5" aria-hidden />
                    ) : (
                      <Stamp className="size-3.5" aria-hidden />
                    )}
                    <span className={gu}>
                      {item.visit?.kind === "BILL" ? t("activity.billOnly") : item.type === "REDEEM" ? t("queue.redeemReq") : t("queue.stampReq")}
                    </span>
                    {what ? (
                      <>
                        <span aria-hidden>·</span>
                        <span className="truncate">{what}</span>
                      </>
                    ) : null}
                    {item.visit?.kind === "CHOICE" && item.visit.choice && item.visit.choice !== "CANCELLED" ? (
                      <span className={cx("rounded-full bg-accent/10 px-2 py-0.5 text-xs font-semibold text-accent", gu)}>
                        {t(
                          item.visit.choice === "PENDING"
                            ? "activity.choicePending"
                            : item.visit.choice === "CUSTOMER"
                              ? "activity.choiceCustomer"
                              : item.visit.choice === "AUTO"
                                ? "activity.choiceAuto"
                                : "activity.choiceLapsed",
                        )}
                      </span>
                    ) : null}
                    {item.billAmount != null ? <span className="num">· ₹{item.billAmount.toLocaleString("en-IN")}</span> : null}
                    {item.method === "PHONE" ? (
                      <span className={cx("rounded-full bg-warn-soft px-2 py-0.5 text-xs font-semibold text-[#7a4a0c]", gu)}>
                        {t(item.overridden ? "activity.byPhoneOverride" : "activity.byPhone")}
                      </span>
                    ) : item.fromCounter ? (
                      <span className={gu}>· {t(item.method === "PIN" ? "activity.byPin" : "activity.counter")}</span>
                    ) : null}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm">
                    <span
                      className={cx(
                        "rounded-full px-2 py-0.5 text-xs font-semibold",
                        item.status === "APPROVED" && "bg-approve-soft text-approve",
                        item.status === "DECLINED" && "bg-decline-soft text-decline",
                        item.status === "REVERSED" && "bg-black/[0.05] text-stone",
                        gu,
                      )}
                    >
                      {statusLabel(item)}
                    </span>
                    {item.handledBy ? <span className={cx("text-stone", gu)}>{t("activity.by", { name: item.handledBy })}</span> : null}
                    {item.status === "REVERSED" && item.reversedBy ? (
                      <span className={cx("text-stone", gu)}>
                        {item.handledBy ? "· " : ""}
                        {t("activity.reversedBy", { name: item.reversedBy })}
                      </span>
                    ) : null}
                  </p>
                  {item.note ? <p className="mt-1 text-sm text-stone">“{item.note}”</p> : null}
                </div>
                {canUndo ? (
                  <Button
                    variant="secondary"
                    className="shrink-0 px-3"
                    loading={busy === item.id}
                    disabled={Boolean(busy)}
                    onClick={() => void undo(item)}
                  >
                    <Undo2 className="size-4" aria-hidden />
                    <span className={gu}>{t("queue.undo")}</span>
                    <span className="num text-xs text-stone">{undoLeft}s</span>
                  </Button>
                ) : item.canReverse ? (
                  <Button
                    variant="ghost"
                    className="shrink-0 px-3"
                    disabled={Boolean(busy)}
                    onClick={() => {
                      setConfirmError(null);
                      setConfirm(item);
                    }}
                  >
                    <span className={gu}>{t("activity.reverse")}</span>
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <Sheet open={confirm !== null} onClose={() => setConfirm(null)} title={t("activity.reverseTitle")} closeLabel={t("common.close")}>
        {confirm ? (
          <div className="flex flex-col gap-4 pb-1">
            <p className={cx("text-[15px] leading-relaxed", gu)}>
              {confirm.visit
                ? t("activity.reverseVisit", { name: confirm.customer.name })
                : confirm.type === "REDEEM"
                ? t("activity.reverseRedeem", { reward: confirm.rewardTitle ?? confirm.offerTitle, name: confirm.customer.name })
                : t("activity.reverseStamp", { name: confirm.customer.name, offer: confirm.offerTitle })}
            </p>
            <p className={cx("text-sm text-stone", gu)}>{t("activity.reverseHint")}</p>
            {confirmError ? <Notice tone="error" className={gu}>{confirmError}</Notice> : null}
            <div className="flex gap-2">
              <Button variant="ghost" size="lg" className="flex-1" onClick={() => setConfirm(null)}>
                <span className={gu}>{t("common.cancel")}</span>
              </Button>
              <Button variant="decline" size="lg" className="flex-1" loading={busy === confirm.id} onClick={() => void undo(confirm, true)}>
                <span className={gu}>{t("activity.reverse")}</span>
              </Button>
            </div>
          </div>
        ) : null}
      </Sheet>
    </section>
  );
}
