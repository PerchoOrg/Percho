/**
 * The buyer's text: React Native's `Text` and `TextInput`, drawn in the
 * buyer's language (phase1123).
 *
 * A screen hands over its line in English, as it always has, and the language
 * is put on here (`tx`, `@percho/shared/lang-tx`). So nothing above the drawing
 * knows there is one: the app sorts, compares and measures its own English.
 *
 * A line written in pieces — `{n} homes for sale` — is put together before it
 * is looked up. A piece in its own `Text` is a line of its own.
 *
 * What is not the app's to translate is drawn with React Native's own `Text`:
 * a listing's description and FMLS's lines (its licence, §3.7), what a
 * resident or an agent wrote, the agent's own screens.
 */
import type { Lang } from "@percho/shared/lang";
import { tx } from "@percho/shared/lang-tx";
import {
	Children,
	type ReactNode,
	type Ref,
	createContext,
	isValidElement,
	useContext,
} from "react";
import {
	Text as NativeText,
	TextInput as NativeTextInput,
	type TextInputProps,
	type TextProps,
} from "react-native";
import { useLangStore } from "../state/lang";

/** A language of its own for part of the app, whatever the buyer's; null follows theirs. */
const LangContext = createContext<Lang | null>(null);

/**
 * What is inside is drawn in `lang`: an agent's screens in English, a client's
 * page of picks in the language the agent chose for them (phase1135) — the
 * pieces they share with the buyer's screens too.
 */
export function InLanguage({
	lang,
	children,
}: {
	lang: Lang;
	children: ReactNode;
}) {
	return <LangContext.Provider value={lang}>{children}</LangContext.Provider>;
}

/** A line in the buyer's language, for what is not a `Text`. */
export function useTx(): (line: string) => string {
	const own = useContext(LangContext);
	const theirs = useLangStore((s) => s.lang);
	const served = useLangStore((s) => s.served);
	const lang = own ?? theirs;
	return (line) => tx(line, lang, lang === theirs ? served : null);
}

function said(children: ReactNode, say: (line: string) => string): ReactNode {
	const out: ReactNode[] = [];
	let line = "";
	const end = () => {
		if (line) out.push(say(line));
		line = "";
	};
	for (const child of Children.toArray(children)) {
		if (isValidElement(child)) {
			end();
			out.push(child);
		} else line += String(child);
	}
	end();
	return out.length === 1 ? out[0] : out;
}

export function Text({ children, ...props }: TextProps) {
	const say = useTx();
	return <NativeText {...props}>{said(children, say)}</NativeText>;
}

/** What a ref to the field holds, as with React Native's own. */
export type TextInput = NativeTextInput;

export function TextInput({
	placeholder,
	...props
}: TextInputProps & { ref?: Ref<NativeTextInput> }) {
	const say = useTx();
	return (
		<NativeTextInput
			{...props}
			{...(placeholder === undefined ? {} : { placeholder: say(placeholder) })}
		/>
	);
}
