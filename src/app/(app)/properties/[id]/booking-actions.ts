"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function createBooking(propertyId: string, formData: FormData) {
  const guestName = (formData.get("guest_name") as string)?.trim();
  const arrivalAt = formData.get("arrival_at") as string;
  const departureAt = formData.get("departure_at") as string;

  if (!guestName || !arrivalAt || !departureAt) {
    redirect(
      `/properties/${propertyId}?error=${encodeURIComponent(
        "Guest name, arrival, and departure are all required.",
      )}`,
    );
  }

  const supabase = await createClient();

  const { data: booking, error } = await supabase
    .from("bookings")
    .insert({
      property_id: propertyId,
      guest_name: guestName,
      arrival_at: arrivalAt,
      departure_at: departureAt,
    })
    .select("id")
    .single();

  if (error || !booking) {
    redirect(
      `/properties/${propertyId}?error=${encodeURIComponent(
        error?.message ?? "Could not create booking.",
      )}`,
    );
  }

  const { data: templates } = await supabase
    .from("checklist_templates")
    .select("id")
    .eq("property_id", propertyId);

  if (templates && templates.length > 0) {
    await supabase.from("task_runs").insert(
      templates.map((t) => ({
        booking_id: booking.id,
        checklist_template_id: t.id,
      })),
    );
  }

  const { data: activeVendors } = await supabase
    .from("property_vendors")
    .select("account_id")
    .eq("property_id", propertyId)
    .eq("active", true);

  await supabase.from("visits").insert({
    property_id: propertyId,
    booking_id: booking.id,
    scheduled_for: arrivalAt,
    fulfiller_id:
      activeVendors?.length === 1 ? activeVendors[0].account_id : null,
  });

  revalidatePath(`/properties/${propertyId}`);
}

export async function reassignVisitFulfiller(
  propertyId: string,
  visitId: string,
  formData: FormData,
) {
  const fulfillerId = (formData.get("fulfiller_id") as string) || null;

  const supabase = await createClient();
  await supabase
    .from("visits")
    .update({ fulfiller_id: fulfillerId })
    .eq("id", visitId);

  revalidatePath(`/properties/${propertyId}`);
}
