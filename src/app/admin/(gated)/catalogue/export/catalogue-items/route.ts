import { requireAdmin } from "@/lib/require-admin";
import { exportCatalogueItemsCsv } from "../../actions";

// Route handlers aren't wrapped by the admin layout's role check (that
// only guards the page-rendering tree), so this route re-checks the
// caller itself before calling into the admin/service-role export.
export async function GET() {
  if (!(await requireAdmin())) {
    return new Response("Forbidden", { status: 403 });
  }

  const csv = await exportCatalogueItemsCsv();
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": 'attachment; filename="catalogue-items.csv"',
    },
  });
}
