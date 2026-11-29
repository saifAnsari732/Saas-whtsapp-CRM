"use client";

import { useState } from "react";
import { format } from "date-fns";
import { ArrowDownRight, ArrowUpRight, FileText, Printer } from "lucide-react";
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
  billingCycle?: string;
  subtotal?: number;
  discountAmount?: number;
  gstAmount?: number;
  couponCode?: string;
  customerName?: string;
  customerEmail?: string;
};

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

  const handlePrintInvoice = (tx: Transaction) => {
    const subtotal = tx.subtotal ?? tx.amount;
    const gst = tx.gstAmount ?? 0;
    const discount = tx.discountAmount ?? 0;
    const invNo = tx.invoiceNumber || `INV-${tx.id.slice(0, 8).toUpperCase()}`;
    const dateStr = format(new Date(tx.created_at), "dd MMM yyyy, hh:mm a");

    const win = window.open("", "_blank", "width=800,height=900");
    if (!win) return;

    win.document.write(`<!doctype html>
<html>
<head>
  <title>Invoice ${invNo}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; padding: 40px; max-width: 720px; margin: 0 auto; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #e2e8f0; padding-bottom: 20px; margin-bottom: 24px; }
    .brand { font-size: 24px; font-weight: 800; color: #075E54; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; background: #dcfce7; color: #166534; }
    .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 28px; font-size: 14px; }
    .label { color: #64748b; font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
    th { text-align: left; font-size: 12px; text-transform: uppercase; color: #64748b; border-bottom: 1px solid #cbd5e1; padding: 10px 8px; }
    td { padding: 12px 8px; border-bottom: 1px solid #e2e8f0; font-size: 14px; }
    .right { text-align: right; }
    .totals { margin-left: auto; width: 280px; font-size: 14px; }
    .totals-row { display: flex; justify-content: space-between; padding: 6px 0; }
    .totals-total { font-size: 18px; font-weight: 800; border-top: 2px solid #0f172a; padding-top: 10px; margin-top: 6px; }
    .footer { margin-top: 40px; padding-top: 16px; border-top: 1px solid #e2e8f0; font-size: 12px; color: #64748b; text-align: center; }
    @media print { body { padding: 20px; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">ChatFlyr CRM</div>
      <div style="font-size:13px;color:#64748b;margin-top:4px;">WhatsApp Business API & Automation Platform</div>
    </div>
    <div style="text-align:right;">
      <div style="font-size:20px;font-weight:700;">TAX INVOICE</div>
      <div style="font-size:13px;color:#475569;margin-top:4px;">${invNo}</div>
      <div style="margin-top:6px;"><span class="badge">${tx.status.toUpperCase()}</span></div>
    </div>
  </div>

  <div class="meta">
    <div>
      <div class="label">Billed To</div>
      <div style="font-weight:600;">${tx.customerName || "Customer"}</div>
      ${tx.customerEmail ? `<div style="color:#475569;">${tx.customerEmail}</div>` : ""}
    </div>
    <div style="text-align:right;">
      <div class="label">Payment Details</div>
      <div>Date: <strong>${dateStr}</strong></div>
      ${tx.orderId ? `<div>Order ID: <code>${tx.orderId}</code></div>` : ""}
      ${tx.paymentId ? `<div>Payment ID: <code>${tx.paymentId}</code></div>` : ""}
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Description</th>
        <th class="right">Amount (INR)</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>${tx.description}${tx.couponCode ? ` (Coupon: ${tx.couponCode})` : ""}</td>
        <td class="right">₹${(subtotal + discount).toFixed(2)}</td>
      </tr>
    </tbody>
  </table>

  <div class="totals">
    ${discount > 0 ? `<div class="totals-row"><span>Discount</span><span>-₹${discount.toFixed(2)}</span></div>` : ""}
    <div class="totals-row"><span>Subtotal</span><span>₹${subtotal.toFixed(2)}</span></div>
    ${gst > 0 ? `<div class="totals-row"><span>GST (18%)</span><span>₹${gst.toFixed(2)}</span></div>` : ""}
    <div class="totals-row totals-total"><span>Total Paid</span><span>₹${tx.amount.toFixed(2)}</span></div>
  </div>

  <div class="footer">
    This is a computer-generated invoice and does not require a physical signature.
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`);
    win.document.close();
  };

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <CardTitle>Transaction History</CardTitle>
              <CardDescription>View your recent billing activities and download invoices</CardDescription>
            </div>
            <Select value={filter} onValueChange={(val) => { setFilter(val ?? "all"); setPage(1); }}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Filter by type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Transactions</SelectItem>
                <SelectItem value="credit">Credits</SelectItem>
                <SelectItem value="debit">Debits / Plans</SelectItem>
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
                      <TableHead>Date</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead className="text-right">Invoice</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {currentTransactions.map((tx) => (
                      <TableRow key={tx.id}>
                        <TableCell className="font-medium whitespace-nowrap">
                          {format(new Date(tx.created_at), "MMM dd, yyyy")}
                        </TableCell>
                        <TableCell>
                          <div>{tx.description}</div>
                          {tx.paymentId && (
                            <div className="text-xs text-muted-foreground font-mono">
                              {tx.paymentId}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={tx.type === "credit" ? "text-green-600 bg-green-50" : "text-slate-700 bg-slate-50"}
                          >
                            {tx.type === "credit" ? (
                              <ArrowDownRight className="mr-1 h-3 w-3" />
                            ) : (
                              <ArrowUpRight className="mr-1 h-3 w-3" />
                            )}
                            {tx.type}
                          </Badge>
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
                          >
                            {tx.status}
                          </Badge>
                        </TableCell>
                        <TableCell className={`text-right font-bold ${tx.type === "credit" ? "text-green-600" : ""}`}>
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
                              <span>Invoice</span>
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
              No transactions found.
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
                  <span>Tax Invoice</span>
                  <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">
                    {selectedInvoice.status.toUpperCase()}
                  </Badge>
                </DialogTitle>
                <DialogDescription>
                  {selectedInvoice.invoiceNumber || `INV-${selectedInvoice.id.slice(0, 8).toUpperCase()}`} •{" "}
                  {format(new Date(selectedInvoice.created_at), "dd MMM yyyy, hh:mm a")}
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

                <div className="rounded-lg border p-3 space-y-2">
                  <div className="flex justify-between font-medium">
                    <span>{selectedInvoice.description}</span>
                    <span>
                      ₹{((selectedInvoice.subtotal ?? selectedInvoice.amount) + (selectedInvoice.discountAmount ?? 0)).toFixed(2)}
                    </span>
                  </div>
                  {selectedInvoice.discountAmount ? (
                    <div className="flex justify-between text-emerald-600 text-xs">
                      <span>Discount {selectedInvoice.couponCode ? `(${selectedInvoice.couponCode})` : ""}</span>
                      <span>-₹{selectedInvoice.discountAmount.toFixed(2)}</span>
                    </div>
                  ) : null}
                  <div className="flex justify-between text-muted-foreground text-xs">
                    <span>Subtotal</span>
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
                <Button onClick={() => handlePrintInvoice(selectedInvoice)} className="gap-2">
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
