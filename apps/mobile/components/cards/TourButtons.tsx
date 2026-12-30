/**
 * "Ask us to make a video tour" and "Make it yourself" (phase1554), on the
 * photographs of a place with no film and under its name on its Explore page —
 * one pair, in the colours of where it stands. A city and a metro area have
 * the first alone. What they do is `lib/place/tour-ask.ts`.
 *
 * In the deck a press never reaches a button (`lib/gesture/tap-slot.ts`): the
 * card hands over `arm`, and the feed answers the tap.
 */
import { Pressable, StyleSheet, View } from "react-native";
import { useIsAgent } from "../../hooks/use-is-agent";
import { type TourPlace, askForTour, makeTour } from "../../lib/place/tour-ask";
import { useTourCardsStore } from "../../state/tour-cards";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";
import { ASK_TOUR_TAP_TARGET, MAKE_TOUR_TAP_TARGET } from "./tap-targets";

export function TourButtons({
	place,
	onCard = false,
	arm,
}: {
	place: TourPlace;
	/** Over a photograph: white, and glass. On a page: green, and an outline. */
	onCard?: boolean;
	arm?: ((target: string) => () => void) | undefined;
}) {
	const asked = useTourCardsStore((s) => s.asked[place.path] === true);
	const isAgent = useIsAgent();
	return (
		<View style={styles.row}>
			<Pressable
				{...(arm
					? { onTouchStart: arm(ASK_TOUR_TAP_TARGET) }
					: { onPress: () => void askForTour(place) })}
				disabled={asked && !arm}
				accessibilityRole="button"
				accessibilityState={{ disabled: asked }}
				style={({ pressed }) => [
					styles.btn,
					styles.ask,
					onCard ? styles.askOnCard : styles.askOnPage,
					asked && (onCard ? styles.askedOnCard : styles.askedOnPage),
					pressed && styles.pressed,
				]}
			>
				<Text
					style={[
						styles.label,
						{ color: asked ? colors.ink2 : onCard ? colors.cta : "#FFFFFF" },
					]}
					numberOfLines={1}
					adjustsFontSizeToFit
					minimumFontScale={0.75}
				>
					{asked ? "Asked ✓" : "Ask us to make a video tour"}
				</Text>
			</Pressable>
			{place.communityId ? (
				<Pressable
					{...(arm
						? { onTouchStart: arm(MAKE_TOUR_TAP_TARGET) }
						: { onPress: () => makeTour(place, isAgent) })}
					accessibilityRole="button"
					style={({ pressed }) => [
						styles.btn,
						onCard ? styles.makeOnCard : styles.makeOnPage,
						pressed && styles.pressed,
					]}
				>
					<Text
						style={[styles.label, { color: onCard ? "#FFFFFF" : colors.cta }]}
						numberOfLines={1}
						adjustsFontSizeToFit
						minimumFontScale={0.75}
					>
						Make it yourself
					</Text>
				</Pressable>
			) : null}
		</View>
	);
}

const styles = StyleSheet.create({
	row: { flexDirection: "row", gap: 8 },
	btn: {
		flex: 1,
		height: 40,
		borderRadius: radii.pill,
		paddingHorizontal: 12,
		alignItems: "center",
		justifyContent: "center",
	},
	ask: { flex: 1.5 },
	askOnCard: { backgroundColor: "#FFFFFF" },
	askedOnCard: { backgroundColor: "rgba(255,255,255,0.8)" },
	askOnPage: { backgroundColor: colors.cta },
	askedOnPage: { backgroundColor: colors.border },
	makeOnCard: {
		borderWidth: 1.5,
		borderColor: "rgba(255,255,255,0.85)",
		backgroundColor: "rgba(0,0,0,0.28)",
	},
	makeOnPage: { borderWidth: 1.5, borderColor: colors.cta },
	pressed: { opacity: 0.7 },
	label: { ...textStyles.footnote, fontWeight: "600" },
});
