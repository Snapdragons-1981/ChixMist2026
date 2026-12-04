"use client";

import { useState } from "react";
import { Droplets, Loader2, Signal, Waves } from "lucide-react";
import { OUTPUTS, type Command, type DeviceStatus } from "@/lib/types";
import { fmtTime } from "@/lib/format";

/** Green "Online" / grey "Offline" pill for the controller. */
export function OnlinePill({ online, status }: { online: boolean; status: DeviceStatus | null }) {
  return (
    <span
      className={`badge ${online ? "badge-optimal" : "badge-muted"}`}
      title={status ? `Last check-in ${fmtTime(status.last_seen_at)}` : "Controller has never connected"}
    >
      <span className={`mr-1 inline-block size-1.5 rounded-full ${online ? "animate-pulse bg-ok" : "bg-muted"}`} />
      {online ? "Online" : "Offline"}
    </span>
  );
}

function signalText(csq: number | null | undefined) {
  if (csq === null || csq === undefined || csq === 99) return "—";
  return `${csq}/31 ${csq >= 20 ? "excellent" : csq >= 15 ? "good" : csq >= 10 ? "ok" : "weak"}`;
}

const WAITING = new Set(["pending", "sent"]);

/** Remote pump control through the 4G controller. */
export function DeviceControl({
  status,
  online,
  commands,
  send,
  canControl,
}: {
  status: DeviceStatus | null;
  online: boolean;
  commands: Command[];
  send: (output: number | null, action: Command["action"]) => Promise<string | null>;
  canControl: boolean;
}) {
  const [error, setError] = useState<string | null>(null);

  const waitingFor = (output: number | null) =>
    commands.find((c) => WAITING.has(c.status) && (c.output === output || c.action === "all_off"));
  // Only show a problem while it is the most recent finished command.
  const lastFinished = commands.find((c) => !WAITING.has(c.status));
  const lastProblem =
    lastFinished && (lastFinished.status === "failed" || lastFinished.status === "expired") ? lastFinished : undefined;
  const anyOn = !!status && (status.manual !== 0 || status.outputs !== 0);

  const run = async (output: number | null, action: Command["action"]) => {
    setError(null);
    const err = await send(output, action);
    if (err) setError(err);
  };

  const disabledWhy = !canControl
    ? "Only admins can control the pumps."
    : !online
      ? "The controller is offline. Controls work again once it checks in."
      : null;

  return (
    <div className="card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <Waves className="size-4 text-sky-400" /> Pumps (remote)
          <OnlinePill online={online} status={status} />
        </div>
        <div className="flex items-center gap-3 text-[11px] text-muted">
          <span className="inline-flex items-center gap-1">
            <Signal className="size-3.5" /> 4G {signalText(status?.signal)}
          </span>
          {status && <span>Last check-in {fmtTime(status.last_seen_at)}</span>}
        </div>
      </div>

      <div className="grid gap-3 p-4 sm:grid-cols-2">
        {OUTPUTS.map((o, i) => {
          const on = !!status && (status.outputs & (1 << i)) !== 0;
          const manual = !!status && (status.manual & (1 << i)) !== 0;
          const busy = waitingFor(i);
          // Running (auto or manual) -> OFF works too: it overrides automatic misting.
          const turnOff = on || manual;
          return (
            <div key={o.name} className="rounded-md border border-line bg-panel-2 p-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-sm font-medium">
                  <Droplets className="size-4 text-sky-400" />
                  {o.name}
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                    on ? "bg-ok/15 text-ok" : "bg-panel text-muted"
                  }`}
                >
                  {status ? (on ? "ON" : "OFF") : "—"}
                </span>
              </div>
              <div className="mt-1 h-4 text-[10px] text-muted">
                {manual
                  ? "Manual ON (turns off when THI falls to the OFF level)"
                  : on
                    ? "Auto misting (you can still turn it off)"
                    : ""}
              </div>
              <button
                className={`mt-2 w-full justify-center ${turnOff ? "btn" : "btn-primary"}`}
                disabled={!!disabledWhy || !!busy}
                onClick={() => run(i, turnOff ? "off" : "on")}
              >
                {busy ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" /> Sending…
                  </>
                ) : turnOff ? (
                  "Turn OFF"
                ) : (
                  "Turn ON"
                )}
              </button>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
        <p className="text-[11px] text-muted">
          {disabledWhy ??
            "Commands reach the truck within ~15 s. Turning a pump OFF also stops automatic misting until the THI falls to the OFF level."}
        </p>
        <button
          className="btn"
          disabled={!!disabledWhy || !anyOn || !!waitingFor(null)}
          onClick={() => run(null, "all_off")}
        >
          Turn everything off
        </button>
      </div>

      {(error || lastProblem) && (
        <div className="border-t border-line px-4 py-2 text-[11px] text-bad">
          {error ??
            `${lastProblem!.action === "all_off" ? "All off" : OUTPUTS[lastProblem!.output ?? 0]?.name} ${
              lastProblem!.action === "all_off" ? "" : lastProblem!.action.toUpperCase()
            }: ${lastProblem!.result ?? lastProblem!.status} (${fmtTime(lastProblem!.created_at)})`}
        </div>
      )}
    </div>
  );
}
