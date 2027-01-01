/** The drawing core of `qrcode`, without its canvas and PNG writers, which a phone has not. */
declare module "qrcode/lib/core/qrcode" {
	export function create(
		text: string,
		options?: { errorCorrectionLevel?: "L" | "M" | "Q" | "H" },
	): { modules: { size: number; get(row: number, column: number): number } };
}
