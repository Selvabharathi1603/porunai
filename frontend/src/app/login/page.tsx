"use client";

import React from "react";
import { useRouter } from "next/navigation";
import WhatsAppOtpAuth from "@/components/client/auth/WhatsAppOtpAuth";

export default function LoginPage() {
  const router = useRouter();

  return (
    <main className="min-h-screen bg-[#081116] text-white flex flex-col items-center justify-center px-4 py-20">
      <div className="mb-8 text-center space-y-2">
        <span className="text-[11px] font-bold uppercase tracking-[0.24em] text-[#F5C724]">
          PORUNAI SPORTS &amp; RECREATION CLUB
        </span>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
          Member &amp; Guest Access
        </h1>
      </div>

      <WhatsAppOtpAuth
        ctaLabel="Continue to Club →"
        onVerified={(user, token) => {
          if (typeof window !== "undefined") {
            window.localStorage.setItem("porunai_user", JSON.stringify(user));
            window.localStorage.setItem("porunai_token", token);
          }
          router.push("/pool");
        }}
      />
    </main>
  );
}
