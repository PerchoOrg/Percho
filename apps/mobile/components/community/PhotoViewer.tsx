/**
 * PhotoViewer — one of a place's photos, whole, over its Explore page
 * (phase574, owner: 「点一下看大图」). Opened by tapping a still in the hero's
 * Photos half; the listing page's `PhotoViewer` for a community or a city:
 * `contain` on the near-black ground, swipe to the next, the place and its
 * distance underneath — and the photo's author, which Google and a CC BY
 * licence ask for wherever the photo is displayed.
 *
 * An absolutely-positioned View, not a Modal and not a route (he asked for no
 * other page); the screen mounts it only while open.
 *
 * For an admin, or the agent whose photo it is, the bar also offers "Subject"
 * (phase600): draw the part of the photo its clip must keep on screen
 * (`SubjectBoxEditor`). Saving changes no film; "Re-cut video" under the
 * photo does, when they tap it (phase601). Nobody else is asked about or
 * shown either.
 */
import { useEffect, useState } from "react";
import {
	FlatList,
	Image,
	type NativeScrollEvent,
	type NativeSyntheticEvent,
	Pressable,
	StyleSheet,
	Text,
	View,
	useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getSubjectBox, recutForSubjectBox } from "../../lib/agent/api";
import type { CommunityPhotoDTO } from "../../lib/community/detail-dto";
import { photoCaption } from "../../lib/community/photos";
import type { SubjectBox } from "../../lib/community/subject-box";
import { useAgentStore } from "../../state/agent";
import { explore, fonts } from "../../theme/tokens";
import { SubjectBoxEditor } from "./SubjectBoxEditor";

export interface PhotoViewerProps {
	photos: readonly CommunityPhotoDTO[];
	initialIndex: number;
	onClose: () => void;
}

export function PhotoViewer({
	photos,
	initialIndex,
	onClose,
}: PhotoViewerProps) {
	const { width, height } = useWindowDimensions();
	const insets = useSafeAreaInsets();
	const [index, setIndex] = useState(initialIndex);

	const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
		const next = Math.round(e.nativeEvent.contentOffset.x / width);
		if (next !== index && next >= 0 && next < photos.length) setIndex(next);
	};

	const current = photos[index];
	const caption = current ? photoCaption(current) : "";

	// Whether this person may mark the photo's subject, asked per photo and
	// only of someone the phone already knows is an agent.
	const isAgent = useAgentStore((s) => s.agent !== null);
	const [marks, setMarks] = useState<
		Record<
			string,
			{ canEdit: boolean; box: SubjectBox | null; awaitsRecut: boolean }
		>
	>({});
	const [recutting, setRecutting] = useState(false);
	const [editing, setEditing] = useState(false);
	const [saved, setSaved] = useState<string | null>(null);
	const currentId = current?.id;
	const mark = currentId ? marks[currentId] : undefined;
	useEffect(() => {
		if (!isAgent || !currentId || mark) return;
		let live = true;
		getSubjectBox(currentId).then((res) => {
			if (live && res.ok) {
				setMarks((m) => ({
					...m,
					[currentId]: {
						canEdit: res.data.canEdit,
						box: res.data.box,
						awaitsRecut: res.data.awaitsRecut ?? false,
					},
				}));
			}
		});
		return () => {
			live = false;
		};
	}, [isAgent, currentId, mark]);

	return (
		<View style={styles.overlay}>
			<View style={[styles.bar, { paddingTop: insets.top }]}>
				<Pressable
					onPress={onClose}
					hitSlop={12}
					style={styles.closeBtn}
					accessibilityRole="button"
					accessibilityLabel="Close"
				>
					<Text style={styles.close}>✕</Text>
				</Pressable>
				<Text style={styles.counter}>
					{index + 1} / {photos.length}
				</Text>
				{mark?.canEdit && !editing ? (
					<Pressable
						onPress={() => {
							setSaved(null);
							setEditing(true);
						}}
						hitSlop={12}
						style={styles.markBtn}
						accessibilityRole="button"
						accessibilityLabel="Mark the subject of this photo"
					>
						<Text style={styles.mark}>Subject</Text>
					</Pressable>
				) : (
					<View style={styles.markBtn} />
				)}
			</View>
			{editing && current ? (
				<SubjectBoxEditor
					photo={current}
					initial={mark?.box ?? null}
					slotWidth={width}
					slotHeight={height * 0.72}
					bottomInset={insets.bottom}
					onCancel={() => setEditing(false)}
					onSaved={(box, awaitsRecut) => {
						setMarks((m) => ({
							...m,
							[current.id]: { canEdit: true, box, awaitsRecut },
						}));
						setSaved(
							awaitsRecut
								? "Saved. The video has not changed yet."
								: "Saved. This photo has no clip to re-make.",
						);
						setEditing(false);
					}}
				/>
			) : (
				<PhotoPager
					photos={photos}
					startIndex={index}
					width={width}
					height={height}
					onScroll={handleScroll}
				/>
			)}
			{!editing && (
				<View
					style={[styles.captionWrap, { paddingBottom: insets.bottom + 14 }]}
				>
					{!!saved && <Text style={styles.caption}>{saved}</Text>}
					{mark?.canEdit && mark.awaitsRecut && current && (
						<Pressable
							onPress={async () => {
								setRecutting(true);
								const res = await recutForSubjectBox(current.id);
								setRecutting(false);
								if (!res.ok) {
									setSaved("The re-cut did not start. Try again.");
									return;
								}
								setMarks((m) => ({
									...m,
									[current.id]: { ...mark, awaitsRecut: false },
								}));
								setSaved("The video is being cut again, a few minutes.");
							}}
							disabled={recutting}
							hitSlop={8}
							accessibilityRole="button"
							style={[styles.recut, recutting && styles.recutOff]}
						>
							<Text style={styles.recutText}>Re-cut video</Text>
						</Pressable>
					)}
					{!!caption && <Text style={styles.caption}>{caption}</Text>}
					{!!current?.credit && (
						<Text style={styles.credit}>Photo: {current.credit}</Text>
					)}
				</View>
			)}
		</View>
	);
}

/** The photos, one to a page. Mounted again at the photo it was left on. */
function PhotoPager({
	photos,
	startIndex,
	width,
	height,
	onScroll,
}: {
	photos: readonly CommunityPhotoDTO[];
	startIndex: number;
	width: number;
	height: number;
	onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
}) {
	return (
		<FlatList
			data={photos as CommunityPhotoDTO[]}
			keyExtractor={(p) => p.id}
			horizontal
			pagingEnabled
			showsHorizontalScrollIndicator={false}
			initialScrollIndex={startIndex}
			getItemLayout={(_, i) => ({
				length: width,
				offset: width * i,
				index: i,
			})}
			initialNumToRender={1}
			windowSize={3}
			onScroll={onScroll}
			scrollEventThrottle={32}
			renderItem={({ item }) => (
				<View style={[styles.slide, { width }]}>
					<Image
						source={{ uri: item.url }}
						style={{ width, height: height * 0.72 }}
						resizeMode="contain"
					/>
				</View>
			)}
		/>
	);
}

const styles = StyleSheet.create({
	overlay: {
		...StyleSheet.absoluteFill,
		zIndex: 20,
		backgroundColor: explore.overlayBg,
	},
	bar: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		paddingHorizontal: 16,
		paddingBottom: 10,
	},
	closeBtn: { width: 72, height: 32, justifyContent: "center" },
	markBtn: {
		width: 72,
		height: 32,
		justifyContent: "center",
		alignItems: "flex-end",
	},
	recut: {
		alignSelf: "flex-start",
		height: 40,
		paddingHorizontal: 18,
		borderRadius: 20,
		justifyContent: "center",
		marginVertical: 6,
		backgroundColor: explore.onMedia,
	},
	recutOff: { opacity: 0.4 },
	recutText: {
		color: explore.brand,
		fontSize: 15,
		fontWeight: "600",
		fontFamily: fonts.ui,
	},
	mark: {
		color: explore.onMedia,
		fontSize: 15,
		fontWeight: "600",
		fontFamily: fonts.ui,
	},
	close: { color: explore.onMedia, fontSize: 21 },
	counter: {
		color: explore.onMedia,
		fontSize: 14,
		fontWeight: "600",
		fontVariant: ["tabular-nums"],
		fontFamily: fonts.ui,
	},
	slide: { flex: 1, justifyContent: "center" },
	captionWrap: {
		paddingHorizontal: 18,
		paddingTop: 14,
		minHeight: 30,
		gap: 3,
	},
	caption: {
		color: explore.onMedia,
		fontSize: 15,
		lineHeight: 20,
		fontFamily: fonts.ui,
	},
	credit: {
		color: explore.onMediaDim,
		fontSize: 13,
		lineHeight: 18,
		fontFamily: fonts.ui,
	},
});
