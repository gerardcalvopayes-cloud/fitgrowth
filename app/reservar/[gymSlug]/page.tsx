import type { Metadata } from "next";
import { PublicBooking } from "@/components/calendar/public-booking";

export const metadata: Metadata = { title: "Reservar clase · FitGrowth", robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ gymSlug: string }> }) {
  const { gymSlug } = await params;
  return <PublicBooking slug={gymSlug} />;
}
