import { exportPackagesCsv } from "../../actions";

export async function GET() {
  const csv = await exportPackagesCsv();
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": 'attachment; filename="packages.csv"',
    },
  });
}
