"use client";

import { useState } from "react";
import { format } from "date-fns";
import { ArrowDownRight, ArrowUpRight, FileText, Printer, Calendar, ShieldCheck } from "lucide-react";
import { escapeHtml } from "@/lib/security/sanitize";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type Transaction = {
  id: string;
  amount: number;
  type: "credit" | "debit";
  description: string;
  status: "success" | "pending" | "failed";
  created_at: string;
  invoiceNumber?: string;
  orderId?: string;
  paymentId?: string;
  planId?: string;
  planName?: string;
  billingCycle?: string;
  durationMonths?: number;
  durationLabel?: string;
  durationDiscountPercent?: number;
  durationDiscountAmount?: number;
  couponDiscountAmount?: number;
  grossAmount?: number;
  subtotal?: number;
  discountAmount?: number;
  gstAmount?: number;
  couponCode?: string;
  periodStart?: string | null;
  periodEnd?: string | null;
  customerName?: string;
  customerEmail?: string;
};

function formatDateSafe(val: string | null | undefined, pattern: string = "dd MMM yyyy"): string {
  if (!val) return "—";
  const d = new Date(val);
  return isNaN(d.getTime()) ? "—" : format(d, pattern);
}

export function openPrintableInvoice(tx: Transaction) {
  const subtotal = tx.subtotal ?? tx.amount;
  const gst = tx.gstAmount ?? 0;
  const durationDiscount = tx.durationDiscountAmount ?? 0;
  const couponDiscount = tx.couponDiscountAmount ?? 0;
  const totalDiscount = tx.discountAmount ?? durationDiscount + couponDiscount;
  const gross = tx.grossAmount ?? subtotal + totalDiscount;
  const invNo = escapeHtml(tx.invoiceNumber || `INV-${tx.id.slice(0, 8).toUpperCase()}`);
  const dateStr = escapeHtml(formatDateSafe(tx.created_at, "dd MMM yyyy, hh:mm a"));
  const periodStr =
    tx.periodStart && tx.periodEnd
      ? escapeHtml(`${formatDateSafe(tx.periodStart)} to ${formatDateSafe(tx.periodEnd)}`)
      : null;
  const safeStatus = escapeHtml(tx.status.toUpperCase());
  const safeCustomerName = escapeHtml(tx.customerName || "Customer");
  const safeCustomerEmail = tx.customerEmail ? escapeHtml(tx.customerEmail) : "";
  const safeDurationLabel = tx.durationLabel ? escapeHtml(tx.durationLabel) : "";
  const safeOrderId = tx.orderId ? escapeHtml(tx.orderId) : "";
  const safePaymentId = tx.paymentId ? escapeHtml(tx.paymentId) : "";
  const safeDescription = escapeHtml(tx.description);
  const safeCouponCode = tx.couponCode ? escapeHtml(tx.couponCode) : "";

  const win = window.open("", "_blank", "width=820,height=920");
  if (!win) return;

  win.document.write(`<!doctype html>
<html>
<head>
  <title>Tax Invoice ${invNo}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; padding: 40px; max-width: 740px; margin: 0 auto; background: #fff; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #e2e8f0; padding-bottom: 20px; margin-bottom: 24px; }
    .brand { font-size: 24px; font-weight: 800; color: #1e40af; }
    .badge { display: inline-block; padding: 4px 12px; border-radius: 999px; font-size: 11px; font-weight: 700; background: #dcfce7; color: #166534; letter-spacing: 0.04em; }
    .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 24px; font-size: 13px; background: #f8fafc; padding: 16px; border-radius: 10px; border: 1px solid #e2e8f0; }
    .label { color: #64748b; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 4px; font-weight: 700; }
    .period-banner { background: #eff6ff; border: 1px solid #bfdbfe; color: #1e3a8a; border-radius: 8px; padding: 10px 14px; font-size: 13px; margin-bottom: 20px; display: flex; justify-content: space-between; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
    th { text-align: left; font-size: 11px; text-transform: uppercase; color: #64748b; border-bottom: 1px solid #cbd5e1; padding: 10px 8px; }
    td { padding: 12px 8px; border-bottom: 1px solid #e2e8f0; font-size: 13px; }
    .right { text-align: right; }
    .totals { margin-left: auto; width: 320px; font-size: 13px; }
    .totals-row { display: flex; justify-content: space-between; padding: 6px 0; }
    .discount { color: #15803d; font-weight: 600; }
    .totals-total { font-size: 18px; font-weight: 800; border-top: 2px solid #0f172a; padding-top: 10px; margin-top: 8px; }
    .footer { margin-top: 40px; padding-top: 16px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b; text-align: center; }
    @media print { body { padding: 20px; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">Techmine CRM</div>
      <div style="font-size:12px;color:#64748b;margin-top:4px;">WhatsApp Business API &amp; Enterprise Automation Platform</div>
    </div>
    <div style="text-align:right;">
      <div style="font-size:20px;font-weight:800;">TAX INVOICE</div>
      <div style="font-size:13px;color:#334155;font-family:monospace;margin-top:4px;">${invNo}</div>
      <div style="margin-top:6px;"><span class="badge">${safeStatus}</span></div>
    </div>
  </div>

  <div class="meta">
    <div>
      <div class="label">Billed To</div>
      <div style="font-weight:700;font-size:14px;">${safeCustomerName}</div>
      ${safeCustomerEmail ? `<div style="color:#475569;margin-top:2px;">${safeCustomerEmail}</div>` : ""}
    </div>
    <div style="text-align:right;">
      <div class="label">Payment &amp; Billing Reference</div>
      <div>Invoice Date: <strong>${dateStr}</strong></div>
      ${safeDurationLabel ? `<div>Duration: <strong>${safeDurationLabel}</strong></div>` : ""}
      ${safeOrderId ? `<div>Order ID: <code>${safeOrderId}</code></div>` : ""}
      ${safePaymentId ? `<div>Payment ID: <code>${safePaymentId}</code></div>` : ""}
    </div>
  </div>

  ${
    periodStr
      ? `<div class="period-banner">
          <span><strong>Subscription Active Period:</strong> ${periodStr}</span>
          ${safeDurationLabel ? `<span><strong>Term:</strong> ${safeDurationLabel}</span>` : ""}
        </div>`
      : ""
  }

  <table>
    <thead>
      <tr>
        <th>Item Description</th>
        <th>Duration</th>
        <th class="right">Gross Amount (INR)</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>
          <strong>${safeDescription}</strong>
          ${safeCouponCode ? `<div style="font-size:11px;color:#15803d;margin-top:2px;">Promo Coupon Applied: ${safeCouponCode}</div>` : ""}
        </td>
        <td>${safeDurationLabel || "One-time"}</td>
        <td class="right">₹${gross.toFixed(2)}</td>
      </tr>
    </tbody>
  </table>

  <div class="totals">
    <div class="totals-row"><span>Gross Plan Total</span><span>₹${gross.toFixed(2)}</span></div>
    ${
      durationDiscount > 0
        ? `<div class="totals-row discount"><span>Duration Discount (${Number(tx.durationDiscountPercent || 0)}%)</span><span>-₹${durationDiscount.toFixed(2)}</span></div>`
        : ""
    }
    ${
      couponDiscount > 0
        ? `<div class="totals-row discount"><span>Coupon Discount ${safeCouponCode ? `(${safeCouponCode})` : ""}</span><span>-₹${couponDiscount.toFixed(2)}</span></div>`
        : totalDiscount > 0 && durationDiscount === 0
          ? `<div class="totals-row discount"><span>Discount ${safeCouponCode ? `(${safeCouponCode})` : ""}</span><span>-₹${totalDiscount.toFixed(2)}</span></div>`
          : ""
    }
    <div class="totals-row"><span>Taxable Subtotal</span><span>₹${subtotal.toFixed(2)}</span></div>
    ${gst > 0 ? `<div class="totals-row"><span>GST (18%)</span><span>₹${gst.toFixed(2)}</span></div>` : ""}
    <div class="totals-row totals-total"><span>Total Paid</span><span>₹${tx.amount.toFixed(2)}</span></div>
  </div>

  <div class="footer">
    Verified via Razorpay Secure Checkout • Cryptographically Signed Record • Computer-generated Tax Invoice (No physical signature required)
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`);
  win.document.close();
}

interface TransactionHistoryProps {
  transactions: Transaction[];
}

export function TransactionHistory({ transactions }: TransactionHistoryProps) {
  const [filter, setFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [selectedInvoice, setSelectedInvoice] = useState<Transaction | null>(null);
  const itemsPerPage = 10;

  const filteredTransactions = transactions.filter((tx) =>
    filter === "all" ? true : tx.type === filter
  );

  const totalPages = Math.ceil(filteredTransactions.length / itemsPerPage);
  const currentTransactions = filteredTransactions.slice(
    (page - 1) * itemsPerPage,
    page * itemsPerPage
  );

  return (
    <>
      <Card className="border-0 shadow-none">
        <CardHeader>
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <CardTitle>Billing History &amp; Tax Invoices</CardTitle>
              <CardDescription>
                View all subscription periods, discounts, and download official tax invoices
              </CardDescription>
            </div>
            <Select value={filter} onValueChange={(val) => { setFilter(val ?? "all"); setPage(1); }}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Filter by type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Transactions</SelectItem>
                <SelectItem value="credit">Wallet Credits</SelectItem>
                <SelectItem value="debit">Plans &amp; Debits</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {currentTransactions.length > 0 ? (
            <>
              <div className="rounded-md border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Invoice &amp; Date</TableHead>
                      <TableHead>Plan / Description</TableHead>
                      <TableHead>Active Period</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead className="text-right">Invoice</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {currentTransactions.map((tx) => (
                      <TableRow key={tx.id}>
                        <TableCell className="whitespace-nowrap">
                          <div className="font-mono text-xs font-bold text-slate-900">
                            {tx.invoiceNumber || `INV-${tx.id.slice(0, 6).toUpperCase()}`}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {formatDateSafe(tx.created_at, "dd MMM yyyy")}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-sm">{tx.description}</div>
                          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                            {tx.durationLabel && (
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-blue-50 text-blue-700 border-blue-200">
                                {tx.durationLabel}
                              </Badge>
                            )}
                            {tx.durationDiscountPercent ? (
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-emerald-50 text-emerald-700 border-emerald-200">
                                {tx.durationDiscountPercent}% Off
                              </Badge>
                            ) : null}
                            {tx.paymentId && (
                              <span className="text-[11px] text-muted-foreground font-mono">
                                {tx.paymentId}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs">
                          {tx.periodStart && tx.periodEnd ? (
                            <div className="flex items-center gap-1.5 text-slate-700">
                              <Calendar className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                              <span>
                                {formatDateSafe(tx.periodStart)} → <strong>{formatDateSafe(tx.periodEnd)}</strong>
                              </span>
                            </div>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              tx.status === "success"
                                ? "default"
                                : tx.status === "failed"
                                  ? "destructive"
                                  : "secondary"
                            }
                            className={tx.status === "success" ? "bg-emerald-600 hover:bg-emerald-700" : ""}
                          >
                            {tx.type === "credit" ? (
                              <ArrowDownRight className="mr-1 h-3 w-3" />
                            ) : (
                              <ArrowUpRight className="mr-1 h-3 w-3" />
                            )}
                            {tx.status}
                          </Badge>
                        </TableCell>
                        <TableCell className={`text-right font-bold whitespace-nowrap ${tx.type === "credit" ? "text-emerald-600" : ""}`}>
                          {tx.type === "credit" ? "+" : ""}₹{tx.amount.toFixed(2)}
                        </TableCell>
                        <TableCell className="text-right">
                          {tx.status === "success" ? (
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-8 gap-1.5"
                              onClick={() => setSelectedInvoice(tx)}
                            >
                              <FileText className="h-3.5 w-3.5" />
                              <span>View Bill</span>
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-end space-x-2 mt-4">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page === 1}
                  >
                    Previous
                  </Button>
                  <div className="text-sm text-muted-foreground">
                    Page {page} of {totalPages}
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page === totalPages}
                  >
                    Next
                  </Button>
                </div>
              )}
            </>
          ) : (
            <div className="text-center py-8 text-muted-foreground">
              No transactions or invoices found yet.
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={Boolean(selectedInvoice)} onOpenChange={(open) => !open && setSelectedInvoice(null)}>
        <DialogContent className="sm:max-w-lg">
          {selectedInvoice && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center justify-between pr-6">
                  <span className="flex items-center gap-2">
                    <ShieldCheck className="h-5 w-5 text-blue-700" />
                    Tax Invoice
                  </span>
                  <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">
                    {selectedInvoice.status.toUpperCase()}
                  </Badge>
                </DialogTitle>
                <DialogDescription>
                  {selectedInvoice.invoiceNumber || `INV-${selectedInvoice.id.slice(0, 8).toUpperCase()}`} •{" "}
                  {formatDateSafe(selectedInvoice.created_at, "dd MMM yyyy, hh:mm a")}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 text-sm py-2">
                <div className="grid grid-cols-2 gap-3 rounded-lg bg-muted/40 p-3 border">
                  <div>
                    <div className="text-xs text-muted-foreground uppercase">Billed To</div>
                    <div className="font-semibold">{selectedInvoice.customerName || "Customer"}</div>
                    {selectedInvoice.customerEmail && (
                      <div className="text-xs text-muted-foreground">{selectedInvoice.customerEmail}</div>
                    )}
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-muted-foreground uppercase">Payment Ref</div>
                    {selectedInvoice.orderId && (
                      <div className="text-xs font-mono truncate">{selectedInvoice.orderId}</div>
                    )}
                    {selectedInvoice.paymentId && (
                      <div className="text-xs font-mono text-muted-foreground truncate">
                        {selectedInvoice.paymentId}
                      </div>
                    )}
                  </div>
                </div>

                {selectedInvoice.periodStart && selectedInvoice.periodEnd && (
                  <div className="flex items-center justify-between rounded-lg bg-blue-50 border border-blue-200 px-3 py-2 text-xs text-blue-900">
                    <span className="font-semibold flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5" />
                      Active Period
                    </span>
                    <span className="font-bold">
                      {formatDateSafe(selectedInvoice.periodStart)} — {formatDateSafe(selectedInvoice.periodEnd)}
                    </span>
                  </div>
                )}

                <div className="rounded-lg border p-3 space-y-2">
                  <div className="flex justify-between font-medium">
                    <span>{selectedInvoice.description}</span>
                    <span>
                      ₹{(selectedInvoice.grossAmount ?? ((selectedInvoice.subtotal ?? selectedInvoice.amount) + (selectedInvoice.discountAmount ?? 0))).toFixed(2)}
                    </span>
                  </div>
                  {selectedInvoice.durationDiscountAmount ? (
                    <div className="flex justify-between text-emerald-600 text-xs">
                      <span>Duration Savings ({selectedInvoice.durationDiscountPercent || 0}% OFF)</span>
                      <span>-₹{selectedInvoice.durationDiscountAmount.toFixed(2)}</span>
                    </div>
                  ) : null}
                  {selectedInvoice.couponDiscountAmount ? (
                    <div className="flex justify-between text-emerald-600 text-xs">
                      <span>Coupon Discount {selectedInvoice.couponCode ? `(${selectedInvoice.couponCode})` : ""}</span>
                      <span>-₹{selectedInvoice.couponDiscountAmount.toFixed(2)}</span>
                    </div>
                  ) : selectedInvoice.discountAmount && !selectedInvoice.durationDiscountAmount ? (
                    <div className="flex justify-between text-emerald-600 text-xs">
                      <span>Discount {selectedInvoice.couponCode ? `(${selectedInvoice.couponCode})` : ""}</span>
                      <span>-₹{selectedInvoice.discountAmount.toFixed(2)}</span>
                    </div>
                  ) : null}
                  <div className="flex justify-between text-muted-foreground text-xs">
                    <span>Taxable Subtotal</span>
                    <span>₹{(selectedInvoice.subtotal ?? selectedInvoice.amount).toFixed(2)}</span>
                  </div>
                  {selectedInvoice.gstAmount ? (
                    <div className="flex justify-between text-muted-foreground text-xs">
                      <span>GST (18%)</span>
                      <span>₹{selectedInvoice.gstAmount.toFixed(2)}</span>
                    </div>
                  ) : null}
                  <div className="flex justify-between font-bold text-base border-t pt-2">
                    <span>Total Paid</span>
                    <span>₹{selectedInvoice.amount.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setSelectedInvoice(null)}>
                  Close
                </Button>
                <Button
                  onClick={() => openPrintableInvoice(selectedInvoice)}
                  className="gap-2 bg-blue-800 hover:bg-blue-900 text-white"
                >
                  <Printer className="h-4 w-4" />
                  <span>Print / Download PDF</span>
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
