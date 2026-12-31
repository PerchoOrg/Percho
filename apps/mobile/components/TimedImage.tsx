/**
 * An `Image` whose wait is filed (phase1601): from asked for to drawn, as the
 * person saw it — the phone's own queue included (an iPhone loads four at a
 * time). Only some are filed, and each address once a launch (`markPicture`).
 */
import { useRef } from "react";
import { Image, type ImageProps } from "react-native";
import { markPicture } from "../lib/usage/timing";

export function TimedImage(props: ImageProps) {
	const { source, onLoadStart, onLoad } = props;
	const asked = useRef(Date.now());
	const uri =
		source && typeof source === "object" && !Array.isArray(source)
			? source.uri
			: undefined;
	return (
		<Image
			{...props}
			onLoadStart={() => {
				asked.current = Date.now();
				onLoadStart?.();
			}}
			onLoad={(e) => {
				if (uri) markPicture(uri, Date.now() - asked.current);
				onLoad?.(e);
			}}
		/>
	);
}
