/**
 * A page that would not draw says so and offers itself again, and the rest of
 * the app stands (phase1614). With nothing to catch it, one bad figure on one
 * page closed the whole app. What broke is filed (`lib/usage/errors.ts`).
 *
 * A navigator's `screenLayout`, one round each screen, inside the screen's
 * language.
 */
import { router } from "expo-router";
import { Component, type ErrorInfo, type ReactElement } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { reportError } from "../lib/usage/errors";
import { colors, radii } from "../theme/tokens";
import { textStyles } from "../theme/typography";
import { ScreenLanguage } from "./ScreenLanguage";
import { Text } from "./Text";

interface ScreenProps {
	route: { name: string };
	children: ReactElement;
}

export function GuardedScreen({ route, children }: ScreenProps) {
	return (
		<ScreenLanguage route={route}>
			<PageGuard route={route}>{children}</PageGuard>
		</ScreenLanguage>
	);
}

class PageGuard extends Component<ScreenProps, { broken: boolean }> {
	override state = { broken: false };

	static getDerivedStateFromError() {
		return { broken: true };
	}

	override componentDidCatch(error: Error, _info: ErrorInfo) {
		reportError(error, { fatal: false, screen: this.props.route.name });
	}

	override render() {
		if (!this.state.broken) return this.props.children;
		return (
			<View style={styles.page}>
				<Text style={styles.words}>
					Something went wrong. Please try again.
				</Text>
				<Pressable
					style={styles.btn}
					onPress={() => this.setState({ broken: false })}
					accessibilityRole="button"
				>
					<Text style={styles.btnTxt}>Try again</Text>
				</Pressable>
				{router.canGoBack() ? (
					<Pressable
						onPress={() => router.back()}
						hitSlop={12}
						accessibilityRole="button"
					>
						<Text style={styles.back}>Back</Text>
					</Pressable>
				) : null}
			</View>
		);
	}
}

const styles = StyleSheet.create({
	page: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
		gap: 18,
		padding: 32,
		backgroundColor: colors.bg,
	},
	words: { ...textStyles.body, color: colors.ink2, textAlign: "center" },
	btn: {
		backgroundColor: colors.cta,
		borderRadius: radii.btn,
		paddingHorizontal: 20,
		paddingVertical: 12,
	},
	btnTxt: { ...textStyles.headline, color: colors.surface },
	back: { ...textStyles.body, color: colors.accent },
});
