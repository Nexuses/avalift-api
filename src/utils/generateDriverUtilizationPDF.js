const fs = require("fs");
const path = require("path");
const { PDFDocument, rgb, StandardFonts } = require("pdf-lib");
const { S3Client } = require("@aws-sdk/client-s3");
const { Upload } = require("@aws-sdk/lib-storage");
require("dotenv").config();

const s3 = new S3Client({
  region: process.env.AWS_REGION,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
});

const truncateText = (text, maxLength) => {
  const value = String(text ?? "");
  return value.length > maxLength ? value.substring(0, maxLength - 3) + "..." : value;
};

async function uploadPdfToS3(pdfBuffer, fileName) {
  const bucketName = process.env.S3_BUCKET;
  if (!bucketName) {
    throw new Error("S3_BUCKET environment variable is missing or empty.");
  }

  const params = {
    Bucket: bucketName,
    Key: `invoices/${fileName}`,
    Body: pdfBuffer,
    ContentType: "application/pdf",
  };

  const upload = new Upload({
    client: s3,
    params,
  });

  const uploadResult = await upload.done();
  return uploadResult.Location;
}

/**
 * Build chauffeur-wise utilization rows from rideAmountMap.
 */
function buildChauffeurSummary(rideAmountMap = {}) {
  const byChauffeur = {};

  for (const [rideId, ride] of Object.entries(rideAmountMap)) {
    const key = ride.chauffeur_id ? String(ride.chauffeur_id) : "unassigned";
    if (!byChauffeur[key]) {
      byChauffeur[key] = {
        chauffeur_id: ride.chauffeur_id || null,
        chauffeur_name: ride.chauffeur_name || "Unassigned",
        ride_count: 0,
        total_duration_minutes: 0,
        total_amount: 0,
        rides: [],
      };
    }
    byChauffeur[key].ride_count += 1;
    byChauffeur[key].total_duration_minutes += Number(ride.duration_minutes || 0);
    byChauffeur[key].total_amount += Number(ride.amount || 0);
    byChauffeur[key].rides.push({
      ride_id: rideId,
      date: ride.date || "N/A",
      rate_type: ride.rate_type || "N/A",
      duration_minutes: Number(ride.duration_minutes || 0),
      amount: Number(ride.amount || 0),
      pickup: ride.pickup || "N/A",
      drop: ride.drop || "N/A",
      vehicle_id: ride.vehicle_id || "N/A",
    });
  }

  return Object.values(byChauffeur).sort((a, b) =>
    String(a.chauffeur_name).localeCompare(String(b.chauffeur_name))
  );
}

const generateDriverUtilizationPDF = async (reportData) => {
  try {
    const {
      invoice_number,
      organization_id,
      organization_name,
      start_date,
      end_date,
      rideAmountMap,
      address,
      contact_email,
      contact_number,
    } = reportData;

    const chauffeurSummaries = buildChauffeurSummary(rideAmountMap);
    const totalRides = Object.keys(rideAmountMap || {}).length;
    const totalDuration = chauffeurSummaries.reduce(
      (sum, c) => sum + c.total_duration_minutes,
      0
    );
    const totalAmount = chauffeurSummaries.reduce(
      (sum, c) => sum + c.total_amount,
      0
    );

    const pdfDoc = await PDFDocument.create();
    let page = pdfDoc.addPage([595, 842]);
    const { width, height } = page.getSize();
    let yPosition = height - 50;

    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    const ensureSpace = (needed = 40) => {
      if (yPosition < needed) {
        page = pdfDoc.addPage([595, 842]);
        yPosition = height - 50;
      }
    };

    try {
      const logoImageBytes = fs.readFileSync(
        path.join(__dirname, "../assets/avalift_logo.png")
      );
      const logoImage = await pdfDoc.embedPng(logoImageBytes);
      const logoDims = logoImage.scale(0.12);
      page.drawImage(logoImage, {
        x: 50,
        y: yPosition - logoDims.height + 20,
        width: logoDims.width,
        height: logoDims.height,
      });
    } catch {
      // Logo is optional for this report
    }

    page.drawText("Driver Utilization Report", {
      x: 180,
      y: yPosition,
      size: 16,
      font: boldFont,
      color: rgb(0.0157, 0.1294, 0.2863),
    });
    yPosition -= 30;

    const headerLines = [
      `Invoice: ${invoice_number}`,
      `Organization: ${organization_name} (ID: ${organization_id})`,
      `Billing Period: ${new Date(start_date).toLocaleDateString()} - ${new Date(end_date).toLocaleDateString()}`,
      `Contact: ${contact_number || "N/A"} | ${contact_email || "N/A"}`,
      `Address: ${address || "N/A"}`,
    ];

    for (const line of headerLines) {
      page.drawText(truncateText(line, 90), {
        x: 50,
        y: yPosition,
        size: 10,
        font,
      });
      yPosition -= 14;
    }

    yPosition -= 6;
    page.drawLine({
      start: { x: 50, y: yPosition },
      end: { x: width - 50, y: yPosition },
      thickness: 1,
      color: rgb(0.7, 0.7, 0.7),
    });
    yPosition -= 18;

    page.drawText("Summary", {
      x: 50,
      y: yPosition,
      size: 12,
      font: boldFont,
    });
    yPosition -= 16;

    const summaryLines = [
      `Total chauffeurs: ${chauffeurSummaries.length}`,
      `Total rides: ${totalRides}`,
      `Total duration (minutes): ${totalDuration}`,
      `Total amount (AED): ${totalAmount.toFixed(2)}`,
    ];
    for (const line of summaryLines) {
      page.drawText(line, { x: 50, y: yPosition, size: 10, font });
      yPosition -= 14;
    }

    yPosition -= 10;

    for (const chauffeur of chauffeurSummaries) {
      ensureSpace(80);
      page.drawText(
        truncateText(
          `${chauffeur.chauffeur_name}${chauffeur.chauffeur_id ? ` (#${chauffeur.chauffeur_id})` : ""}`,
          70
        ),
        { x: 50, y: yPosition, size: 11, font: boldFont }
      );
      yPosition -= 14;

      page.drawText(
        `Rides: ${chauffeur.ride_count} | Duration: ${chauffeur.total_duration_minutes} min | Amount: AED ${chauffeur.total_amount.toFixed(2)} | Utilization share: ${
          totalDuration > 0
            ? ((chauffeur.total_duration_minutes / totalDuration) * 100).toFixed(1)
            : "0.0"
        }%`,
        { x: 50, y: yPosition, size: 9, font }
      );
      yPosition -= 16;

      // Ride detail header
      ensureSpace(30);
      const headers = ["Ride ID", "Date", "Type", "Mins", "Amount"];
      const cols = [50, 160, 240, 340, 400];
      headers.forEach((h, i) => {
        page.drawText(h, { x: cols[i], y: yPosition, size: 9, font: boldFont });
      });
      yPosition -= 12;

      for (const ride of chauffeur.rides) {
        ensureSpace(24);
        const row = [
          truncateText(ride.ride_id, 16),
          truncateText(ride.date, 12),
          truncateText(ride.rate_type, 12),
          String(ride.duration_minutes),
          ride.amount.toFixed(2),
        ];
        row.forEach((cell, i) => {
          page.drawText(cell, { x: cols[i], y: yPosition, size: 8, font });
        });
        yPosition -= 11;
      }

      yPosition -= 10;
    }

    ensureSpace(40);
    page.drawText("Generated automatically with the organization invoice.", {
      x: 50,
      y: yPosition,
      size: 8,
      font,
      color: rgb(0.4, 0.4, 0.4),
    });

    const pdfBytes = await pdfDoc.save();
    return await uploadPdfToS3(
      pdfBytes,
      `utilization_${invoice_number}.pdf`
    );
  } catch (error) {
    console.error("Error generating driver utilization PDF:", error);
    throw error;
  }
};

module.exports = {
  generateDriverUtilizationPDF,
  buildChauffeurSummary,
};
