/**
 * SubjectBoxEditor — draw, on a photo, the part its clip must keep on screen
 * (phase600; owner 2026-12-03: 「在explore页面的照片上增加一个框框边界人工校准主体
 * 可以重新拼接视频」).
 *
 * Shown by `PhotoViewer` in place of its pager, to an admin or to the agent
 * whose photo it is. One drag across the photo draws the box; dragging again
 * redraws it. Save stores it; the film is cut again only when the person
 * taps "Re-cut video" in the viewer afterwards (phase601). "No subject"
 * clears the box: the clip goes back to its ordinary framing.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import {
	ActivityIndicator,
	Image,
	PanResponder,
	Pressable,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { saveSubjectBox } from "../../lib/agent/api";
import {
	type SubjectBox,
	boxToRect,
	containRect,
	dragToBox,
	widerThanFrame,
} from "../../lib/community/subject-box";
import { explore, fonts } from "../../theme/tokens";

export interface SubjectBoxEditorProps {
	photo: { id: string; url: string; width?: number; height?: number };
	/** The box the photo has now. */
	initial: SubjectBox | null;
	/** Why the person is redrawing it, typed in the viewer; kept with the box. */
	reason?: string;
	slotWidth: number;
	slotHeight: number;
	bottomInset: number;
	onCancel: () => void;
	/** Saved: the photo's new box, and whether the film still shows the old clip. */
	onSaved: (box: SubjectBox | null, awaitsRecut: boolean) => void;
}

export function SubjectBoxEditor({
	photo,
	initial,
	reason,
	slotWidth,
	slotHeight,
	bottomInset,
	onCancel,
	onSaved,
}: SubjectBoxEditorProps) {
	const [size, setSize] = useState({
		w: photo.width ?? 0,
		h: photo.height ?? 0,
	});
	const [box, setBox] = useState<SubjectBox | null>(initial);
	const [saving, setSaving] = useState(false);
	const [failed, setFailed] = useState(false);

	// An older page does not say how large the photo is.
	useEffect(() => {
		if (size.w > 0 && size.h > 0) return;
		let live = true;
		Image.getSize(
			photo.url,
			(w, h) => live && setSize({ w, h }),
			() => {},
		);
		return () => {
			live = false;
		};
	}, [photo.url, size.w, size.h]);

	const rect = containRect(size.w, size.h, slotWidth, slotHeight);
	const drawn = useRef({ w: rect.w, h: rect.h });
	drawn.current = { w: rect.w, h: rect.h };
	const from = useRef({ x: 0, y: 0 });

	const responder = useMemo(
		() =>
			PanResponder.create({
				onStartShouldSetPanResponder: () => true,
				onMoveShouldSetPanResponder: () => true,
				onPanResponderGrant: (e) => {
					from.current = {
						x: e.nativeEvent.locationX,
						y: e.nativeEvent.locationY,
					};
				},
				onPanResponderMove: (_, g) => {
					const to = { x: from.current.x + g.dx, y: from.current.y + g.dy };
					const next = dragToBox(from.current, to, drawn.current);
					if (next) setBox(next);
				},
			}),
		[],
	);

	const save = async (next: SubjectBox | null) => {
		setSaving(true);
		setFailed(false);
		const res = await saveSubjectBox(photo.id, next, reason);
		setSaving(false);
		if (!res.ok) {
			setFailed(true);
			return;
		}
		onSaved(res.data.box, res.data.awaitsRecut ?? false);
	};

	const mark = box && size.w > 0 ? boxToRect(box, rect) : null;
	const wide = box ? widerThanFrame(box, size.w, size.h) : false;

	return (
		<View style={styles.fill}>
			<View style={{ width: slotWidth, height: slotHeight }}>
				<Image
					resizeMethod="resize"
					source={{ uri: photo.url }}
					style={{ width: slotWidth, height: slotHeight }}
					resizeMode="contain"
				/>
				{/* The drawing surface is the photo itself, so a touch is already
				    in the photo's own points. Its children take no touches. */}
				<View
					{...responder.panHandlers}
					style={[
						styles.surface,
						{ left: rect.x, top: rect.y, width: rect.w, height: rect.h },
					]}
				>
					{mark && (
						<View
							pointerEvents="none"
							style={[
								styles.box,
								{
									left: mark.x,
									top: mark.y,
									width: mark.w,
									height: mark.h,
								},
							]}
						/>
					)}
				</View>
			</View>
			<View style={[styles.foot, { paddingBottom: bottomInset + 14 }]}>
				<Text style={styles.hint}>
					{failed
						? "That did not save. Try again."
						: wide
							? "Wider than the video's frame: the video will pan across it."
							: "Drag across what must stay in the video."}
				</Text>
				<View style={styles.actions}>
					<Pressable
						onPress={onCancel}
						disabled={saving}
						hitSlop={8}
						accessibilityRole="button"
					>
						<Text style={styles.action}>Cancel</Text>
					</Pressable>
					<Pressable
						onPress={() => save(null)}
						disabled={saving}
						hitSlop={8}
						accessibilityRole="button"
					>
						<Text style={styles.action}>No subject</Text>
					</Pressable>
					<Pressable
						onPress={() => box && save(box)}
						disabled={saving || !box}
						hitSlop={8}
						accessibilityRole="button"
						style={[styles.save, (!box || saving) && styles.saveOff]}
					>
						{saving ? (
							<ActivityIndicator color={explore.brand} />
						) : (
							<Text style={styles.saveText}>Save</Text>
						)}
					</Pressable>
				</View>
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	fill: { flex: 1, justifyContent: "space-between" },
	surface: { position: "absolute" },
	box: {
		position: "absolute",
		borderWidth: 2,
		borderColor: explore.onMedia,
		backgroundColor: "rgba(255,255,255,0.14)",
	},
	foot: { paddingHorizontal: 18, paddingTop: 14, gap: 14 },
	hint: {
		color: explore.onMedia,
		fontSize: 15,
		lineHeight: 20,
		fontFamily: fonts.ui,
	},
	actions: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
	},
	action: {
		color: explore.onMedia,
		fontSize: 16,
		fontFamily: fonts.ui,
	},
	save: {
		minWidth: 96,
		height: 44,
		borderRadius: 22,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: explore.onMedia,
	},
	saveOff: { opacity: 0.4 },
	saveText: {
		color: explore.brand,
		fontSize: 16,
		fontWeight: "600",
		fontFamily: fonts.ui,
	},
});
