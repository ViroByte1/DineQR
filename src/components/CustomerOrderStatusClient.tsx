"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { CheckCircle2, Clock, Flame, BellRing, XCircle, RefreshCw, ArrowLeft, Receipt } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import OrderReceiptModal from "@/components/OrderReceiptModal";
import { formatKarachiTime, formatPKR, paymentLabel } from "@/lib/utils";
import type { OrderStatus } from "@/types/database";

interface OrderStatusData {
  id: string;
  order_number: string;
  status: OrderStatus;
  payment_method: string;
  payment_status: string;
  total: number;
  created_at: string;
  restaurant_name: string;
  table_label: string;
  items: {
    id: string;
    name: string;
    price: number;
    quantity: number;
    note: string | null;
  }[];
}

const STEPS: { key: OrderStatus; label: string; icon: React.ReactNode }[] = [
  { key: "new", label: "Received", icon: <Clock className="h-4 w-4" /> },
  { key: "preparing", label: "Preparing", icon: <Flame className="h-4 w-4" /> },
  { key: "ready", label: "Ready", icon: <BellRing className="h-4 w-4" /> },
  { key: "completed", label: "Completed", icon: <CheckCircle2 className="h-4 w-4" /> },
];

export default function CustomerOrderStatusClient({
  initialOrder,
  menuUrl,
}: {
  initialOrder: OrderStatusData;
  menuUrl: string;
}) {
  const [order, setOrder] = useState<OrderStatusData>(initialOrder);
  const [refreshing, setRefreshing] = useState(false);
  const [showReceipt, setShowReceipt] = useState(false);

  const fetchLatest = useCallback(async () => {
    setRefreshing(true);
    try {
      const supabase = createClient();
      const { data } = await supabase.rpc("get_customer_order_status", {
        p_order_id: initialOrder.id,
      });
      if (data && !data.error) {
        setOrder(data);
      }
    } finally {
      setRefreshing(false);
    }
  }, [initialOrder.id]);

  useEffect(() => {
    if (["completed", "rejected", "cancelled"].includes(order.status)) return;
    const timer = setInterval(() => {
      fetchLatest();
    }, 4000);
    return () => clearInterval(timer);
  }, [order.status, fetchLatest]);

  const isNegative = order.status === "rejected" || order.status === "cancelled";
  const currentStepIdx = STEPS.findIndex((s) => s.key === order.status);

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900">
      <div className="mx-auto max-w-lg">
        <Link
          href={menuUrl}
          className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Menu
        </Link>

        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-orange-600">
                {order.restaurant_name} • {order.table_label}
              </p>
              <h1 className="mt-1 text-2xl font-extrabold">{order.order_number}</h1>
              <p className="text-xs text-slate-500">
                Placed at {formatKarachiTime(order.created_at)}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowReceipt(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Receipt className="h-3.5 w-3.5" />
                Receipt / PDF
              </button>
              <button
                onClick={fetchLatest}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
                Refresh
              </button>
            </div>
          </div>

          {/* Live Status Tracker */}
          {isNegative ? (
            <div className="mt-6 flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-800">
              <XCircle className="h-6 w-6 shrink-0 text-red-600" />
              <div>
                <p className="font-bold capitalize">Order {order.status}</p>
                <p className="text-xs text-red-700">
                  Please check with restaurant staff for assistance.
                </p>
              </div>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {STEPS.map((step, idx) => {
                const done = currentStepIdx >= idx;
                const active = currentStepIdx === idx;
                return (
                  <div
                    key={step.key}
                    className={`flex flex-col items-center rounded-2xl border p-2.5 text-center transition ${
                      active
                        ? "border-orange-500 bg-orange-50 text-orange-700 ring-2 ring-orange-500/20"
                        : done
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-slate-200 bg-slate-50 text-slate-400"
                    }`}
                  >
                    <div className="mb-1">{step.icon}</div>
                    <span className="text-[11px] font-bold">{step.label}</span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Items */}
          <div className="mt-6 border-t border-slate-100 pt-4">
            <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
              Order Details
            </h2>
            <div className="space-y-2.5">
              {order.items.map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-2 text-sm">
                  <div>
                    <span className="font-semibold text-slate-900">
                      {item.quantity}× {item.name}
                    </span>
                    {item.note && (
                      <p className="text-xs text-amber-700">Note: {item.note}</p>
                    )}
                  </div>
                  <span className="font-semibold text-slate-700">
                    {formatPKR(Number(item.price) * item.quantity)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
            <div className="text-xs text-slate-600">
              Payment:{" "}
              <span className="font-bold text-slate-900">
                {paymentLabel(order.payment_method)}
              </span>
              {order.payment_status === "demo_paid" && (
                <span className="ml-1.5 rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-bold text-orange-700">
                  Demo payment
                </span>
              )}
            </div>
            <div className="text-lg font-extrabold text-slate-900">
              {formatPKR(order.total)}
            </div>
          </div>
        </div>
      </div>

      {showReceipt && (
        <OrderReceiptModal
          order={order}
          restaurant={{ name: order.restaurant_name }}
          onClose={() => setShowReceipt(false)}
        />
      )}
    </div>
  );
}
