import { exportCatalogueItemsCsv } from "../../actions";

export async function GET() {
  const csv = await exportCatalogueItemsCsv();
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": 'attachment; filename="catalogue-items.csv"',
    },
  });
}
