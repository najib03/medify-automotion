// import ExcelJS from "exceljs";
// import fs from "node:fs";
// import path from "node:path";

// export type ExcelRow = {
//     timestamp: string;
//     testName: string;
//     status: "PASSED" | "FAILED";
//     url?: string;
//     timeMs?: number;
//     screenshotPath?: string;
//     error?: string;
// };

// export async function writeExcelReport(rows: ExcelRow[], p0: string) {
//     const outDir = path.resolve("reports/excel");
//     fs.mkdirSync(outDir, { recursive: true });

//     const workbook = new ExcelJS.Workbook();
//     const sheet = workbook.addWorksheet("Results");

//     sheet.columns = [
//         { header: "Timestamp", key: "timestamp", width: 24 },
//         { header: "Test Name", key: "testName", width: 50 },
//         { header: "Status", key: "status", width: 12 },
//         { header: "URL", key: "url", width: 45 },
//         { header: "Time (ms)", key: "timeMs", width: 12 },
//         { header: "Screenshot Path", key: "screenshotPath", width: 55 },
//         { header: "Error", key: "error", width: 80 }
//     ];

//     for (const r of rows) sheet.addRow(r);

//     // Header style
//     sheet.getRow(1).font = { bold: true };

//     // Status style
//     sheet.eachRow((row, rowNumber) => {
//         if (rowNumber === 1) return;
//         const statusCell = row.getCell(3);
//         const val = String(statusCell.value ?? "");
//         if (val === "PASSED") statusCell.font = { color: { argb: "FF008000" }, bold: true };
//         if (val === "FAILED") statusCell.font = { color: { argb: "FFB00020" }, bold: true };
//     });

//     const filePath = path.join(outDir, "test-report.xlsx");
//     await workbook.xlsx.writeFile(filePath);
//     return filePath;
// }
import fs from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";

export type ExcelRow = {
  timestamp: string;
  testName: string;
  status: "PASSED" | "FAILED";
  url: string;
  timeMs: number;
  screenshotPath?: string;
  error?: string;
};

export async function writeExcelReport(
  rows: ExcelRow[],
  fileName = "test-report.xlsx"
): Promise<string> {
  const reportDir = path.resolve("reports/excel");
  fs.mkdirSync(reportDir, { recursive: true });

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Test Results");

  sheet.columns = [
    { header: "Timestamp", key: "timestamp", width: 22 },
    { header: "Test Name", key: "testName", width: 45 },
    { header: "Status", key: "status", width: 12 },
    { header: "URL", key: "url", width: 35 },
    { header: "Duration (ms)", key: "timeMs", width: 15 },
    { header: "Screenshot", key: "screenshotPath", width: 45 },
    { header: "Error / Bug Detail", key: "error", width: 60 },
  ];

  // 🔴 PENTING: JANGAN FILTER STATUS
  for (const r of rows) {
    const row = sheet.addRow(r);

    // Coloring for QA visibility
    if (r.status === "PASSED") {
      row.getCell("status").fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFCCFFCC" }, // light green
      };
    }

    if (r.status === "FAILED") {
      row.getCell("status").fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFFFCCCC" }, // light red
      };
    }
  }

  sheet.getRow(1).font = { bold: true };

  const filePath = path.join(reportDir, fileName);
  await workbook.xlsx.writeFile(filePath);

  return filePath;
}
