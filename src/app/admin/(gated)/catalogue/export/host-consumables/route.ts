import { requireAdmin } from "@/lib/require-admin";
import { exportHostConsumablesCsv } from "../../actions";

export async function GET() {
  if (!(await requireAdmin())) {
    return new Response("Forbidden", { status: 403 });
  }

  const csv = await exportHostConsumablesCsv();
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": 'attachment; filename="host-consumables.csv"',
    },
  });
}
