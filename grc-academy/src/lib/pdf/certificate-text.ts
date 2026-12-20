/** Statement printed on every certificate and the verification page: what it does and does not mean. */
export const CERTIFICATE_DISCLAIMER =
  "This certificate confirms completion of internal awareness training. It is not a certification of conformity to any standard or law, and it is not issued by any standards body or regulator.";

export function verificationUrl(appUrl: string, certificateNo: string): string {
  return `${appUrl.replace(/\/$/, "")}/verify?ref=${encodeURIComponent(certificateNo)}`;
}
