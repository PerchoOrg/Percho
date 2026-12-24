/**
 * The card's top-right control (phase175, owner pick "H1").
 *
 * ── What this replaces and why ──────────────────────────────────────────────
 *
 * The feed had no way to mute a playing tour until phase140 put one back next
 * to the bookmark. Two round discs drew the owner's objection — 「右上两个
 * button 很奇怪」 — so the two controls became ONE object. That capsule
 * shipped, and on device it read wrong for two reasons the demo frames at
 * `percho.co/demos/card-corner-v2` isolate (H0 is a replica of it):
 *
 *   1. **Two sizes of white on one row.** The capsule was 37pt tall next to a
 *      ~26pt LISTING badge — same material, same 12pt inset, different height.
 *      The mismatch reads before either glyph does. So the control is now the
 *      badge's twin: `CORNER_HEIGHT` is the badge's own height and the fill is
 *      the badge's own `rgba(255,255,255,0.92)`.
 *   2. **The glyphs were not glyphs.** Both were built from bordered `View`s at
 *      Lucide geometry, because neither icon font carried a speaker. At 17pt
 *      the speaker's 2.8pt-wide box with a 1.75pt border on each side closed
 *      into a blob, and the bookmark's notch was two rotated bars with a seam.
 *      Real Phosphor glyphs ship now — `soundOn` / `soundOff` / `bookmark` were
 *      added to both weights of the redline subset (2026-09-05), so this file
 *      draws no art at all.
 *
 * The save glyph is `bookmark-simple`, chosen on 2026-09-05 to be
 * `TAB_BAR_GLYPH.saved` — the Saved tab's own drawing — so the control and the
 * tab it saves into were one shape.
 *
 * That is no longer true and the claim is kept here only to date it: phase177
 * shipped the new tab bar the SAME DAY and `TAB_BAR_GLYPH.saved` became a
 * HEART. The bookmark is still right — phase260 made every save control in the
 * app wear it, and `SaveGlyph` argues why the heart cannot be the mark — but
 * the tab is now the one surface that disagrees. Owner's call, since he picked
 * that four-glyph set.
 *
 * ── Both faces carry both controls again (phase174) ─────────────────────────
 *
 * The community card used to carry only the speaker, dropped below the badge's
 * line: its bookmark was removed on 2026-08-20 because the tour video BURNED a
 * place-name pill into that corner and a disc sat on top of it. phase174 moved
 * that label out of the pixels and onto the card, so the corner is free — owner
 * 2026-09-05: "keep the sound and saved button on the top right to be
 * consistent with listing". The `top` prop and its community override went with
 * it; every face puts one object at 12/12.
 *
 * A face with only ONE control is still a plain disc of the same height — that
 * is what a photo-only card (no film to mute) renders.
 *
 * ── Share joins the same object (phase335) ──────────────────────────────────
 *
 * Owner: "feed卡右上角分享按键" — an agent sends a community or city card to a
 * buyer straight from the deck. It is a third cell in the SAME pill, after the
 * bookmark, not a second disc beside it: two objects in this corner is exactly
 * what phase175 removed.
 *
 * ── Dark glass (phase367.2) ─────────────────────────────────────────────────
 *
 * The capsule was the badge's white twin, and with the place pill, the
 * COMMUNITY tag and Explore that made four white pills on one card, of which
 * one is the next thing to press. Owner, off `/demos/ui-accent-v1`: 「都做」 —
 * the controls and the labels step back to dark glass and white glyphs, and
 * Explore keeps the white. The capsule still matches its neighbour in the
 * other corner: same fill, same height.
 *
 * ── Separate discs in one row (phase393 → phase394) ──────────────────────────
 *
 * Owner 2026-11-24: 「静音 收藏 分享当个按钮贴在一起 又小又难看 重新设计这几个
 * 按键以及在card上的分布」. Three 15pt glyphs in one 26pt pill were one small
 * object with no edges between its parts. Every control is now its own 36pt
 * disc with a 19pt glyph, 8pt apart — nothing shares a container.
 *
 * phase393 also moved save and share down over Explore. The owner, off
 * `/demos/card-actions-v1`, picked "C": all three stay up here in one row.
 * The bottom-right alternative ran into the city film's rail of parts, and
 * the same control in two places on two kinds of card read as inconsistent.
 * The cost is the place pill in the other corner, which loses ~75pt — the
 * community face drops the pill's distance first when the name is long.
 *
 * ── A fourth disc, and the heart last (phase414 → phase415) ─────────────────
 *
 * A swipe stopped being a verdict (owner, 2026-11-27: 「滑走不一定不喜欢」), so
 * "not for me" needs a control of its own, and he asked for one. phase414 drew
 * it as a cross at the end of the row. Owner, 2026-11-28: 「爱心放到最右边 x有没有
 * 别的替代让人一看就知道是不喜欢 而不是关闭」 — a cross in a top corner reads as
 * CLOSE. It is a thumbs-down now, and the heart is the last disc: the two
 * verdicts sit together at the row's end, the like in the corner.
 *
 * The heart is the like as well as the save. The explore page's hero carries
 * the same four since phase416 (owner: 「explore 里也应该有大拇指」); there the
 * thumbs-down is a switch — filled while the place is hidden — because the
 * page does not go anywhere when it is tapped.
 *
 * ── The agent, a row below (phase442) ───────────────────────────────────────
 *
 * When the card's film is an agent's Neighborhood Spotlight, the agent gets a
 * button of their own on the next line, right under the heart: their photo
 * and name on the same dark glass, the same height as a disc. Owner,
 * 2026-11-29, off `/demos/spotlight-tag-v1`: 「名片放到右上角爱心下面一行 可点击
 * 按钮」 — it replaced the pill the render worker burned into the film, which
 * sat low left, read small, and could not be tapped.
 *
 * phase443: the name alone did not say what the button does (「写名字有点不知道
 * 是干啥的」), and the glass pill read as one more control of the row above
 * (「换个形状」). It is a white tag with rounded corners now — white is what
 * the card's buttons that GO somewhere are made of — with the photo and
 * "Contact agent".
 *
 * phase481: the name is back, inside the verb — "Ask Qiaoxuan" (first name
 * only, so the place pill keeps its room). Owner wanted the agent named for
 * promotion but not like a listing-site ad; he picked "A" off
 * `/demos/spotlight-name-v1`. The brokerage stays in the sheet's title.
 *
 * phase498–500: a Spotlight cut with the agent's talking portrait (phase475)
 * has it burned into the film at the top right, and the tag lay over its top
 * (「agent card和agent portrait 位置重合了」). The circle is in the pixels —
 * moving it means paying HeyGen again — so the tag gives way. phase498 put
 * the whole tag under the circle; the owner, seeing the face twice:
 * 「两个同时出现 太冗余 把ask vivian放在头像下面并且把头像那部分都做成可以点击的」.
 * So on such a film the circle IS the tag: a clear button over it, "Ask
 * <name>" under it, no photo.
 *
 * ── Share takes the corner (phase619) ───────────────────────────────────────
 *
 * Owner, 2026-12-03: 「在所有地方 把转发键的位置换到最右上角」. Share is the
 * last disc now, on every face and on the explore hero; the heart, last since
 * phase415, is one in from it, the thumbs-down still beside it.
 */
import {
	Image,
	Pressable,
	type StyleProp,
	StyleSheet,
	View,
	type ViewStyle,
} from "react-native";
import {
	PORTRAIT_RIGHT,
	PORTRAIT_SIZE,
	PORTRAIT_TOP,
} from "../../lib/media/portrait";
import { redline } from "../../theme/tokens";
import { redlineText } from "../../theme/typography";
import { Text } from "../Text";
import { RedlineIcon, type RedlineIconName } from "./redline/RedlineChrome";

/** Glyph colour, shared with the label in the other corner. */
const INK = redline.onPhoto;

/** One control's disc. Under Apple's 44pt on its own; the slop makes it up. */
export const CORNER_DISC = 36;
/**
 * The talking portrait's circle on the card (`lib/media/portrait.ts`). The
 * feed card shows the 1080 × 1576 film whole, so the shares carry over; where
 * a short screen caps the card, `cover` trims the film top and bottom and the
 * circle sits a few points higher than the button over it.
 */
const PORTRAIT_SPAN = PORTRAIT_SIZE + 2 * PORTRAIT_RIGHT;

/** The row's distance from the card's top and right edges. */
export const CORNER_INSET = 12;
/** Air between two discs; half of it is each disc's horizontal hit slop. */
export const CORNER_GAP = 8;
/** Glyph size — a little over half the disc. */
const GLYPH = 19;
const SLOP = {
	top: 8,
	bottom: 8,
	left: CORNER_GAP / 2,
	right: CORNER_GAP / 2,
};

/**
 * One control. `onTouchStart` arms the stack's `tapSlot` (the face owns the
 * target ids); when it is absent — outside the swipe stack, as on
 * dev-foundation — `onPress` runs directly, exactly as the discs did.
 */
interface CornerControl {
	onPress: () => void;
	onTouchStart?: () => void;
}

interface CardCornerProps {
	/**
	 * Present when the card has a film to mute. A photo-only card shows no
	 * speaker rather than a control that promises audio it does not have.
	 */
	sound?: CornerControl & { on: boolean };
	/** Present when the card is saveable. */
	save?: CornerControl & { saved: boolean };
	/** Present when the card has a page to send someone to (phase335). */
	share?: CornerControl;
	/**
	 * Present when the place can be hidden from the deck — "not for me"
	 * (phase414). `on` fills the glyph: an Explore page stays up after the tap,
	 * so it has to show that the place IS hidden; a feed card just leaves.
	 */
	hide?: CornerControl & { on?: boolean };
	/**
	 * Present when the film is an agent's Spotlight (phase442). `portrait`
	 * when the film carries the agent's talking portrait (phase500).
	 */
	agent?: CornerControl & {
		name: string;
		photoUrl: string | null;
		portrait?: boolean;
	};
	/**
	 * Lay the row out in place instead of pinning it to the card's top-right.
	 * The explore page's hero puts the same row in its own nav bar
	 * (phase401), so the controls look and sit the same on both screens.
	 */
	inline?: boolean;
}

function Disc({
	control,
	label,
	name,
	weight = "outline",
	color = INK,
}: {
	control: CornerControl;
	label: string;
	name: RedlineIconName;
	weight?: "outline" | "fill";
	color?: string;
}) {
	return (
		<Pressable
			onTouchStart={control.onTouchStart}
			onPress={control.onTouchStart ? undefined : control.onPress}
			accessibilityRole="button"
			accessibilityLabel={label}
			hitSlop={SLOP}
			style={({ pressed }) => [styles.disc, pressed && styles.pressed]}
		>
			<RedlineIcon
				name={name}
				size={GLYPH}
				color={color}
				weight={weight}
				// Every glyph here sits beside, or swaps with, an outline one.
				matchOutline
			/>
		</Pressable>
	);
}

/** The top-right corner: mute, hide, save and share, each its own disc, in a row. */
export function CardCorner({
	sound,
	save,
	share,
	hide,
	agent,
	inline = false,
}: CardCornerProps) {
	if (!sound && !save && !share && !hide) return null;
	const ask = agent && `Ask ${agent.name.trim().split(/\s+/)[0]}`;
	const tag = agent && !agent.portrait && (
		<Pressable
			onTouchStart={agent.onTouchStart}
			onPress={agent.onTouchStart ? undefined : agent.onPress}
			accessibilityRole="button"
			accessibilityLabel={`Contact ${agent.name}`}
			hitSlop={SLOP}
			style={({ pressed }) => [styles.agent, pressed && styles.pressed]}
		>
			{agent.photoUrl ? (
				<Image
					resizeMethod="resize"
					source={{ uri: agent.photoUrl }}
					style={styles.agentPhoto}
				/>
			) : (
				<View style={[styles.agentPhoto, styles.agentInitials]}>
					<Text style={styles.agentInitialsText}>
						{agent.name
							.split(/\s+/)
							.map((w) => w[0] ?? "")
							.join("")
							.slice(0, 2)
							.toUpperCase()}
					</Text>
				</View>
			)}
			<Text style={styles.agentLabel} numberOfLines={1}>
				{ask}
			</Text>
		</Pressable>
	);
	const portraitTag = agent?.portrait && (
		<PortraitAsk
			agent={agent}
			style={styles.portrait}
			circleStyle={styles.portraitCircle}
		/>
	);
	return (
		<>
			<View style={[styles.stack, !inline && styles.pinned]}>
				<View style={styles.row}>
					{sound && (
						<Disc
							control={sound}
							label={sound.on ? "Mute" : "Unmute"}
							name={sound.on ? "soundOn" : "soundOff"}
						/>
					)}
					{hide && (
						<Disc
							control={hide}
							label={hide.on ? "Hidden — tap to undo" : "Not for me"}
							name="thumbsDown"
							weight={hide.on ? "fill" : "outline"}
						/>
					)}
					{/* Saved fills the heart — outline → fill is the bit `SaveGlyph`
			    signals with everywhere else — and turns it red (gold until the
			    owner's 「爱心是红色」). Heart and the
			    paper-plane share since phase395 (owner pick off
			    `/demos/card-icons-v2`). Last in the row from phase415 until share took the corner (phase619). */}
					{save && (
						<Disc
							control={save}
							label={save.saved ? "Saved" : "Save"}
							name="heart"
							weight={save.saved ? "fill" : "outline"}
							{...(save.saved ? { color: redline.saved } : {})}
						/>
					)}
					{/* Share is the corner's own disc since phase619. */}
					{share && <Disc control={share} label="Share" name="share" />}
				</View>
				{tag}
			</View>
			{portraitTag}
		</>
	);
}

/**
 * On a film with the talking portrait the film's own circle is the photo: a
 * clear button over it, "Ask <first name>" under it, one target for both. The
 * caller places it — `style` over the circle, `circleStyle` its size.
 */
export function PortraitAsk({
	agent,
	style,
	circleStyle,
}: {
	agent: CornerControl & { name: string };
	style: StyleProp<ViewStyle>;
	circleStyle: StyleProp<ViewStyle>;
}) {
	return (
		<Pressable
			onTouchStart={agent.onTouchStart}
			onPress={agent.onTouchStart ? undefined : agent.onPress}
			accessibilityRole="button"
			accessibilityLabel={`Contact ${agent.name}`}
			style={({ pressed }) => [style, pressed && styles.pressed]}
		>
			<View style={circleStyle} />
			<View style={styles.portraitLabel}>
				<Text style={styles.agentLabel} numberOfLines={1}>
					{`Ask ${agent.name.trim().split(/\s+/)[0]}`}
				</Text>
			</View>
		</Pressable>
	);
}

/** The look of one disc, for a control that sits beside the row (the hero's back button). */
export const CORNER_DISC_STYLE = {
	width: CORNER_DISC,
	height: CORNER_DISC,
	borderRadius: CORNER_DISC / 2,
	alignItems: "center",
	justifyContent: "center",
	backgroundColor: redline.photoPill,
} as const;

/** The agent's photo: the tag's height less a 4pt margin. */
const AGENT_PHOTO = CORNER_DISC - 8;

const styles = StyleSheet.create({
	stack: { alignItems: "flex-end", gap: CORNER_GAP },
	row: {
		flexDirection: "row",
		alignItems: "center",
		gap: CORNER_GAP,
	},
	pinned: {
		position: "absolute",
		top: CORNER_INSET,
		right: CORNER_INSET,
		zIndex: 2,
	},
	/**
	 * The fill is the label's in the other corner. Plain translucency, no
	 * blur — expo-blur red-screens Expo Go (DEVLOG 2026-07-30; f7680a62).
	 */
	disc: CORNER_DISC_STYLE,
	agent: {
		height: CORNER_DISC,
		// Twice the row's gap below the discs, so the tag reads as its own
		// thing and not a fifth control (owner 2026-11-29: 「稍微向下一点」).
		// A Spotlight's talking portrait is burned into the film just below
		// this line, from 17% down; on a film with one the circle takes the
		// tag's place (`portrait`). Lower this tag and it lands on the circle.
		marginTop: CORNER_GAP,
		borderRadius: 10,
		flexDirection: "row",
		alignItems: "center",
		gap: 7,
		paddingLeft: 4,
		paddingRight: 11,
		backgroundColor: "#FFFFFF",
	},
	/**
	 * Over the film's portrait circle, with the words hanging under it. As
	 * wide as the circle plus its margin on both sides, centred on it, so
	 * "Ask <name>" has more than the circle's width before it truncates.
	 */
	portrait: {
		position: "absolute",
		top: `${PORTRAIT_TOP * 100}%`,
		right: 0,
		width: `${PORTRAIT_SPAN * 100}%`,
		alignItems: "center",
		zIndex: 2,
	},
	portraitCircle: {
		width: `${(PORTRAIT_SIZE / PORTRAIT_SPAN) * 100}%`,
		aspectRatio: 1,
	},
	portraitLabel: {
		height: 30,
		marginTop: 6,
		borderRadius: 10,
		paddingHorizontal: 11,
		justifyContent: "center",
		backgroundColor: "#FFFFFF",
	},
	agentPhoto: {
		width: AGENT_PHOTO,
		height: AGENT_PHOTO,
		borderRadius: 7,
	},
	agentInitials: {
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: redline.ctaDeep,
	},
	agentInitialsText: { ...redlineText.address, color: INK, fontSize: 13 },
	agentLabel: { ...redlineText.address, color: redline.ink, fontSize: 15 },
	pressed: { opacity: 0.7 },
});
