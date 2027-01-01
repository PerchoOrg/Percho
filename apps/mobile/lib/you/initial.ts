/** "Qiao Xue" → "QX": an agent without a photo, in the You tab's corner and on their card. */
export function nameInitials(name: string): string {
	return (
		name
			.split(/\s+/)
			.map((w) => w[0] ?? "")
			.join("")
			.slice(0, 2)
			.toUpperCase() || "•"
	);
}
