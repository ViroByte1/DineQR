"use client";

import { Printer, X, Receipt, Download } from "lucide-react";
import { formatKarachiDateTime, formatPKR, paymentLabel } from "@/lib/utils";

export interface ReceiptOrderData {
  id: string;
  order_number: string;
  status: string;
  payment_method: string;
  payment_status: string;
  total: number;
  created_at: string;
  table_label: string;
  items: {
    name: string;
    price: number;
    quantity: number;
    note?: string | null;
  }[];
}

export interface ReceiptRestaurantData {
  name: string;
  address?: string | null;
  phone?: string | null;
  logo_url?: string | null;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildReceiptHtml(
  order: ReceiptOrderData,
  restaurant: ReceiptRestaurantData,
  ownerName?: string | null
): string {
  const itemsHtml = order.items
    .map((item) => {
      const lineTotal = Number(item.price) * item.quantity;
      const noteHtml = item.note
        ? `<div style="font-size:11px;color:#b45309;margin-top:2px;">Note: ${escapeHtml(
            item.note
          )}</div>`
        : "";
      return `
        <tr>
          <td style="padding:8px 0;border-bottom:1px dashed #e2e8f0;vertical-align:top;">
            <div style="font-weight:700;color:#0f172a;">${escapeHtml(item.name)}</div>
            <div style="font-size:11px;color:#64748b;">${item.quantity} × ${escapeHtml(
        formatPKR(item.price)
      )}</div>
            ${noteHtml}
          </td>
          <td style="padding:8px 0;border-bottom:1px dashed #e2e8f0;text-align:right;font-weight:700;vertical-align:top;white-space:nowrap;">
            ${escapeHtml(formatPKR(lineTotal))}
          </td>
        </tr>`;
    })
    .join("");

  const logoHtml = restaurant.logo_url
    ? `<img src="${escapeHtml(
        restaurant.logo_url
      )}" alt="" style="width:52px;height:52px;border-radius:12px;object-fit:cover;margin:0 auto 8px;display:block;border:1px solid #e2e8f0;" />`
    : "";

  const payText =
    order.payment_status === "demo_paid"
      ? `${paymentLabel(order.payment_method)} (Demo Paid)`
      : paymentLabel(order.payment_method);

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Receipt - ${escapeHtml(order.order_number)}</title>
  <style>
    @page { margin: 12mm; }
    body {
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #0f172a;
      background: #fff;
      margin: 0;
      padding: 0;
    }
    .receipt {
      max-width: 360px;
      margin: 0 auto;
      border: 1px solid #cbd5e1;
      border-radius: 14px;
      padding: 20px;
    }
  </style>
</head>
<body>
  <div class="receipt">
    <div style="text-align:center;border-bottom:2px dashed #cbd5e1;padding-bottom:14px;margin-bottom:14px;">
      ${logoHtml}
      <div style="font-size:18px;font-weight:800;letter-spacing:-0.02em;">${escapeHtml(
        restaurant.name
      )}</div>
      ${
        restaurant.address
          ? `<div style="font-size:12px;color:#475569;margin-top:3px;">${escapeHtml(
              restaurant.address
            )}</div>`
          : ""
      }
      ${
        restaurant.phone
          ? `<div style="font-size:12px;color:#475569;margin-top:2px;">Tel: ${escapeHtml(
              restaurant.phone
            )}</div>`
          : ""
      }
      ${
        ownerName
          ? `<div style="font-size:11px;color:#64748b;margin-top:4px;">Managed by: ${escapeHtml(
              ownerName
            )}</div>`
          : ""
      }
    </div>

    <div style="font-size:12px;line-height:1.65;border-bottom:1px solid #e2e8f0;padding-bottom:10px;margin-bottom:10px;">
      <div style="display:flex;justify-content:space-between;">
        <span style="color:#64748b;">Receipt #</span>
        <strong style="font-family:monospace;">${escapeHtml(order.order_number)}</strong>
      </div>
      <div style="display:flex;justify-content:space-between;">
        <span style="color:#64748b;">Table</span>
        <strong>${escapeHtml(order.table_label)}</strong>
      </div>
      <div style="display:flex;justify-content:space-between;">
        <span style="color:#64748b;">Date (PKT)</span>
        <span>${escapeHtml(formatKarachiDateTime(order.created_at))}</span>
      </div>
      <div style="display:flex;justify-content:space-between;">
        <span style="color:#64748b;">Payment</span>
        <strong>${escapeHtml(payText)}</strong>
      </div>
      <div style="display:flex;justify-content:space-between;">
        <span style="color:#64748b;">Status</span>
        <span style="text-transform:uppercase;font-weight:700;">${escapeHtml(
          order.status
        )}</span>
      </div>
    </div>

    <table style="width:100%;border-collapse:collapse;font-size:13px;">
      <thead>
        <tr>
          <th style="text-align:left;font-size:11px;text-transform:uppercase;color:#64748b;padding-bottom:6px;border-bottom:1px solid #cbd5e1;">Item</th>
          <th style="text-align:right;font-size:11px;text-transform:uppercase;color:#64748b;padding-bottom:6px;border-bottom:1px solid #cbd5e1;">Amount</th>
        </tr>
      </thead>
      <tbody>
        ${itemsHtml}
      </tbody>
    </table>

    <div style="margin-top:12px;padding-top:10px;border-top:2px solid #0f172a;display:flex;justify-content:space-between;align-items:center;">
      <span style="font-size:14px;font-weight:800;">TOTAL</span>
      <span style="font-size:18px;font-weight:900;">${escapeHtml(
        formatPKR(order.total)
      )}</span>
    </div>

    <div style="margin-top:18px;text-align:center;font-size:11px;color:#64748b;border-top:1px dashed #cbd5e1;padding-top:12px;">
      <div style="font-weight:700;color:#0f172a;">Thank you for dining with us!</div>
      <div style="margin-top:3px;">Powered by DineQR</div>
    </div>
  </div>
</body>
</html>`;
}

export function triggerReceiptPrint(
  order: ReceiptOrderData,
  restaurant: ReceiptRestaurantData,
  ownerName?: string | null
) {
  const html = buildReceiptHtml(order, restaurant, ownerName);
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  const runPrint = () => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => {
      if (document.body.contains(iframe)) {
        document.body.removeChild(iframe);
      }
    }, 1000);
  };

  setTimeout(runPrint, 250);
}

export default function OrderReceiptModal({
  order,
  restaurant,
  ownerName,
  onClose,
}: {
  order: ReceiptOrderData;
  restaurant: ReceiptRestaurantData;
  ownerName?: string | null;
  onClose: () => void;
}) {
  const payText =
    order.payment_status === "demo_paid"
      ? `${paymentLabel(order.payment_method)} (Demo Paid)`
      : paymentLabel(order.payment_method);

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
      <div className="animate-scale-in flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-3xl bg-white text-slate-900 shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-orange-500" />
            <h2 className="text-sm font-extrabold">Order Receipt</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Receipt Paper Preview */}
        <div className="flex-1 overflow-y-auto bg-slate-100/80 p-4 sm:p-5">
          <div className="mx-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="border-b-2 border-dashed border-slate-200 pb-4 text-center">
              {restaurant.logo_url && (
                <img
                  src={restaurant.logo_url}
                  alt={restaurant.name}
                  className="mx-auto mb-2 h-14 w-14 rounded-xl border border-slate-200 object-cover"
                />
              )}
              <h3 className="text-lg font-extrabold tracking-tight">
                {restaurant.name}
              </h3>
              {restaurant.address && (
                <p className="mt-0.5 text-xs text-slate-500">
                  {restaurant.address}
                </p>
              )}
              {restaurant.phone && (
                <p className="text-xs text-slate-500">Tel: {restaurant.phone}</p>
              )}
              {ownerName && (
                <p className="mt-1 text-[11px] text-slate-400">
                  Managed by: {ownerName}
                </p>
              )}
            </div>

            <div className="space-y-1.5 border-b border-slate-100 py-3 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Receipt #</span>
                <span className="font-mono font-bold">{order.order_number}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Table</span>
                <span className="font-bold">{order.table_label}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Date (PKT)</span>
                <span>{formatKarachiDateTime(order.created_at)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payment</span>
                <span className="font-semibold">{payText}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Status</span>
                <span className="font-bold uppercase">{order.status}</span>
              </div>
            </div>

            <div className="divide-y divide-dashed divide-slate-200 py-2">
              {order.items.map((item, idx) => (
                <div key={idx} className="flex items-start justify-between gap-3 py-2 text-xs">
                  <div>
                    <p className="font-bold text-slate-900">{item.name}</p>
                    <p className="text-slate-500">
                      {item.quantity} × {formatPKR(item.price)}
                    </p>
                    {item.note && (
                      <p className="mt-0.5 text-[11px] text-amber-700">
                        Note: {item.note}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 font-bold text-slate-900">
                    {formatPKR(Number(item.price) * item.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-2 flex items-center justify-between border-t-2 border-slate-900 pt-3">
              <span className="text-sm font-extrabold">TOTAL</span>
              <span className="text-lg font-black text-orange-600">
                {formatPKR(order.total)}
              </span>
            </div>

            <div className="mt-4 border-t border-dashed border-slate-200 pt-3 text-center text-[11px] text-slate-500">
              <p className="font-bold text-slate-800">
                Thank you for dining with us!
              </p>
              <p className="mt-0.5">Powered by DineQR</p>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-2 border-t border-slate-100 px-5 py-3.5">
          <button
            type="button"
            onClick={() => triggerReceiptPrint(order, restaurant, ownerName)}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-slate-800"
          >
            <Printer className="h-4 w-4" />
            <Download className="h-3.5 w-3.5" />
            Print / Save as PDF
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
