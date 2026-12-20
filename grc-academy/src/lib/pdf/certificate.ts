import "server-only";
import QRCode from "qrcode";
import { degrees, rgb } from "pdf-lib";
import { formatDate } from "@/lib/format";
import type { Certificate } from "@/lib/queries/certificates";
import { formatScore } from "@/lib/validation/questions";
import { CERTIFICATE_DISCLAIMER, verificationUrl } from "./certificate-text";
import { centered, clean, COLORS, fit, newDocument, wrap } from "./document";


/** A4 landscape certificate with the verification reference and a QR code to /verify. */
export async function certificatePdf(c: Certificate, appUrl: string): Promise<Uint8Array> {
  const { doc, fonts } = await newDocument(`Certificate ${c.certificateNo}`);
  doc.setSubject(`${c.trainingTitle} — ${c.holderName}`);
  const page = doc.addPage([841.89, 595.28]);
  const W = page.getWidth();
  const H = page.getHeight();

  // Frame.
  page.drawRectangle({ x: 18, y: 18, width: W - 36, height: H - 36, borderColor: COLORS.navy, borderWidth: 3 });
  page.drawRectangle({ x: 28, y: 28, width: W - 56, height: H - 56, borderColor: COLORS.line, borderWidth: 1 });

  if (c.status === "revoked") {
    page.drawText("REVOKED", { x: W / 2 - 190, y: H / 2 - 60, size: 110, font: fonts.bold, color: COLORS.danger, opacity: 0.15, rotate: degrees(20) });
  }

  let y = H - 92;
  centered(page, "GRC ACADEMY", y, fonts.bold, 11, COLORS.blue);
  y -= 44;
  centered(page, "Certificate of Completion", y, fonts.bold, 30, COLORS.navy);
  y -= 36;
  centered(page, "This is to certify that", y, fonts.regular, 12, COLORS.muted);
  y -= 40;
  centered(page, c.holderName, y, fonts.bold, 26, COLORS.ink);
  page.drawLine({ start: { x: W / 2 - 180, y: y - 10 }, end: { x: W / 2 + 180, y: y - 10 }, thickness: 0.75, color: COLORS.line });
  y -= 38;
  centered(page, `of ${c.organizationName}`, y, fonts.regular, 12, COLORS.muted);
  y -= 30;
  centered(page, "has successfully completed the awareness training", y, fonts.regular, 12, COLORS.muted);
  y -= 30;
  for (const line of wrap(c.trainingTitle, fonts.bold, 17, W - 220).slice(0, 2)) {
    centered(page, line, y, fonts.bold, 17, COLORS.navy);
    y -= 22;
  }
  if (c.frameworkName) {
    centered(page, `${c.frameworkName}${c.frameworkVersion ? ` (${c.frameworkVersion})` : ""}`, y, fonts.regular, 11, COLORS.ink);
    y -= 18;
  }
  const facts = [`Completed ${formatDate(c.completedAt)}`];
  if (c.scorePercent !== null) facts.push(`Assessment score ${formatScore(c.scorePercent)}${c.passPercentage ? ` (pass mark ${c.passPercentage}%)` : ""}`);
  centered(page, facts.join("   ·   "), y - 4, fonts.regular, 10, COLORS.muted);

  // Footer: reference, issue date and QR code.
  const verify = verificationUrl(appUrl, c.certificateNo);
  const qr = await doc.embedPng(await QRCode.toBuffer(verify, { errorCorrectionLevel: "M", margin: 1, width: 240, color: { dark: "#0f1c33", light: "#ffffff" } }));
  const qrSize = 74;
  page.drawImage(qr, { x: W - 48 - qrSize, y: 74, width: qrSize, height: qrSize });

  const left = 56;
  page.drawText("Certificate ID", { x: left, y: 132, size: 8, font: fonts.regular, color: COLORS.muted });
  page.drawText(c.certificateNo, { x: left, y: 116, size: 13, font: fonts.bold, color: COLORS.ink });
  page.drawText(`Issued ${formatDate(c.issuedAt)}`, { x: left, y: 100, size: 9, font: fonts.regular, color: COLORS.muted });
  page.drawText(fit(`Verify at ${verify}`, fonts.regular, 8, W - 260), { x: left, y: 84, size: 8, font: fonts.regular, color: COLORS.blue });

  const disclaimer = wrap(CERTIFICATE_DISCLAIMER, fonts.regular, 7, W - 240);
  disclaimer.forEach((l, i) => page.drawText(l, { x: left, y: 60 - i * 9, size: 7, font: fonts.regular, color: COLORS.muted }));
  page.drawText(clean("Scan to verify"), { x: W - 48 - qrSize + 10, y: 62, size: 7, font: fonts.regular, color: rgb(0.392, 0.443, 0.522) });

  return doc.save();
}
