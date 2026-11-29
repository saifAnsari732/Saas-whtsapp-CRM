"use client";

import { useEffect, useRef, useState } from "react";
import Script from "next/script";
import { toast } from "sonner";

declare global {
  interface Window {
    Razorpay: any;
  }
}

interface RazorpayCheckoutProps {
  orderId: string;
  amount: number;
  currency: string;
  onSuccess: (paymentId: string, signature: string) => void;
  onClose: () => void;
  keyId: string;
}

export function RazorpayCheckout({
  orderId,
  amount,
  currency,
  onSuccess,
  onClose,
  keyId,
}: RazorpayCheckoutProps) {
  const [isLoaded, setIsLoaded] = useState(false);
  const onSuccessRef = useRef(onSuccess);
  const onCloseRef = useRef(onClose);
  const openedOrderRef = useRef<string | null>(null);

  useEffect(() => {
    onSuccessRef.current = onSuccess;
    onCloseRef.current = onClose;
  }, [onSuccess, onClose]);

  useEffect(() => {
    if (typeof window !== "undefined" && window.Razorpay) {
      setIsLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!isLoaded || !orderId || openedOrderRef.current === orderId) {
      return;
    }

    const activeKey = keyId || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
    if (!activeKey) {
      toast.error("Razorpay Key ID is not configured.");
      onCloseRef.current();
      return;
    }

    openedOrderRef.current = orderId;

    const options = {
      key: activeKey,
      amount: Math.round(amount * 100), // convert to paise
      currency: currency || "INR",
      name: "Techmine CRM",
      description: "WhatsApp CRM Subscription & Messaging",
      order_id: orderId,
      handler: function (response: any) {
        if (response.razorpay_payment_id && response.razorpay_signature) {
          onSuccessRef.current(
            response.razorpay_payment_id,
            response.razorpay_signature
          );
        } else {
          console.error("Incomplete response from Razorpay checkout", response);
          onCloseRef.current();
        }
      },
      modal: {
        ondismiss: function () {
          onCloseRef.current();
        },
      },
      theme: {
        color: "#075E54",
      },
    };

    try {
      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", function (response: any) {
        console.error("Razorpay payment failed:", response.error);
        toast.error(response.error?.description || "Razorpay payment failed.");
        onCloseRef.current();
      });
      rzp.open();
    } catch (err) {
      console.error("Error opening Razorpay checkout modal:", err);
      toast.error("Could not open Razorpay checkout.");
      onCloseRef.current();
    }
  }, [isLoaded, orderId, amount, currency, keyId]);

  return (
    <>
      <Script
        src="https://checkout.razorpay.com/v1/checkout.js"
        strategy="afterInteractive"
        onLoad={() => setIsLoaded(true)}
        onError={() => {
          toast.error("Failed to load Razorpay checkout script.");
          onCloseRef.current();
        }}
      />
    </>
  );
}
